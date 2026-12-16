import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  server: {
    host: true,
    port: 5173,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/src/data/players.ts')) return 'players-catalog';
          if (id.includes('/src/three/')) return 'webgl-arena-engine';
          if (id.includes('node_modules/canvas-confetti')) return 'confetti-fx';
          if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/') || id.includes('node_modules/scheduler/')) {
            return 'react-vendor';
          }
          if (id.includes('node_modules/lucide-react')) return 'icons-vendor';
        },
      },
    },
  },
});
