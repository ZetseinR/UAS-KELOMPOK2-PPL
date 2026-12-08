/**
 * TEST CASE 6 — Pengolahan Data & Error Handling  (OFFLINE: fetch dimock)
 *
 * Skenario: tanpa internet, pastikan lapisan shared
 * a) mengubah format array paralel Open-Meteo menjadi array of objects,
 * b) menolak input tidak valid sebelum request dikirim,
 * c) mengubah kegagalan jaringan / timeout / HTTP error menjadi ApiError
 *    dengan pesan Bahasa Indonesia,
 * d) mengkategorikan kode cuaca & AQI dengan benar, dan meng-escape HTML.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import {
  getForecast, getAirQuality, getWeatherHistory, fetchJSON, zipSeries, ApiError,
} from '../assets/js/shared/api.js';
import {
  getWeatherInfo, getAqiCategory, escapeHTML, formatTemperature, toISODate, addDays,
} from '../assets/js/shared/utils.js';

const jsonResponse = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json' },
});

const FORECAST_FIXTURE = {
  timezone: 'Asia/Jakarta',
  current_units: { time: 'iso8601', temperature_2m: '°C' },
  current: { time: '2026-12-08T09:00', temperature_2m: 29.4, weather_code: 2, is_day: 1 },
  hourly_units: { temperature_2m: '°C' },
  hourly: {
    time: ['2026-12-08T00:00', '2026-12-08T01:00'],
    temperature_2m: [25.1, 24.8],
    precipitation_probability: [10, 35],
  },
  daily_units: { temperature_2m_max: '°C' },
  daily: {
    time: ['2026-12-08'],
    temperature_2m_max: [32.5],
    temperature_2m_min: [24.6],
    weather_code: [95],
  },
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('TC6 · Pengolahan Data & Error Handling', () => {
  describe('normalisasi data', () => {
    it('zipSeries mengubah array paralel menjadi array of objects', () => {
      const rows = zipSeries(
        { time: ['t1', 't2'], temperature_2m: [20, 21], weather_code: [0, 61] },
        { temperature_2m: 'temperature', weather_code: 'weatherCode' },
      );
      expect(rows).toEqual([
        { time: 't1', temperature: 20, weatherCode: 0 },
        { time: 't2', temperature: 21, weatherCode: 61 },
      ]);
    });

    it('getForecast mengembalikan field dengan nama aplikasi (camelCase)', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(FORECAST_FIXTURE)));
      const data = await getForecast(-6.2, 106.8);

      expect(data.current).toMatchObject({ temperature: 29.4, weatherCode: 2, isDay: 1 });
      expect(data.hourly[1]).toMatchObject({ time: '2026-12-08T01:00', temperature: 24.8, precipitationProb: 35 });
      expect(data.daily[0]).toMatchObject({ date: '2026-12-08', tempMax: 32.5, tempMin: 24.6, weatherCode: 95 });
      expect(data.units.current.temperature).toBe('°C');
    });

    it('URL request berisi parameter yang benar', async () => {
      const fetchMock = vi.fn(async () => jsonResponse(FORECAST_FIXTURE));
      vi.stubGlobal('fetch', fetchMock);
      await getForecast(-6.2, 106.8, { days: 30 });

      const url = new URL(fetchMock.mock.calls[0][0]);
      expect(url.searchParams.get('latitude')).toBe('-6.2');
      expect(url.searchParams.get('timezone')).toBe('auto');
      expect(url.searchParams.get('forecast_days')).toBe('16'); // dibatasi maksimal 16
    });
  });

  describe('validasi input (request tidak dikirim bila input salah)', () => {
    it('koordinat tidak valid ditolak', async () => {
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);
      await expect(getAirQuality(120, 500)).rejects.toMatchObject({ name: 'ApiError', status: 'invalid' });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it.each([
      ['format tanggal salah', '08-12-2026', '2026-12-08', /YYYY-MM-DD/],
      ['tanggal mulai > tanggal akhir', '2026-11-30', '2026-11-01', /tidak boleh setelah/],
      ['sebelum 1940', '1930-01-01', '1930-01-31', /1940/],
    ])('getWeatherHistory: %s', async (_label, start, end, message) => {
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);
      await expect(getWeatherHistory(-6.2, 106.8, start, end)).rejects.toThrow(message);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('getWeatherHistory: tanggal akhir di masa depan ditolak', async () => {
      const tomorrow = toISODate(addDays(new Date(), 1));
      await expect(getWeatherHistory(-6.2, 106.8, '2026-01-01', tomorrow)).rejects.toThrow(/hari ini/);
    });
  });

  describe('error handling → ApiError', () => {
    it('jaringan putus → status "network"', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
      const error = await fetchJSON('https://api.open-meteo.com/v1/forecast').catch((e) => e);
      expect(error).toBeInstanceOf(ApiError);
      expect(error.status).toBe('network');
      expect(error.message).toMatch(/koneksi internet/);
    });

    it('server tidak merespons → status "timeout"', async () => {
      vi.stubGlobal('fetch', vi.fn((_url, { signal }) => new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
      })));
      const error = await fetchJSON('https://api.open-meteo.com/v1/forecast', { timeout: 50 }).catch((e) => e);
      expect(error.status).toBe('timeout');
    });

    it('HTTP 400 dengan alasan dari server', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ error: true, reason: 'Latitude must be in range' }, 400)));
      const error = await fetchJSON('https://api.open-meteo.com/v1/forecast').catch((e) => e);
      expect(error).toMatchObject({ status: 400, detail: 'Latitude must be in range' });
    });

    it('HTTP 429 → pesan "terlalu banyak permintaan"', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ error: true, reason: 'Rate limit' }, 429)));
      await expect(fetchJSON('https://api.open-meteo.com/v1/forecast')).rejects.toThrow(/Terlalu banyak/);
    });

    it('respons bukan JSON → status "parse"', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>502 Bad Gateway</html>', { status: 502 })));
      const error = await fetchJSON('https://api.open-meteo.com/v1/forecast').catch((e) => e);
      expect(error.status).toBe('parse');
    });
  });

  describe('helper tampilan', () => {
    it.each([
      [0, 'Cerah'], [3, 'Mendung'], [61, 'Hujan ringan'], [95, 'Badai petir'], [999, 'Tidak diketahui'],
    ])('getWeatherInfo(%i) → %s', (code, label) => {
      expect(getWeatherInfo(code).label).toBe(label);
    });

    it.each([
      [15, 'european', 'Baik', 1], [35, 'european', 'Cukup', 2], [75, 'european', 'Buruk', 4],
      [120, 'us', 'Tidak sehat (sensitif)', 3], [null, 'european', 'Tidak ada data', 0],
    ])('getAqiCategory(%s, %s) → %s', (value, scale, label, level) => {
      expect(getAqiCategory(value, scale)).toMatchObject({ label, level });
    });

    it('escapeHTML mencegah HTML injection dari data API', () => {
      expect(escapeHTML('<img src=x onerror="alert(1)">')).toBe('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
    });

    it('formatTemperature menangani data kosong', () => {
      expect(formatTemperature(28.6)).toBe('29°C');
      expect(formatTemperature(null)).toBe('–');
    });
  });
});
