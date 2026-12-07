import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

// Dev: forward API / video / chat to a local OnlineBroadcast server.
const target = process.env.OB_API || 'http://localhost:8080';

// GitHub Pages serves the site from /<repo>/ and has no SPA fallback, so:
//  - BASE_PATH sets the base (e.g. "/OnlineBroadcast/"), defaults to "/"
//  - 404.html is a copy of index.html so deep links like /<repo>/someone still load the app
const spaFallback = () => {
  let outDir = 'dist';
  return {
  name: 'spa-404-fallback',
  configResolved(cfg) { outDir = path.resolve(cfg.root, cfg.build.outDir); },
  closeBundle() {
    const dist = outDir;
    if (fs.existsSync(path.join(dist, 'index.html'))) fs.copyFileSync(path.join(dist, 'index.html'), path.join(dist, '404.html'));
  },
  };
};

export default defineConfig({
  base: process.env.BASE_PATH || '/',
  plugins: [react(), spaFallback()],
  build: { chunkSizeWarningLimit: 1200 },
  server: {
    port: 5173,
    proxy: {
      '/api': target,
      '/hls': target,
      '/thumbs': target,
      '/avatars': target,
      '/ws': { target: target.replace(/^http/, 'ws'), ws: true },
    },
  },
});
