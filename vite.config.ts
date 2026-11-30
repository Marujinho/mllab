import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { tutorPlugin } from './server/plugin';

export default defineConfig({
  base: './',
  // O tutor (/__mllab/tutor/*) só existe nos servidores locais de dev e preview.
  plugins: [react(), tutorPlugin()],
  server: { host: '127.0.0.1', port: 5174, strictPort: true },
  preview: { host: '127.0.0.1', port: 4174, strictPort: true },
  build: { sourcemap: false },
});
