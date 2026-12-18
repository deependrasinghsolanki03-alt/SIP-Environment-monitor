import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

const rootPath = decodeURIComponent(new URL('.', import.meta.url).pathname).replace(
  /^\/([A-Za-z]:)/,
  '$1',
);
const srcPath = decodeURIComponent(new URL('./src', import.meta.url).pathname).replace(
  /^\/([A-Za-z]:)/,
  '$1',
);

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, rootPath, '');
  const workerTarget = (
    env.CLOUDFLARE_WORKER_URL ||
    'https://smart-environment-api.deependrasinghsolanki03.workers.dev'
  )
    .trim()
    .replace(/\/+$/, '');
  const deviceToken = (env.DEVICE_TOKEN || '').trim();

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': srcPath,
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            'vendor-react': ['react', 'react-dom', '@tanstack/react-query', 'zustand'],
            'vendor-motion': ['framer-motion', 'lucide-react'],
            'vendor-echarts': ['echarts/core', 'echarts/charts', 'echarts/components', 'echarts/renderers'],
          },
        },
      },
    },
    server: {
      port: 5173,
      proxy: {
        '/api/v1': {
          target: workerTarget,
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/v1/, '/api/dashboard'),
          headers: deviceToken
            ? { Authorization: `Bearer ${deviceToken}` }
            : undefined,
        },
      },
    },
  };
});
