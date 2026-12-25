import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  test: {
    include: [
      'src/**/*.{test,spec}.{ts,tsx,js,jsx}',
      'tests/**/*.{test,spec}.{ts,tsx,js,jsx}',
    ],
    environment: 'jsdom',
    env: {
      NEXT_PUBLIC_EVE_CLIENT_ID: 'test-client-id',
      NEXT_PUBLIC_EVE_CALLBACK_URL: 'http://localhost:3000/auth/callback',
    },
    setupFiles: ['./tests/setup.ts'],
    globals: true,
    mockReset: true,
    restoreMocks: true,
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
    coverage: {
      provider: 'v8',
      include: [
        'src/utils/thresholds/**/*.ts',
        'src/auth/**/*.ts',
        'src/services/**/*.ts',
        'src/workers/**/*.ts',
      ],
      exclude: [
        'src/utils/thresholds/index.ts',
        'src/services/esi/IEsiService.ts',
        'src/workers/types.ts',
      ],
      thresholds: {
        'src/utils/thresholds/**/*.ts': {
          statements: 95,
          branches: 90,
        },
        'src/auth/**/*.ts': {
          statements: 85,
          branches: 75,
        },
        'src/services/**/*.ts': {
          statements: 85,
          branches: 75,
        },
        'src/workers/**/*.ts': {
          statements: 85,
          branches: 80,
        },
      }
    },
  },
})
