# Frontend QA Tracker — Node 24

Esta rama valida Node **24.22.3** con Yarn **1.22.22** sin actualizar dependencias ni modificar `yarn.lock`. Se alinea únicamente la metadata de engines de la raíz del lockfile npm conservado.

## Reproducir

1. Seleccionar el Node indicado en `.nvmrc`/`.node-version` y verificar que sus procesos hijos utilizan ese ejecutable.
2. Crear un `node_modules` nuevo; ejecutar `yarn install --frozen-lockfile`.
3. En Linux, ejecutar primero `yarn playwright install --with-deps chromium`: la suite incluye comprobaciones DOM que necesitan un navegador real. Después ejecutar `yarn test:unit --test-concurrency=1` y `node node_modules/typescript/bin/tsc --noEmit --incremental false`.
4. Ejecutar los scripts offline `test-stitch-gallery.test.mjs`, `test-canvas-workspace.test.mjs` y `evidence-layout.test.mjs` desde el directorio cliente. Crear un `QA_SECURITY_SCRATCH` externo y dirigir TEMP/TMP a ese espacio.
5. Compilar Docker con `VITE_API_URL` del entorno autorizado y `VITE_USE_SERVICE_AUTH=false`, sin claves privadas. Las variables VITE son públicas y se incorporan al build.

Las pruebas geométricas del modal fijan `motion:false` solo en el ConfigProvider del fixture, para no medir la transformación intermedia de entrada de Ant Design. Las aserciones de anchura, altura, columnas, imagen y botón de guardar se conservan; no hay cambios del modal en producción.

Para verificar los flujos reales usar una API Node 24 y una base MySQL exclusivamente sintética, nunca una API o base de clientes. El Node del frontend se usa para herramientas/compilación; el artefacto final del contenedor se sirve con Nginx. No copiar `node_modules` del host al contenedor.

Cloudinary, correo, Jira, IA y Stitch requieren configuración y aprobación independientes para una comprobación real. Los fixtures offline no certifican esos proveedores. Los resultados y credenciales sintéticas de la validación se guardan fuera de Git.

La rama es local: este trabajo no autoriza push, integración a main ni despliegue. Mantener el commit anterior como referencia de rollback y coordinar la publicación con la API.
