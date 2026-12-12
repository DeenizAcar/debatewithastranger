import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));

// Defaults for values missing from both the environment and .env (e.g. a CI build without .env).
// loadEnv gives environment variables priority over .env, so a value in .env is no longer overwritten.
const DEFAULTS: Record<string, string> = {
  VITE_SITE_URL: 'https://debate.debateastranger.workers.dev',
  VITE_CF_BEACON_TOKEN: '',
};

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, repoRoot, 'VITE_');
  for (const [k, v] of Object.entries(DEFAULTS)) if (env[k] === undefined) process.env[k] = v;
  return {
    root: 'client',
    envDir: repoRoot,
    // In-app browsers (X, Instagram) use the phone's system engine, which can be old (iOS 14-16): keep the syntax
    // and CSS they understand. Newer features used at runtime are guarded (navigator.share, Intl.DisplayNames).
    build: { outDir: 'dist', emptyOutDir: true, target: ['es2019', 'safari14', 'chrome87', 'firefox78', 'edge88'], cssTarget: ['safari14', 'chrome87'] },
  };
});
