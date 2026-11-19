import { Router } from 'express';
import axios from 'axios';
import { getCachedWeather, getFallbackWeather, getWeatherStatus } from '../services/weatherService.js';

const router = Router();

router.get('/', async (req, res) => {
  const queryCity = req.query.city;
  let city = queryCity;

  if (!city) {
    try {
      const ipRes = await axios.get('https://ipapi.co/json/');
      city = ipRes.data.city || '花蓮縣';
    } catch {
      city = '花蓮縣';
    }
  }

  const weather = getCachedWeather(city) || getFallbackWeather();

  res.json(weather || {
    temperature: '--',
    humidity: '--',
    description: '暫無天氣資料',
    city,
  });
});

router.get('/status', (_req, res) => {
  res.json(getWeatherStatus());
});

export default router;
