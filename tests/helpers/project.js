/**
 * Helper bersama untuk test. Owner: Maintainer.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Path absolut root project. */
export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

/** Path absolut dari path relatif terhadap root project. */
export const fromRoot = (relativePath) => resolve(ROOT, relativePath);

export const fileExists = (relativePath) => existsSync(fromRoot(relativePath));

export const readProjectFile = (relativePath) => readFileSync(fromRoot(relativePath), 'utf8');

/** Semua halaman HTML aplikasi. */
export const HTML_PAGES = [
  'index.html',
  'pages/forecast/index.html',
  'pages/air-quality/index.html',
  'pages/history/index.html',
];

/** Modul JavaScript bersama (shared). */
export const SHARED_MODULES = [
  'assets/js/shared/api.js',
  'assets/js/shared/geocoding.js',
  'assets/js/shared/navigation.js',
  'assets/js/shared/utils.js',
];

/** Entry point JavaScript tiap halaman. */
export const PAGE_SCRIPTS = [
  'assets/js/pages/home.js',
  'assets/js/pages/forecast.js',
  'assets/js/pages/air-quality.js',
  'assets/js/pages/history.js',
];

/** CSS global + CSS per halaman. */
export const STYLESHEETS = [
  'assets/css/global.css',
  'assets/css/components.css',
  'assets/css/responsive.css',
  'assets/css/pages/home.css',
  'assets/css/pages/forecast.css',
  'assets/css/pages/air-quality.css',
  'assets/css/pages/history.css',
];

/**
 * Pasang "penyadap" fetch: semua request tetap ke API sungguhan,
 * tetapi URL, status, content-type, dan validitas JSON setiap respons dicatat.
 * @returns {{ calls: Array<{url:string,status:number,contentType:string,isValidJSON:boolean,body:any}>, restore: () => void }}
 */
export function recordFetch() {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (input, init) => {
    const response = await original(input, init);
    const text = await response.clone().text();
    let body = null;
    let isValidJSON = true;
    try {
      body = JSON.parse(text);
    } catch {
      isValidJSON = false;
    }
    calls.push({
      url: String(input),
      status: response.status,
      contentType: response.headers.get('content-type') ?? '',
      isValidJSON,
      body,
    });
    return response;
  };
  return {
    calls,
    restore() {
      globalThis.fetch = original;
    },
  };
}
