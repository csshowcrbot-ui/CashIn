import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

const siteUrl = (process.env.PUBLIC_SITE_URL || 'https://redactzero.com').replace(/\/+$/, '');

// Astro 5 靜態優先 + Node Standalone Adapter（部署於 Railway）
// 6 個 SEO 落地頁維持靜態預渲染（0 JS 輸出），僅 /api/* 端點以 SSR 執行
export default defineConfig({
  site: siteUrl,
  output: 'static',
  adapter: node({
    mode: 'standalone',
  }),
  integrations: [react()],
  vite: {
    plugins: [tailwindcss()],
    optimizeDeps: {
      // 避免 pdfjs-dist 在開發預編譯時發生 Worker 路徑解析異常
      exclude: ['pdfjs-dist'],
    },
  },
});
