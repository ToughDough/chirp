import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(fileURLToPath(import.meta.url))

// Separate one-file build: only the main app entry is included. The font is
// imported from src/assets and assetsInlineLimit embeds it into the CSS bundle.
export default defineConfig({
  plugins: [react()],
  define: { __CHIRP_SINGLE_FILE__: 'true' },
  base: './',
  publicDir: false,
  resolve: {
    alias: {
      '@': resolve(root, 'src'),
    },
  },
  build: {
    outDir: 'dist-single',
    emptyOutDir: true,
    assetsDir: 'assets',
    assetsInlineLimit: Number.POSITIVE_INFINITY,
    cssCodeSplit: false,
    rollupOptions: {
      input: resolve(root, 'single.html'),
      output: {
        inlineDynamicImports: true,
      },
    },
  },
})
