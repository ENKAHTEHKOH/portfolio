import { resolve } from 'path';
import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: '/',
  plugins: [tailwindcss()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        provenance: resolve(import.meta.dirname, 'artifacts/provenance.html'),
        veritas: resolve(import.meta.dirname, 'artifacts/veritas.html'),
        pulsepoint: resolve(import.meta.dirname, 'artifacts/pulsepoint.html'),
        chronos: resolve(import.meta.dirname, 'artifacts/chronos.html'),
        crate: resolve(import.meta.dirname, 'artifacts/crate.html'),
      },
    },
  },
});