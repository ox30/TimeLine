import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],

  // Chemins relatifs : l'app fonctionne aussi bien a la racine d'un domaine
  // (https://user.github.io/) que dans un sous-repertoire
  // (https://user.github.io/mon-repo/) sans reconfiguration.
  base: './',

  resolve: {
    alias: {
      '@': path.resolve(__dirname, './client/src'),
    },
  },

  root: path.resolve(__dirname, 'client'),

  build: {
    outDir: path.resolve(__dirname, 'dist'),
    emptyOutDir: true,
    chunkSizeWarningLimit: 2000,
  },

  server: {
    host: true,
    port: 3000,
  },
});
