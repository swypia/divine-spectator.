import { defineConfig } from 'vite';

// base './' makes the built game work from any folder (needed later for Capacitor/Android).
export default defineConfig({
  base: './',
  server: { host: true, port: 5173 },
  build: { chunkSizeWarningLimit: 2000 },
});
