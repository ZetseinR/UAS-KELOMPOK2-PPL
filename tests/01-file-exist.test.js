/**
 * TEST CASE 1 — File Exist
 *
 * Skenario: semua file yang dibutuhkan aplikasi harus ada, dan setiap file
 * CSS/JS yang dirujuk dari HTML harus benar-benar ada (tidak ada link rusak).
 * Mencegah PR yang tidak sengaja menghapus / mengganti nama file milik anggota lain.
 */
import { describe, it, expect } from 'vitest';
import { dirname, join } from 'node:path';
import {
  fileExists, readProjectFile, HTML_PAGES, SHARED_MODULES, PAGE_SCRIPTS, STYLESHEETS,
} from './helpers/project.js';

describe('TC1 · File Exist', () => {
  describe('halaman HTML ada', () => {
    it.each(HTML_PAGES)('%s', (file) => {
      expect(fileExists(file), `File ${file} tidak ditemukan!`).toBe(true);
    });
  });

  describe('modul JavaScript shared ada', () => {
    it.each(SHARED_MODULES)('%s', (file) => {
      expect(fileExists(file), `File ${file} tidak ditemukan!`).toBe(true);
    });
  });

  describe('entry point JavaScript tiap halaman ada', () => {
    it.each(PAGE_SCRIPTS)('%s', (file) => {
      expect(fileExists(file), `File ${file} tidak ditemukan!`).toBe(true);
    });
  });

  describe('stylesheet ada', () => {
    it.each(STYLESHEETS)('%s', (file) => {
      expect(fileExists(file), `File ${file} tidak ditemukan!`).toBe(true);
    });
  });

  it('README.md ada', () => {
    expect(fileExists('README.md')).toBe(true);
  });

  describe('semua <link href> dan <script src> lokal di HTML mengarah ke file yang ada', () => {
    it.each(HTML_PAGES)('%s', (page) => {
      const html = readProjectFile(page);
      const refs = [...html.matchAll(/<(?:link|script)\b[^>]*?\b(?:href|src)="([^"]+)"/gi)]
        .map((match) => match[1])
        .filter((ref) => !/^(https?:|data:|\/\/|#)/.test(ref));

      expect(refs.length, `${page} tidak merujuk file CSS/JS apa pun`).toBeGreaterThan(0);

      const missing = refs
        .map((ref) => join(dirname(page), ref))
        .filter((path) => !fileExists(path));
      expect(missing, `${page} merujuk file yang tidak ada`).toEqual([]);
    });
  });
});
