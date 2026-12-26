import { readFileSync } from 'node:fs';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

function loadPreviewHeaders(headersPath: string): Record<string, string> {
  const raw = readFileSync(headersPath, 'utf8');
  const lines = raw
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((line) => !/^\s*#/.test(line) && line.trim() !== '');

  const starIdx = lines.findIndex((line) => line.trim() === '/*');
  if (starIdx === -1) {
    throw new Error(`Missing \`/*\` header block in ${headersPath}`);
  }

  const headers: Record<string, string> = {};
  for (let i = starIdx + 1; i < lines.length; i += 1) {
    const line = lines[i] ?? '';
    if (!/^\s+\S/.test(line)) break;
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) {
      throw new Error(`Malformed header line in ${headersPath}: "${line.trim()}"`);
    }
    const name = line.slice(0, colonIdx).trim();
    const value = line.slice(colonIdx + 1).trim();
    headers[name] = value;
  }

  if (Object.keys(headers).length === 0) {
    throw new Error(`Empty \`/*\` header block in ${headersPath}`);
  }
  return headers;
}

const previewHeaders = loadPreviewHeaders(path.resolve(__dirname, './public/_headers'));

export default defineConfig({
  plugins: [react()],
  envPrefix: 'NEXT_PUBLIC_',
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 3006,
    strictPort: true,
  },
  preview: {
    port: 3006,
    strictPort: true,
    headers: previewHeaders,
  },
  worker: {
    format: 'es',
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
