import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'url';
import path from 'path';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(({mode}) => {
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) {
              if (id.includes('/src/pages/admin/') || id.includes('/src/pages/AdminDashboard')) {
                const marker = '/src/pages/';
                const rel = id.includes(marker) ? id.split(marker)[1] : id;
                const safe = rel
                  .replace(/\.(t|j)sx?$/i, '')
                  .replace(/[\\/]+/g, '-')
                  .replace(/[^a-zA-Z0-9-_]+/g, '-')
                  .replace(/-+/g, '-')
                  .replace(/^-|-$/g, '')
                  .toLowerCase();
                return `admin-${safe || 'pages'}`;
              }
              return undefined;
            }
            if (id.includes('motion')) return 'vendor-motion';
            if (id.includes('lucide-react')) return 'vendor-icons';
            if (id.includes('swr')) return 'vendor-data';
            if (id.includes('date-fns') || id.includes('clsx') || id.includes('zod')) return 'vendor-utils';
            return undefined;
          },
        },
      },
      chunkSizeWarningLimit: 700,
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
    },
  };
});
