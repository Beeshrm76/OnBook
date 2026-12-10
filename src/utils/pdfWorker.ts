import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

let configured = false;

export function getPdfJs() {
  if (!configured) {
    const embeddedWorkerB64 = (
      window as { __ONBOOK_PDF_WORKER_B64__?: string }
    ).__ONBOOK_PDF_WORKER_B64__;

    if (embeddedWorkerB64) {
      const binary = atob(embeddedWorkerB64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: 'application/javascript' });
      pdfjsLib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(blob);
    } else {
      pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
    }
    configured = true;
  }
  return pdfjsLib;
}
