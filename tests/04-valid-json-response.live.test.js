/**
 * TEST CASE 4 — Valid JSON Response  (LIVE: memanggil Open-Meteo sungguhan)
 *
 * Skenario: setiap fungsi di api.js / geocoding.js menerima respons berformat
 * JSON yang valid dari Open-Meteo, lalu mengembalikan data ternormalisasi dengan
 * field dan tipe data yang diharapkan halaman (kontrak antara Maintainer & Developer).
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { recordFetch } from './helpers/project.js';
import { getForecast, getAirQuality, getWeatherHistory } from '../assets/js/shared/api.js';
import { searchLocation, DEFAULT_LOCATION } from '../assets/js/shared/geocoding.js';
import { toISODate, addDays } from '../assets/js/shared/utils.js';

const { latitude: LAT, longitude: LON } = DEFAULT_LOCATION;
const isNumberOrNull = (value) => value === null || typeof value === 'number';

describe('TC4 · Valid JSON Response', () => {
  let recorder;
  const result = {};

  beforeAll(async () => {
    recorder = recordFetch();
    const end = addDays(new Date(), -10);
    const start = addDays(end, -6);
    [result.forecast, result.airQuality, result.history, result.geocoding] = await Promise.all([
      getForecast(LAT, LON, { days: 7 }),
      getAirQuality(LAT, LON, { days: 3 }),
      getWeatherHistory(LAT, LON, toISODate(start), toISODate(end)),
      searchLocation('Jakarta'),
    ]);
  });

  afterAll(() => recorder.restore());

  it('semua respons API ber-Content-Type application/json dan dapat di-parse', () => {
    expect(recorder.calls).toHaveLength(4);
    for (const call of recorder.calls) {
      expect(call.contentType, call.url).toContain('application/json');
      expect(call.isValidJSON, `Respons bukan JSON valid: ${call.url}`).toBe(true);
      expect(call.body?.error, `API mengembalikan error: ${call.body?.reason}`).toBeUndefined();
    }
  });

  it('getForecast → current, hourly[], daily[] sesuai kontrak', () => {
    const { current, hourly, daily, units } = result.forecast;
    expect(current).toMatchObject({
      time: expect.any(String),
      temperature: expect.any(Number),
      humidity: expect.any(Number),
      weatherCode: expect.any(Number),
      windSpeed: expect.any(Number),
    });
    expect(daily).toHaveLength(7);
    expect(hourly).toHaveLength(7 * 24);
    expect(daily[0].date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(daily[0]).toMatchObject({ tempMax: expect.any(Number), tempMin: expect.any(Number) });
    expect(daily[0].tempMax).toBeGreaterThanOrEqual(daily[0].tempMin);
    expect(hourly[0]).toHaveProperty('precipitationProb');
    expect(units.current.temperature).toBe('°C');
  });

  it('getAirQuality → current dengan indeks AQI & polutan', () => {
    const { current, hourly } = result.airQuality;
    for (const key of ['europeanAqi', 'usAqi', 'pm2_5', 'pm10', 'co', 'no2', 'so2', 'o3']) {
      expect(current, `field ${key} hilang`).toHaveProperty(key);
      expect(isNumberOrNull(current[key]), `${key} harus number/null`).toBe(true);
    }
    expect(hourly.length).toBeGreaterThan(0);
    expect(hourly[0]).toMatchObject({ time: expect.any(String) });
    expect(hourly[0]).toHaveProperty('europeanAqi');
  });

  it('getWeatherHistory → daily[] berurutan sesuai rentang tanggal', () => {
    const { daily } = result.history;
    expect(daily).toHaveLength(7);
    const dates = daily.map((d) => d.date);
    expect([...dates].sort()).toEqual(dates);
    for (const day of daily) {
      expect(isNumberOrNull(day.tempMax)).toBe(true);
      expect(isNumberOrNull(day.precipitationSum)).toBe(true);
    }
  });

  it('searchLocation("Jakarta") → array Location dengan koordinat valid', () => {
    const locations = result.geocoding;
    expect(Array.isArray(locations)).toBe(true);
    expect(locations.length).toBeGreaterThan(0);
    expect(locations[0]).toMatchObject({
      name: expect.stringMatching(/jakarta/i),
      latitude: expect.any(Number),
      longitude: expect.any(Number),
    });
  });
});
