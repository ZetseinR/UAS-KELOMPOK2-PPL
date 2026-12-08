/**
 * TEST CASE 3 — API Key tidak boleh kosong
 *
 * Konteks: Open-Meteo gratis tidak memerlukan API key. API key hanya dipakai
 * untuk paket komersial (server "customer-" + parameter `apikey`). Project ini
 * mendukung key tersebut secara opsional; nilainya disimpan sebagai GitHub Secret
 * `OPEN_METEO_API_KEY`, tidak pernah ditulis di source code.
 *
 * Skenario:
 * a) API key kosong / hanya spasi / bukan string ditolak dengan pesan jelas.
 * b) Bila key dipasang, request memakai server "customer-" dan membawa `apikey`;
 *    tanpa key, request memakai server gratis tanpa `apikey`.
 * c) Di GitHub Actions, secret OPEN_METEO_API_KEY tersedia dan tidak kosong.
 * d) Nilai API key tidak pernah tertulis (hard-coded) di file project.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import {
  validateApiKey, configureApi, getApiMode, buildApiUrl, getForecast,
} from '../assets/js/shared/api.js';
import { searchLocation } from '../assets/js/shared/geocoding.js';
import { ROOT } from './helpers/project.js';

const SECRET = process.env.OPEN_METEO_API_KEY ?? '';
const IN_GITHUB_ACTIONS = process.env.GITHUB_ACTIONS === 'true';

/** Semua file teks project (tanpa node_modules / .git). */
function listProjectFiles(dir = ROOT) {
  return readdirSync(dir).flatMap((name) => {
    if (['node_modules', '.git', 'coverage'].includes(name)) return [];
    const path = join(dir, name);
    return statSync(path).isDirectory() ? listProjectFiles(path) : [path];
  });
}

afterEach(() => {
  configureApi({ apiKey: null }); // kembali ke API gratis
  vi.unstubAllGlobals();
});

describe('TC3 · API Key tidak boleh kosong', () => {
  describe('validasi API key', () => {
    it.each([
      ['string kosong', ''],
      ['hanya spasi', '   '],
      ['undefined', undefined],
      ['bukan string', 12345],
    ])('%s → ditolak', (_label, key) => {
      expect(() => validateApiKey(key)).toThrow('API key tidak boleh kosong.');
    });

    it('key berisi spasi di tengah → ditolak', () => {
      expect(() => validateApiKey('abc 123')).toThrow(/spasi/);
    });

    it('key valid diterima dan di-trim', () => {
      expect(validateApiKey('  abc123  ')).toBe('abc123');
    });

    it('configureApi menolak key kosong (tidak diam-diam memakai key kosong)', () => {
      expect(() => configureApi({ apiKey: '' })).toThrow('API key tidak boleh kosong.');
      expect(getApiMode()).toBe('free');
    });
  });

  describe('API key dikirim ke server dengan benar', () => {
    it('tanpa key → server gratis, tanpa parameter apikey', () => {
      const url = new URL(buildApiUrl('https://api.open-meteo.com/v1/forecast', { latitude: 1 }));
      expect(url.hostname).toBe('api.open-meteo.com');
      expect(url.searchParams.has('apikey')).toBe(false);
      expect(getApiMode()).toBe('free');
    });

    it('dengan key → server "customer-" + parameter apikey (semua endpoint)', async () => {
      const fetchMock = vi.fn(async () => new Response(JSON.stringify({ results: [] }), { status: 200 }));
      vi.stubGlobal('fetch', fetchMock);
      configureApi({ apiKey: 'test-key-123' });

      await getForecast(-6.2, 106.8).catch(() => {}); // isi respons tidak penting di sini
      await searchLocation('Bandung');

      const [forecastUrl, geocodingUrl] = fetchMock.mock.calls.map(([url]) => new URL(url));
      expect(getApiMode()).toBe('customer');
      expect(forecastUrl.hostname).toBe('customer-api.open-meteo.com');
      expect(forecastUrl.searchParams.get('apikey')).toBe('test-key-123');
      expect(geocodingUrl.hostname).toBe('customer-geocoding-api.open-meteo.com');
      expect(geocodingUrl.searchParams.get('apikey')).toBe('test-key-123');
    });
  });

  describe('GitHub Secret', () => {
    it.runIf(IN_GITHUB_ACTIONS)('secret OPEN_METEO_API_KEY tersedia dan tidak kosong', () => {
      expect(SECRET, 'Tambahkan secret OPEN_METEO_API_KEY di Settings → Secrets and variables → Actions')
        .not.toBe('');
      expect(() => validateApiKey(SECRET)).not.toThrow();
    });

    it('tidak ada API key yang di-hard-code di file project', () => {
      const offenders = listProjectFiles()
        .filter((file) => !file.endsWith('03-api-key.test.js'))
        .filter((file) => {
          const content = readFileSync(file, 'utf8');
          const hardcodedParam = /[?&]apikey=[A-Za-z0-9_-]{6,}/.test(content);
          const leakedSecret = SECRET.length >= 6 && content.includes(SECRET);
          return hardcodedParam || leakedSecret;
        })
        .map((file) => relative(ROOT, file));
      expect(offenders, 'API key ditemukan di file berikut — pindahkan ke GitHub Secret!').toEqual([]);
    });
  });
});
