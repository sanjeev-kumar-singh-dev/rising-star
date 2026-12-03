import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The proxy makes the API and uploads same-origin in dev, so the refresh cookie just works.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:8000',
      '/uploads': 'http://localhost:8000',
    },
  },
});
