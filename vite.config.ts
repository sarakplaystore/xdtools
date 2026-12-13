process.env.VITE_CONFIG_NATIVE_IGNORE_WARNING = 'true';

import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { handleEditApi } from './src/engine/editApi';

function editApiPlugin(): Plugin {
  return {
    name: 'xdtools-edit-api',
    configureServer(server) {
      server.middlewares.use('/api/edit', async (req, res) => {
        await handleEditApi(req, res);
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use('/api/edit', async (req, res) => {
        await handleEditApi(req, res);
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), editApiPlugin()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    // The Arena preview proxies the dev server under *.e2b.app.
    allowedHosts: ['.e2b.app', 'localhost'],
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
    allowedHosts: ['.e2b.app', 'localhost'],
  },
  // harfbuzzjs locates its .wasm relative to its own module URL; pre-bundling would break that.
  optimizeDeps: { exclude: ['harfbuzzjs'] },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  worker: { format: 'es' },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    setupFiles: ['tests/setup.ts'],
    testTimeout: 60000,
  },
});
