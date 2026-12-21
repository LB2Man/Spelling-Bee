import { defineConfig } from 'vite'
export default defineConfig({
  base: './',
  build: { assetsInlineLimit: 2048 },
  server: { host: '127.0.0.1' },
})
