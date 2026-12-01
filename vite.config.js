import { readFileSync } from 'node:fs';
import { isIP } from 'node:net';
import { parseEnv } from 'node:util';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const publicEnvNames = [
  'VITE_TRACK1_API_URL',
  'VITE_TRACK1_LLM_ENABLED',
  'VITE_TRACK1_STT_ENABLED',
  'VITE_EDU_OPENVERSE',
];

const track1UrlName = 'VITE_TRACK1_API_URL';
const loopbackHosts = new Set(['localhost', '127.0.0.1']);
const sameOriginBase = 'https://same-origin.invalid';
const serverSecretNames = [
  'TRACK1_API_TOKEN',
  'TRACK1_LLM_API_KEY',
  'TRACK1_STT_API_KEY',
  'TRACK1_STT_CUSTOM_API_KEY',
];
const credentialPattern = /(?:sk-[A-Za-z0-9_-]{24,}|sk_(?:live|test)_[A-Za-z0-9]{20,}|AIza[A-Za-z0-9_-]{35}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|eyJ[A-Za-z0-9_-]{12,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{18,})/;
const securityHeaders = {
  'Permissions-Policy': 'camera=(self), microphone=(self), display-capture=(self), on-device-speech-recognition=(self)',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
};
const loopbackSocketSources = ['ws://localhost:*', 'ws://127.0.0.1:*', 'wss://localhost:*', 'wss://127.0.0.1:*'];

function readPublicEnvironment(mode) {
  const env = {};
  for (const file of ['.env', '.env.local', `.env.${mode}`, `.env.${mode}.local`]) {
    let source;
    try {
      source = readFileSync(file, 'utf8');
    } catch (error) {
      if (error.code === 'ENOENT') continue;
      throw error;
    }
    // Read literal values. Server secrets must stay outside Vite files and logs.
    const values = parseEnv(source);
    if (serverSecretNames.some((name) => values[name]?.trim())) {
      throw new Error('Keep Track 1 server credentials out of Vite environment files. Use the Python process environment.');
    }
    for (const name of publicEnvNames) {
      if (Object.hasOwn(values, name)) env[name] = values[name];
    }
  }
  for (const name of publicEnvNames) env[name] = process.env[name] ?? env[name];
  return env;
}

function parsePublicApiUrl(value) {
  value = value?.trim();
  if (!value) return {};

  const rootRelative = value.startsWith('/') && !value.startsWith('//');
  try {
    const invalidCharacters = /[\s\\?#\u0000-\u001f\u007f]/;
    const decoded = decodeURIComponent(value);
    const containsServerSecret = serverSecretNames.some((name) => {
      const secret = process.env[name]?.trim();
      return secret && decoded.includes(secret);
    });
    if (invalidCharacters.test(value) || /\$(?:\{|[a-z_])/i.test(decoded)
        || credentialPattern.test(decoded) || containsServerSecret) {
      throw new Error();
    }
    if (rootRelative) {
      const url = new URL(value, sameOriginBase);
      if (url.origin === sameOriginBase && !url.pathname.startsWith('//')) return { base: url.pathname };
    } else if (/^https?:\/\//i.test(value)) {
      const url = new URL(value);
      const secure = url.protocol === 'https:' || loopbackHosts.has(url.hostname);
      // CSP supports 127.0.0.1 as a literal host source. Other IPs need a same-origin API path or a hostname.
      const validHost = /^[a-z\d.-]+$/i.test(url.hostname)
        && (isIP(url.hostname) === 0 || url.hostname === '127.0.0.1');
      if (secure && validHost && !url.username && !url.password) return { base: url.href, origin: url.origin };
    }
  } catch {
    // Never put the configured value in a build error.
  }
  throw new Error(`${track1UrlName} must be a public root-relative path, an HTTPS URL with a hostname, or a localhost/127.0.0.1 URL. Omit credentials, queries, and fragments.`);
}

function productionSecurityPolicy(connections) {
  const policy = [
    "default-src 'none'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data:",
    "media-src 'self' blob:",
    `connect-src ${connections.join(' ')}`,
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join('; ');

  return {
    name: 'production-content-security-policy',
    apply: 'build',
    transformIndexHtml: {
      order: 'pre',
      handler: () => [{
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: policy },
        injectTo: 'head-prepend',
      }],
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = readPublicEnvironment(mode);
  const { base, origin } = parsePublicApiUrl(env[track1UrlName]);
  env[track1UrlName] = base;
  const define = {};

  for (const name of publicEnvNames) {
    const value = env[name];
    if (!value) continue;
    if (name !== track1UrlName && value !== 'true' && value !== 'false') {
      throw new Error(`${name} must be true or false.`);
    }
    define[`import.meta.env.${name}`] = JSON.stringify(value);
  }

  const connections = ["'self'"];
  if (origin) connections.push(origin);
  if (env.VITE_EDU_OPENVERSE === 'true') connections.push('https://api.openverse.org');
  const devPolicy = `connect-src ${[...connections, ...loopbackSocketSources].join(' ')}`;
  return {
    plugins: [react(), tailwindcss(), productionSecurityPolicy(connections)],
    // Publish only the exact, non-secret settings the client uses.
    envPrefix: [],
    define,
    server: { headers: { ...securityHeaders, 'Content-Security-Policy': devPolicy } },
    preview: { headers: { ...securityHeaders, 'Content-Security-Policy': "frame-ancestors 'none'" } },
  };
});
