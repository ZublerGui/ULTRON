// Clima pela Open-Meteo: gratuita, sem chave de API.
const { net } = require('electron');

const TTL = 10 * 60e3;
let cached = null;   // { key, at, data }

async function getJson(url, retry = true) {
  const res = await net.fetch(url.toString());
  if (res.status >= 500 && retry) {
    // A Open-Meteo devolve 503 quando está sobrecarregada; costuma passar em segundos.
    await new Promise((r) => setTimeout(r, 2000));
    return getJson(url, false);
  }
  if (res.status === 503) throw new Error('O serviço de clima está sobrecarregado agora.');
  if (!res.ok) throw new Error(`O serviço de clima respondeu ${res.status}.`);
  return res.json();
}

async function searchCity(query) {
  const q = String(query || '').trim();
  if (q.length < 2) return [];
  const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
  url.search = new URLSearchParams({ name: q, count: '6', language: 'pt', format: 'json' });
  const json = await getJson(url);
  return (json.results || []).map((r) => ({
    name: r.name,
    admin: r.admin1 || '',
    country: r.country || '',
    lat: r.latitude,
    lon: r.longitude
  }));
}

async function getWeather(city, force) {
  const key = `${city.lat},${city.lon}`;
  if (!force && cached && cached.key === key && Date.now() - cached.at < TTL) return cached.data;

  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({
    latitude: String(city.lat),
    longitude: String(city.lon),
    timezone: 'auto',
    forecast_days: '7',
    current: 'temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,is_day,wind_speed_10m,wind_direction_10m,pressure_msl,precipitation',
    hourly: 'temperature_2m,relative_humidity_2m,precipitation_probability',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset,uv_index_max'
  });
  const j = await getJson(url);

  // Próximas 24 h a partir da hora atual (horários já no fuso da cidade).
  const nowHour = j.current.time.slice(0, 13);
  let from = j.hourly.time.findIndex((t) => t.slice(0, 13) >= nowHour);
  if (from < 0) from = 0;
  const hourly = [];
  for (let i = from; i < Math.min(from + 25, j.hourly.time.length); i++) {
    hourly.push({
      time: j.hourly.time[i],
      temp: j.hourly.temperature_2m[i],
      humidity: j.hourly.relative_humidity_2m[i],
      pop: j.hourly.precipitation_probability?.[i] ?? null
    });
  }

  const d = j.daily;
  const data = {
    city,
    current: {
      time: j.current.time,
      temp: j.current.temperature_2m,
      feels: j.current.apparent_temperature,
      humidity: j.current.relative_humidity_2m,
      code: j.current.weather_code,
      isDay: !!j.current.is_day,
      wind: j.current.wind_speed_10m,
      windDir: j.current.wind_direction_10m,
      pressure: j.current.pressure_msl,
      precip: j.current.precipitation
    },
    hourly,
    daily: d.time.map((date, i) => ({
      date,
      code: d.weather_code[i],
      max: d.temperature_2m_max[i],
      min: d.temperature_2m_min[i],
      pop: d.precipitation_probability_max?.[i] ?? null,
      sunrise: d.sunrise[i],
      sunset: d.sunset[i],
      uv: d.uv_index_max?.[i] ?? null
    })),
    fetchedAt: Date.now()
  };
  cached = { key, at: Date.now(), data };
  return data;
}

module.exports = { searchCity, getWeather };
