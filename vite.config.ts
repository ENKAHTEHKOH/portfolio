import { resolve } from 'path';
import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        provenance: resolve(__dirname, 'artifacts/provenance.html'),
        veritas: resolve(__dirname, 'artifacts/veritas.html'),
      },
    },
  },
});