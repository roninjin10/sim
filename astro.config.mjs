// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import cloudflare from '@astrojs/cloudflare';
import solidJs from '@astrojs/solid-js';

// https://astro.build/config
export default defineConfig({
  output: 'server',
  adapter: cloudflare(),
  integrations: [solidJs()],
  vite: {
    plugins: [tailwindcss()],
    worker: {
      format: 'es',
    },
    // Polyfill process for browser
    define: {
      'process.env': '{}',
    },
  },
});
