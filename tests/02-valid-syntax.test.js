/**
 * TEST CASE 2 — Valid Syntax
 *
 * Skenario:
 * a) Semua file JavaScript lolos ESLint: tidak ada syntax error, variabel tidak
 *    terdefinisi, variabel tak terpakai, atau perbandingan longgar (==).
 * b) Semua halaman HTML memiliki struktur dasar yang valid dan kerangka standar
 *    tim (header#app-header, main#app, footer#app-footer, script type="module").
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { ESLint } from 'eslint';
import {
  ROOT, fromRoot, readProjectFile, HTML_PAGES, SHARED_MODULES, PAGE_SCRIPTS,
} from './helpers/project.js';

const JS_FILES = [...SHARED_MODULES, ...PAGE_SCRIPTS];

describe('TC2 · Valid Syntax', () => {
  describe('JavaScript lolos ESLint (tanpa error)', () => {
    let resultsByFile;

    beforeAll(async () => {
      const eslint = new ESLint({ cwd: ROOT });
      const results = await eslint.lintFiles(JS_FILES.map(fromRoot));
      resultsByFile = new Map(results.map((r) => [r.filePath, r]));
    });

    it.each(JS_FILES)('%s', (file) => {
      const result = resultsByFile.get(fromRoot(file));
      const errors = result.messages
        .filter((m) => m.severity === 2)
        .map((m) => `baris ${m.line}:${m.column} ${m.message} (${m.ruleId ?? 'parse'})`);
      expect(errors, `ESLint menemukan error di ${file}`).toEqual([]);
    });
  });

  describe('HTML memiliki struktur yang valid', () => {
    it.each(HTML_PAGES)('%s', (page) => {
      const html = readProjectFile(page);

      expect(html.trimStart().toLowerCase().startsWith('<!doctype html>'), 'harus diawali <!DOCTYPE html>').toBe(true);
      expect(html).toMatch(/<html[^>]*\blang="id"/);
      expect(html).toMatch(/<meta\s+charset="utf-8"/i);
      expect(html).toMatch(/<meta\s+name="viewport"/);
      expect(html).toMatch(/<title>[^<]+<\/title>/);

      // Setiap tag struktur utama dibuka dan ditutup tepat satu kali
      for (const tag of ['html', 'head', 'body', 'header', 'main', 'footer']) {
        const opened = (html.match(new RegExp(`<${tag}[\\s>]`, 'g')) ?? []).length;
        const closed = (html.match(new RegExp(`</${tag}>`, 'g')) ?? []).length;
        expect({ tag, opened, closed }).toEqual({ tag, opened: 1, closed: 1 });
      }

      // Kerangka standar tim (lihat README bagian 6)
      expect(html).toMatch(/<header id="app-header">/);
      expect(html).toMatch(/<main id="app">/);
      expect(html).toMatch(/<footer id="app-footer">/);
      expect(html).toMatch(/<script type="module" src="[^"]+\.js"><\/script>/);
    });
  });
});
