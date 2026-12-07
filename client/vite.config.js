import {fileURLToPath} from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import {defineConfig, loadEnv} from 'vite';

export default defineConfig(({mode}) => {
  // Only PORT is read from the root .env, to find the local API.
  const {PORT = '4000'} = loadEnv(mode, fileURLToPath(new URL('..', import.meta.url)), 'PORT');
  const target = process.env.API_PROXY_TARGET ?? `http://localhost:${PORT}`;
  return {
    plugins: [react(), tailwindcss()],
    server: {proxy: {'/api': target, '/images': target}}
  };
});
