import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { build } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const tempOutDir = path.join(rootDir, 'dist-standalone');
const publicDir = path.join(rootDir, 'public');
const outputHtmlPath = path.join(publicDir, 'onbook-offline.html');

async function buildStandalone() {
  fs.rmSync(tempOutDir, { recursive: true, force: true });
  fs.mkdirSync(publicDir, { recursive: true });

  await build({
    root: rootDir,
    publicDir: false,
    logLevel: 'warn',
    plugins: [react()],
    optimizeDeps: {
      exclude: ['pdfjs-dist'],
    },
    build: {
      outDir: tempOutDir,
      emptyOutDir: true,
      assetsInlineLimit: 1024 * 1024 * 10,
      cssCodeSplit: false,
      rolldownOptions: {
        output: {
          format: 'iife',
          inlineDynamicImports: true,
          entryFileNames: 'assets/app.js',
          assetFileNames: 'assets/[name][extname]',
        },
      },
    },
  });

  const indexHtmlPath = path.join(tempOutDir, 'index.html');
  const rawHtml = fs.readFileSync(indexHtmlPath, 'utf8');

  const assetsDir = path.join(tempOutDir, 'assets');
  const assetFiles = fs.readdirSync(assetsDir);

  const jsFile = assetFiles.find((f) => f === 'app.js' || (f.endsWith('.js') && !f.includes('worker')));
  const cssFile = assetFiles.find((f) => f.endsWith('.css'));

  if (!jsFile) {
    throw new Error('Could not locate compiled standalone JS bundle.');
  }

  const jsCode = fs.readFileSync(path.join(assetsDir, jsFile), 'utf8').replace(/<\/script/gi, '<\\/script');
  const cssCode = cssFile ? fs.readFileSync(path.join(assetsDir, cssFile), 'utf8').replace(/<\/style/gi, '<\\/style') : '';

  const workerPath = path.join(
    rootDir,
    'node_modules',
    'pdfjs-dist',
    'build',
    'pdf.worker.min.mjs'
  );
  const workerBase64 = fs.readFileSync(workerPath).toString('base64');

  // Remove external asset references and embed inline
  let standaloneHtml = rawHtml
    .replace(/<link[^>]+rel=["']stylesheet["'][^>]*>/gi, '')
    .replace(/<link[^>]+rel=["'](?:manifest|apple-touch-icon)["'][^>]*>/gi, '')
    .replace(/<script[^>]+src=["'][^"']+["'][^>]*><\/script>/gi, '');

  const inlineStyle = cssCode ? `<style>\n${cssCode}\n</style>\n` : '';
  const inlineScripts =
    `<script>window.__ONBOOK_PDF_WORKER_B64__=${JSON.stringify(workerBase64)};</script>\n` +
    `<script>\n${jsCode}\n</script>\n`;

  standaloneHtml = standaloneHtml
    .replace('</head>', () => `${inlineStyle}</head>`)
    .replace('</body>', () => `${inlineScripts}</body>`);

  fs.writeFileSync(outputHtmlPath, standaloneHtml, 'utf8');
  fs.rmSync(tempOutDir, { recursive: true, force: true });

  const sizeKb = Math.round(fs.statSync(outputHtmlPath).size / 1024);
  console.log(`Built standalone offline website: public/onbook-offline.html (${sizeKb} KB)`);
}

buildStandalone().catch((err) => {
  console.error('Standalone build failed:', err);
  process.exit(1);
});
