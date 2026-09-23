import { resolve } from 'path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { viteStaticCopy } from 'vite-plugin-static-copy'

const shared = { '@shared': resolve('src/shared') }

// pdf.js loads these at runtime: CMaps and standard fonts for PDFs that don't embed their
// fonts, and wasm image decoders for scanned pages. They are served from /pdfjs/.
const pdfjsAssets = viteStaticCopy({
  targets: ['cmaps', 'standard_fonts', 'wasm'].map((dir) => ({
    src: `../../node_modules/pdfjs-dist/${dir}/*`,
    dest: `pdfjs/${dir}`,
    rename: { stripBase: true }
  }))
})

export default defineConfig({
  main: { resolve: { alias: shared } },
  preload: { resolve: { alias: shared } },
  renderer: {
    resolve: {
      alias: [
        { find: '@renderer', replacement: resolve('src/renderer/src') },
        { find: '@shared', replacement: shared['@shared'] },
        // pdf.js 6 uses JavaScript newer than Electron's Chromium supports. Its "legacy"
        // build is the same code with polyfills, so react-pdf gets that instead.
        {
          find: /^pdfjs-dist$/,
          replacement: resolve('node_modules/pdfjs-dist/legacy/build/pdf.mjs')
        },
        {
          find: /^pdfjs-dist\/web\/pdf_viewer\.mjs$/,
          replacement: resolve('node_modules/pdfjs-dist/legacy/web/pdf_viewer.mjs')
        }
      ]
    },
    plugins: [react(), tailwindcss(), pdfjsAssets]
  }
})
