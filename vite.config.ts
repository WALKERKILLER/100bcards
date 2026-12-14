import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 8080,
    strictPort: false,
    proxy: { '/api': 'http://127.0.0.1:8787' },
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 3600,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) return 'vendor-react';
          if (id.includes('/src/data/historical-data') || id.includes('/src/data/meme-data')) return 'data-historical';
          if (id.includes('/src/data/hok-skins')) return 'data-hok';
          if (id.includes('/src/data/i18n-data')) return 'data-i18n';
          if (id.includes('/src/engine/')) return 'game-engine';
          return undefined;
        },
      },
    },
  },
});
