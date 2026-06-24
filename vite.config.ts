import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// The browser NEVER calls Anthropic directly. All AI traffic routes through the
// local cache server (port 8787), which holds the API key server-side and serves
// identical requests from disk for free on repeat views.
export default defineConfig(({ mode }) => {
  loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react()],
    // Force a single copy of React/ReactDOM. Prevents the
    // "Invalid hook call / more than one copy of React" error.
    resolve: { dedupe: ['react', 'react-dom'] },
    server: {
      port: 3000,
      open: true,
      proxy: {
        // Front-end calls /api/* -> forwarded to the cache server.
        '/api': {
          target: 'http://localhost:8787',
          changeOrigin: true,
        },
      },
    },
  };
});
