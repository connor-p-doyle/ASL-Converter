import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const publicEnvNames = [
  'VITE_TRACK1_API_URL',
  'VITE_TRACK1_LLM_ENABLED',
  'VITE_TRACK1_STT_ENABLED',
  'VITE_EDU_OPENVERSE',
];

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), publicEnvNames);
  const define = {};

  for (const name of publicEnvNames) {
    if (env[name] !== undefined) {
      define[`import.meta.env.${name}`] = JSON.stringify(env[name]);
    }
  }

  return {
    plugins: [react(), tailwindcss()],
    // Publish only the exact, non-secret settings the client uses.
    envPrefix: [],
    define,
  };
});
