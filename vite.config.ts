import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// `base` = nazwa repozytorium, bo GitHub Pages serwuje stronę pod /<repo>/
export default defineConfig({
  base: process.env.GITHUB_PAGES ? '/network-visualizer/' : '/',
  plugins: [react(), tailwindcss()],
  build: {
    rolldownOptions: {
      output: {
        // Biblioteki w osobnych plikach: rzadko się zmieniają, więc przeglądarka trzyma je w cache między wersjami
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            { name: 'motion', test: /node_modules[\\/](framer-motion|motion-dom|motion-utils)[\\/]/ },
            { name: 'icons', test: /node_modules[\\/]lucide-react[\\/]/ },
            // Treść zgłoszeń i scenariuszy (sam tekst) – osobny plik, żeby kod aplikacji był mniejszy
            { name: 'content', test: /src[\\/]data[\\/](tickets\w*|ticketMeta|scenarios\w*)\.ts$/ },
          ],
        },
      },
    },
  },
});
