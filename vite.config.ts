import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// `base` = nazwa repozytorium, bo GitHub Pages serwuje stronę pod /<repo>/
export default defineConfig({
  base: process.env.GITHUB_PAGES ? '/network-visualizer/' : '/',
  plugins: [react(), tailwindcss()],
});
