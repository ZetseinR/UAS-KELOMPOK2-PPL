/**
 * TEST CASE 5 — Response Code harus 200  (LIVE: memanggil Open-Meteo sungguhan)
 *
 * Skenario:
 * a) Keempat endpoint yang dipakai aplikasi (forecast, air quality, archive,
 *    geocoding) merespons HTTP 200 untuk request yang dibuat oleh api.js.
 * b) Bila request tidak valid, server merespons 400 dan api.js mengubahnya
 *    menjadi ApiError — bukan crash atau data kosong diam-diam.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { recordFetch } from './helpers/project.js';
import {
  getForecast, getAirQuality, getWeatherHistory, fetchJSON, ApiError,
} from '../assets/js/shared/api.js';
import { searchLocation, DEFAULT_LOCATION } from '../assets/js/shared/geocoding.js';
import { toISODate, addDays } from '../assets/js/shared/utils.js';

const { latitude: LAT, longitude: LON } = DEFAULT_LOCATION;

describe('TC5 · Response Code harus 200', () => {
  let recorder;
  afterEach(() => recorder?.restore());

  const endpoints = [
    ['Forecast API', 'api.open-meteo.com', () => getForecast(LAT, LON, { days: 3 })],
    ['Air Quality API', 'air-quality-api.open-meteo.com', () => getAirQuality(LAT, LON, { days: 1 })],
    ['Archive API', 'archive-api.open-meteo.com', () => {
      const end = addDays(new Date(), -10);
      return getWeatherHistory(LAT, LON, toISODate(addDays(end, -2)), toISODate(end));
    }],
    ['Geocoding API', 'geocoding-api.open-meteo.com', () => searchLocation('Bandung')],
  ];

  it.each(endpoints)('%s merespons HTTP 200', async (_name, host, call) => {
    recorder = recordFetch();
    await call();
    expect(recorder.calls).toHaveLength(1);
    const [request] = recorder.calls;
    expect(new URL(request.url).hostname).toBe(host);
    expect(request.status, `Status ${request.status} dari ${request.url}`).toBe(200);
  });

  it('request tidak valid → HTTP 400 diubah menjadi ApiError', async () => {
    recorder = recordFetch();
    const invalidUrl = 'https://api.open-meteo.com/v1/forecast?latitude=999&longitude=999&current=temperature_2m';

    const error = await fetchJSON(invalidUrl).catch((e) => e);

    expect(recorder.calls[0].status).toBe(400);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(400);
    expect(error.detail, 'alasan dari server harus diteruskan').not.toBe('');
  });
});
