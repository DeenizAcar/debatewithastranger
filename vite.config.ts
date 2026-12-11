import { defineConfig } from 'vite';

// Defaults so the build works without a .env file (e.g. in CI). Override in .env or the environment.
process.env.VITE_SITE_URL ??= 'https://debate.astranger.workers.dev';
process.env.VITE_CF_BEACON_TOKEN ??= '';

export default defineConfig({
  root: 'client',
  envDir: '..',
  build: { outDir: 'dist', emptyOutDir: true },
});
