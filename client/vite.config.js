import {fileURLToPath} from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import {defineConfig, loadEnv} from 'vite';

export default defineConfig(({mode}) => {
  // Only PORT is read from the root .env, to find the local API.
  const {PORT = '4000'} = loadEnv(mode, fileURLToPath(new URL('..', import.meta.url)), 'PORT');
  // Without it a hosted build would ask its own host for the API and fail on every screen.
  if ((process.env.VERCEL || process.env.CF_PAGES) && !process.env.VITE_API_URL) throw new Error('Set VITE_API_URL to the API address.');
  const target = process.env.API_PROXY_TARGET ?? `http://localhost:${PORT}`;
  return {
    plugins: [react(), tailwindcss()],
    server: {proxy: {'/api': target, '/images': target}}
  };
});
