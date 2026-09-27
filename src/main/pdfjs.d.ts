// pdf.js ships no types for its worker. The main process only hands it to pdf.js (see
// `pageText.ts`), so its contents stay opaque.
declare module 'pdfjs-dist/legacy/build/pdf.worker.mjs' {
  export const WorkerMessageHandler: unknown
}
