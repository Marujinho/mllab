import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
import { accountPlugin } from './server/account/plugin';
import { tutorPlugin } from './server/plugin';

export default defineConfig(({ mode }) => ({
  base: './',
  // O tutor (/__mllab/tutor/*) só existe nos servidores locais de dev e preview.
  // O login (/api/*) só liga com as variáveis de .env.local (veja .env.example).
  plugins: [react(), tutorPlugin(), accountPlugin(loadEnv(mode, process.cwd(), ''))],
  server: { host: '127.0.0.1', port: 5174, strictPort: true },
  preview: { host: '127.0.0.1', port: 4174, strictPort: true },
  build: { sourcemap: false },
}));
