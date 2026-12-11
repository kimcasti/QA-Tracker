import path from 'path';
import {defineConfig} from 'vite';

// Build de librería del script de carga del widget de observaciones -> dist/observaciones.js
// (IIFE de un solo archivo, sin React ni antd). Se ejecuta después del build principal,
// por eso `emptyOutDir: false`.
export default defineConfig({
  publicDir: false,
  build: {
    emptyOutDir: false,
    minify: 'esbuild',
    target: 'es2019',
    lib: {
      entry: path.resolve(__dirname, 'src/modules/observations/embed/auto.ts'),
      // `QAObservacionesBundle` no pisa `window.QAObservaciones`, que define auto.ts.
      name: 'QAObservacionesBundle',
      formats: ['iife'],
      fileName: () => 'observaciones.js',
    },
  },
});
