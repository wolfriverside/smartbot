import axios from 'axios';
import pool from '../db.js';
import { config } from '../config/env.js';
import { COUNTIES, normalizeCity } from '../constants/counties.js';

const weatherCache = {};

let weatherTimer = null;
let lastFetchTime = 0;

const cacheWeather = (city, weather) => {
  weatherCache[city] = weather;
  weatherCache[normalizeCity(city)] = weather;
};

export const getCachedWeather = (city) => {
  if (!city) return null;

  const normalizedCity = normalizeCity(city);
  let weather = weatherCache[city] || weatherCache[normalizedCity];

  if (!weather) {
    for (const key of Object.keys(weatherCache)) {
      const shortKey = key.substring(0, 2);
      if (normalizedCity.includes(shortKey) || normalizedCity.includes(key) || key.includes(normalizedCity)) {
        weather = weatherCache[key];
        break;
      }
    }
  }

  return weather;
};

export const getFallbackWeather = () => (
  weatherCache['臺北市'] ||
  weatherCache['新北市'] ||
  weatherCache['花蓮縣'] ||
  null
);

export const crawlAllWeatherToDB = async () => {
  console.log(`[Weather] Sync started at ${new Date().toLocaleString()}`);

  // Prevent unbounded DB growth: remove records older than 3 days.
  try {
    const { rowCount } = await pool.query(
      `DELETE FROM weather_logs WHERE created_at < NOW() - INTERVAL '3 days'`
    );
    if (rowCount > 0) console.log(`[Weather] Pruned ${rowCount} old records from weather_logs.`);
  } catch (err) {
    console.error('[Weather] Prune failed:', err.message);
  }

  try {
    if (!config.cwaApiKey) {
      console.log('[Weather] CWA_API_KEY is missing; skip weather sync.');
      return;
    }

    const url = `https://opendata.cwa.gov.tw/api/v1/rest/datastore/O-A0003-001?Authorization=${config.cwaApiKey}`;
    const response = await axios.get(url);
    const stations = response.data?.records?.Station;

    if (!stations || stations.length === 0) {
      throw new Error('CWA API returned no station data.');
    }

    const countyWeather = {};
    const countyMinAlt = {};

    for (const station of stations) {
      const county = normalizeCity(station.GeoInfo?.CountyName);
      if (!county) continue;

      const temperature = Number(station.WeatherElement?.AirTemperature);
      const altitude = Number(station.GeoInfo?.StationAltitude) || 0;

      if (!Number.isNaN(temperature) && temperature > -50 && temperature < 60) {
        if (!(county in countyWeather) || altitude < countyMinAlt[county]) {
          countyMinAlt[county] = altitude;
          countyWeather[county] = {
            city: county,
            temperature,
            humidity: Number(station.WeatherElement?.RelativeHumidity) || 0,
            description: station.WeatherElement?.Weather || '無天氣描述',
            timestamp: new Date().toISOString(),
          };
        }
      }
    }

    let insertCount = 0;
    for (const county of COUNTIES) {
      const weather = countyWeather[normalizeCity(county)];
      if (!weather) continue;

      cacheWeather(county, weather);

      await pool.query(
        `INSERT INTO weather_logs (city, temperature, humidity, description)
         VALUES ($1, $2, $3, $4)`,
        [weather.city, weather.temperature, weather.humidity, weather.description],
      );
      insertCount++;
    }

    lastFetchTime = Date.now();
    console.log(`[Weather] Synced ${insertCount} county records to Postgres.`);
  } catch (error) {
    console.error('[Weather] Sync failed:', error.message);
  }
};

/**
 * Pre-fill the in-memory cache from the most recent DB row per city.
 * Call this once at server start so users never see "暫無天氣資料" right
 * after a restart while waiting for the first crawl to finish.
 */
export const warmupCacheFromDB = async () => {
  try {
    const { rows } = await pool.query(`
      SELECT DISTINCT ON (city) city, temperature, humidity, description
      FROM weather_logs
      ORDER BY city, created_at DESC
    `);
    rows.forEach((r) => cacheWeather(r.city, r));
    if (rows.length > 0) {
      console.log(`[Weather] Cache warmed up with ${rows.length} cities from DB.`);
    }
  } catch (err) {
    console.error('[Weather] Cache warmup failed:', err.message);
  }
};

export const startWeatherScheduler = () => {
  if (weatherTimer) return weatherTimer;

  crawlAllWeatherToDB();
  weatherTimer = setInterval(crawlAllWeatherToDB, config.weatherRefreshMs);
  return weatherTimer;
};

export const getWeatherStatus = () => ({
  lastFetchTime,
  cachedCities: Object.keys(weatherCache).length,
});
