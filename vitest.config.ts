import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';

// Vitest 單元與整合測試設定（驗證 PII 偵測、真塗黑引擎與安全自檢）
export default defineConfig({
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    testTimeout: 30000,
  },
});
