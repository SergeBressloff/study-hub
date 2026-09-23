import { pdfjs } from 'react-pdf'
// The legacy build: see the pdfjs-dist alias in electron.vite.config.ts.
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'
import 'react-pdf/dist/Page/TextLayer.css'

// pdf.js parses PDFs in a web worker so the UI stays responsive.
pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

const assets = new URL('pdfjs/', document.baseURI).toString()

/** Options for react-pdf's <Document>. Defined once, because react-pdf reloads when they change. */
export const PDF_OPTIONS = {
  cMapUrl: `${assets}cmaps/`,
  standardFontDataUrl: `${assets}standard_fonts/`,
  wasmUrl: `${assets}wasm/`
}
