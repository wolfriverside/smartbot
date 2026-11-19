import 'dotenv/config';
import axios from 'axios';

async function test() {
  const CWA_KEY = process.env.CWA_API_KEY;
  const url = `https://opendata.cwa.gov.tw/api/v1/rest/datastore/O-A0003-001?Authorization=${CWA_KEY}`;
  const res = await axios.get(url);
  const stations = res.data?.records?.Station;
  console.log(JSON.stringify(stations[0], null, 2));
  
  // Find all stations for a county, e.g., Nantou
  const nantou = stations.filter(s => s.GeoInfo?.CountyName === '南投縣');
  console.log("Nantou stations:", nantou.map(s => ({ name: s.StationName, alt: s.GeoInfo?.StationAltitude })));
}
test();
