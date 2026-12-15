import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {build, defineConfig, type Plugin} from 'vite';

// Solo desarrollo: en producción `observaciones.js` sale de vite.widget.config.ts hacia dist/.
// Aquí se compila al vuelo con esa misma configuración para que la etiqueta <script> del
// modal "Conectar aplicación" funcione en local sin ejecutar `npm run build`.
function serveObservacionesLoader(): Plugin {
  return {
    name: 'serve-observaciones-loader',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (req.method !== 'GET' || (req.url ?? '').split('?')[0] !== '/observaciones.js') {
          next();
          return;
        }

        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');

        try {
          const result = await build({
            configFile: path.resolve(__dirname, 'vite.widget.config.ts'),
            logLevel: 'silent',
            build: {write: false},
          });
          const outputs = Array.isArray(result) ? result : [result];
          const chunk = outputs
            .flatMap((output) => ('output' in output ? output.output : []))
            .find((item) => item.type === 'chunk');
          if (!chunk || chunk.type !== 'chunk') {
            throw new Error('el build del cargador no generó ningún archivo');
          }
          res.statusCode = 200;
          res.end(chunk.code);
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          server.config.logger.error(`[observaciones] no se pudo generar observaciones.js: ${message}`);
          res.statusCode = 500;
          res.end(`console.error(${JSON.stringify(`[observaciones] ${message}`)});`);
        }
      });
    },
  };
}

function createManualChunks(id: string) {
  if (!id.includes('node_modules')) {
    return undefined;
  }

  // Fuentes de la parte pública: un trozo propio evita que caigan en `vendor` (carga inicial).
  // La fuente de los bocetos («Acerca de») va aparte: no debe viajar con la parte pública.
  if (id.includes('/@fontsource/patrick-hand')) {
    return 'sketch-fonts';
  }

  // roughjs y sus dependencias solo los usa el dibujante de bocetos (carga diferida): fuera de `vendor`.
  if (
    id.includes('/roughjs/') ||
    id.includes('/hachure-fill/') ||
    id.includes('/path-data-parser/') ||
    id.includes('/points-on-curve/') ||
    id.includes('/points-on-path/')
  ) {
    return 'sketch-rough';
  }

  if (id.includes('/@fontsource')) {
    return 'public-fonts';
  }

  // Reproductor Lottie de la parte pública: se carga con import() dinámico, nunca en `vendor`.
  if (id.includes('/lottie-web/')) {
    return 'public-lottie';
  }

  if (id.includes('/pdf-lib/') || id.includes('/@pdf-lib/')) {
    return 'pdf-lib-vendor';
  }

  if (id.includes('@tiptap') || id.includes('/prosemirror-') || id.includes('/orderedmap')) {
    return 'tiptap-vendor';
  }

  if (
    id.includes('/antd/') ||
    id.includes('@ant-design') ||
    id.includes('/rc-') ||
    id.includes('/@rc-component/')
  ) {
    return 'antd-vendor';
  }

  if (id.includes('/recharts/') || id.includes('/d3-') || id.includes('/internmap/')) {
    return 'charts-vendor';
  }

  if (
    id.includes('/jspdf/') ||
    id.includes('/html2canvas/') ||
    id.includes('/docx/') ||
    id.includes('/file-saver/')
  ) {
    return 'export-vendor';
  }

  if (id.includes('@google/genai')) {
    return 'ai-vendor';
  }

  if (id.includes('/dayjs/')) {
    return 'date-vendor';
  }

  // `motion` reexporta framer-motion, que depende de motion-dom y motion-utils: los cuatro
  // deben ir juntos o se forma un ciclo vendor <-> ui-vendor.
  if (
    id.includes('/lucide-react/') ||
    id.includes('/motion/') ||
    id.includes('/framer-motion/') ||
    id.includes('/motion-dom/') ||
    id.includes('/motion-utils/') ||
    id.includes('/swapy/')
  ) {
    return 'ui-vendor';
  }

  if (
    id.includes('/react/') ||
    id.includes('/react-dom/') ||
    id.includes('/scheduler/') ||
    id.includes('/react-router-dom/')
  ) {
    return 'react-vendor';
  }

  if (id.includes('@tanstack/react-query') || id.includes('/axios/')) {
    return 'data-vendor';
  }

  if (id.includes('/i18next/') || id.includes('/react-i18next/')) {
    return 'i18n-vendor';
  }

  return 'vendor';
}

export default defineConfig({
  plugins: [react(), tailwindcss(), serveObservacionesLoader()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
  server: {
    // HMR is disabled in AI Studio via DISABLE_HMR env var.
    // Do not modify-file watching is disabled to prevent flickering during agent edits.
    hmr: process.env.DISABLE_HMR !== 'true',
  },
  build: {
    rollupOptions: {
      // Un trozo circular (p. ej. vendor -> ui-vendor -> vendor) compila con código 0 pero
      // deja la web en blanco en producción ("Cannot access 'X' before initialization"),
      // así que se trata como error. Los demás avisos siguen el camino normal.
      onwarn(warning, defaultHandler) {
        if (warning.code === 'CIRCULAR_CHUNK' || /Circular chunk/i.test(warning.message)) {
          throw new Error(`Build abortado: ${warning.message}`);
        }
        defaultHandler(warning);
      },
      // Segunda entrada: formulario del widget de observaciones (iframe). El cargador
      // `observaciones.js` se compila aparte con vite.widget.config.ts.
      input: {
        main: path.resolve(__dirname, 'index.html'),
        widget: path.resolve(__dirname, 'widget.html'),
      },
      output: {
        manualChunks: createManualChunks,
      },
    },
  },
});
