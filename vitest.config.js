/**
 * Konfigurasi Vitest. Owner: Maintainer.
 * Jalankan: npm test
 */
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.js'],
    environment: 'node',
    testTimeout: 30000, // test live memanggil API sungguhan
    reporters: ['verbose'],
  },
});
