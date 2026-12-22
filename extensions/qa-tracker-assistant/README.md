# QA Tracker Assistant 0.2.0 · extensión local MV3

Panel lateral en español para Chrome/Edge 116+ (React + TypeScript, empaquetado con esbuild). Tiene dos flujos, elegidos desde la pantalla de Inicio:

- **Pruebas UAT** (sin cuenta): abre el enlace público `/uat/<token>`, lista las pruebas asignadas, permite registrar resultado, comentario y evidencia en las que el enlace permita, y termina con «Finalizar evaluación» en el propio panel (resumen y confirmación; un solo envío verificado).
- **Prueba exploratoria** (con la sesión de QA Tracker): conecta con la pestaña activa de QA Tracker, elige una ejecución exploratoria existente, toma notas con imágenes y permite pausar, reanudar y finalizar con guardados verificados.

No crea ejecuciones ni casos, no reabre evaluaciones UAT finalizadas (eso lo hace un responsable de QA en la web) y no integra Jira. La guía para la persona usuaria está en `LEEME.txt` (se copia a `dist/`).

## Compilar e instalar

Desde la carpeta `client` de este repositorio, con sus dependencias ya instaladas:

```sh
node extensions/qa-tracker-assistant/scripts/build.mjs
```

Genera `extensions/qa-tracker-assistant/dist` con `manifest.json`, `panel.html`, `panel.js`, `panel.css`, `annotate.css`, `background.js`, `LEEME.txt` e `icons/`. No se carga ningún dotenv (`import.meta.env` se define como `{}`); React, Ant Design, Tiptap y DOMPurify se empaquetan localmente. No se instalan paquetes nuevos. `dist/` está ignorado por Git.

En `chrome://extensions` o `edge://extensions` activa **Modo de desarrollador** y usa **Cargar descomprimida** con `dist`. El modo desarrollador debe seguir activado: si se desactiva, el navegador deshabilita la extensión. Un ZIP de `dist` debe llevar su contenido en la raíz; `dist/` es la variante de desarrollo (con los entornos locales) y no es una extensión firmada ni de tienda: para publicar usa la variante de tienda (siguiente sección).

## Variante de tienda

Para Chrome Web Store y Edge Add-ons hay una variante sin entornos de desarrollo locales. El build normal (`dist/`) no cambia.

```sh
node extensions/qa-tracker-assistant/scripts/build.mjs --store          # solo la carpeta dist-store/
node extensions/qa-tracker-assistant/scripts/package-store.mjs          # build de tienda + ZIP
```

Qué cambia respecto al build normal (`--store`, en cualquier posición junto al argumento opcional de carpeta de salida; por defecto `dist-store/`, ignorada por Git):

- `esbuild` recibe `define: {__QA_STORE_BUILD__: true}` (`false` en el build normal). En `src/core.ts`, `PROFILES` es un ternario sobre esa constante, así que la minificación elimina del bundle los tres perfiles locales (`local`, `local-feature`, `local-ip`); quedan `web-production` y `digheon`. Si la constante no existe (pruebas que importan `core.ts` directamente), se comporta como el build normal. `getProfile()` sin argumento sigue siendo `'local'`: en la tienda ese perfil no existe y por tanto lanza «Selecciona un entorno conocido» (falla cerrado, no cae en producción); nada del código lo llama sin argumento.
- El `manifest.json` copiado se transforma (el fuente no cambia): se quitan de `host_permissions` las entradas `http://` y de `connect-src` de la CSP las fuentes `http://`. Si tras transformar queda `localhost`, `127.0.0.1` o `http://`, el build falla.
- Todo lo demás (iconos, HTML, CSS, `LEEME.txt`) es igual.

`scripts/package-store.mjs [carpeta-de-build] [ruta-del-zip]` ejecuta ese build y escribe `qa-tracker-assistant-<version>-store.zip` (versión del manifiesto) en la carpeta de la extensión (`*.zip` está ignorado), con el contenido de la carpeta de tienda en la raíz del ZIP. El escritor ZIP es propio (`scripts/zip.mjs`, solo `node:zlib`): rutas con `/`, entradas ordenadas, fecha fija (mismo contenido, mismos bytes), deflate, sin ZIP64. Al terminar imprime la ruta, el tamaño y los archivos.

- Cada subida a la tienda exige subir `version` en `manifest.json`; la tienda rechaza una versión igual o menor a la ya publicada.
- El ID de la extensión de tienda es distinto del de la cargada descomprimida: son dos extensiones separadas (almacenamiento y permisos de micrófono incluidos), y quien pase de una a otra debe quitar la manual.

Los textos de la ficha, la justificación de permisos, el uso de datos y las imágenes para Chrome Web Store y Edge Add-ons están en `TIENDA.md`.

## ZIP que descarga la web

La web ofrece la extensión en «Mis integraciones» y en Configuración → Integraciones. El archivo que descarga es `public/guias/qa-tracker-assistant.zip` (variante de tienda, versionado en el repositorio). Desde `client`:

```sh
npm run build:extension-zip
```

Regenéralo cada vez que cambie la versión o haya cambios de la extensión que publicar. La constante `ASSISTANT_EXTENSION_VERSION` de `src/modules/assistant/extensionRelease.ts` debe coincidir con `version` de `manifest.json` (lo comprueba `tests/assistantExtensionZip.test.ts`).

## Iconos

El manifiesto declara `icons` (16, 32, 48 y 128 px) y `action.default_icon` (16 y 32 px), que apuntan a `icons/icon-*.png`; `scripts/build.mjs` copia la carpeta `icons/` a `dist/`. Son el logo de la web (`client/src/assets/logo.png`) recortado al emblema (escudo con lupa), porque el logo completo con su texto y su margen es ilegible a 16 o 32 px. Para regenerarlos (por ejemplo, si cambia el logo), desde `client`:

```sh
node extensions/qa-tracker-assistant/scripts/make-icons.mjs
```

El script usa el Chromium de Playwright (ya es dependencia; no hay `sharp` ni `jimp`) para dibujar el recorte en un canvas y reducirlo por mitades con remuestreo de calidad alta; escribe los cuatro PNG en `icons/`, que se versionan con la extensión. El recorte (`CROP`) está al principio del script. Si el manifiesto declara iconos, toda carpeta de prueba que copie el manifiesto debe incluir también `icons/` (lo hace `capture-browser.test.mjs`).

## Imágenes de tienda

`scripts/make-store-images.mjs` genera en `store-assets/` las imágenes que piden Chrome Web Store y Edge Add-ons: cinco capturas de 1280 x 800 (`captura-1-inicio.png` … `captura-5-exploratoria.png`), la promocional de 440 x 280 (`promo-440x280.png`) y el logo de 300 x 300 (`logo-300.png`). Las capturas y la promocional son PNG RGB de 8 bits sin canal alfa; el script comprueba medidas, tipo de color y peso (menos de 1 MB) antes de escribirlas. Los PNG se versionan. Desde `client`:

```sh
node extensions/qa-tracker-assistant/scripts/make-store-images.mjs
```

Cada captura es una composición con el panel REAL de la extensión: se renderiza con el arnés de las pruebas de interfaz (`tests/ui-harness.mjs`), con perfil de producción de QA Tracker, `window.chrome` simulado y datos sintéticos del proyecto ficticio «Cafeterra · Tienda en línea»; todas las peticiones se interceptan y no sale nada a la red. El reloj y la zona horaria están fijos, así que el resultado es reproducible. El panel se captura a 380 px CSS con escala 1 y se coloca sin reescalar junto a una tienda ficticia dibujada con HTML. La tipografía Archivo sale de `@fontsource-variable/archivo` (sin red) y el script falla si no llega a cargarse. El script también falla si el panel muestra «Local», «localhost», «synthetic», «ejemplo» o un identificador de enlace.

Para cambiar titulares y líneas de apoyo, edita `SCREENS`; para cambiar los datos de demostración, los bloques «Datos de demostración» (pruebas UAT, notas y comentario). Si el arnés o el panel cambian, vuelve a ejecutar el script y revisa las imágenes a ojo antes de versionarlas. Los textos de la ficha están en `TIENDA.md`.

## Ambiente planificado de la ejecución

La barra de contexto muestra, debajo del título, una línea «Ambiente:» con lo que QA definió al planificar la ejecución. Es **solo lectura**: la extensión no detecta nada del navegador y no guarda nada.

- Fuente: en UAT, los campos dentro de `testRun` de `GET /api/public-uat/:token`; en exploratoria, los atributos del test-run de `listRuns`/`loadRun` (llegan tal cual en `Run`). Campos leídos: `browser`, `browserVersion`, `deviceType`, `operatingSystem`, `osVersion` (la API puede enviar además resolución, entorno y build; la barra no los muestra). Todos son opcionales: una API que aún no los entrega (sandbox, producción) simplemente no muestra la línea.
- Formato (`plannedEnvironment` en `format.ts`): navegador + versión, dispositivo, sistema operativo + versión (nada más: sin resolución, entorno ni build), separados por « · » y solo los que existan; si no hay ninguno de esos tres grupos no hay línea; no se repite el nombre si la versión ya empieza por él («Chrome 122»). Las etiquetas (Chrome, Escritorio, macOS…) están en `strings.ts` (`env.*`); un valor desconocido se muestra tal cual.
- Todo es texto plano (nunca HTML), sin caracteres de control y recortado a 60 caracteres por campo. Para lectores de pantalla se lee «Ambiente: Chrome 122, Escritorio, …» (la versión visual con « · » va en `aria-hidden`).

## UAT: campo de comentarios y dictado por voz

El campo «Comentarios y evidencia» de UAT es el mismo `EvidenceRichEditor` compartido que usa la web, configurado como el campo «agregar un comentario» del widget de observaciones: `showFormatting={false}`, `showMarkers={false}`, `showTables={false}`, `showImageUpload={false}` y `dictationPlacement="header"` con la etiqueta en la fila superior. No hay barra de formato ni marcadores; queda el micrófono. Sigue aceptando texto y pegar/soltar una imagen (flujo «Revisa la captura»), y un comentario ya guardado con negrita, listas, marcadores o imágenes se muestra y se reenvía sin perder el formato. La exploratoria no cambia (`editor-wrap-explorer`: barra completa y dictado oculto por CSS).

- **Maquetación.** Las utilidades de Tailwind no existen en el panel, así que `panel.css` maqueta el componente compartido bajo `.editor-wrap-uat` (en `rem`): la etiqueta a la izquierda, el micrófono arriba a la derecha y el estado/errores debajo de la caja. El contenedor del dictado conserva su caja (el componente compartido mide su visibilidad con `getClientRects()`) y la línea de estado reserva su alto: el dictado se cancela al pulsar fuera y, si esa línea desapareciera, los botones de debajo se moverían antes de soltar el clic.
- **Dictado.** Web Speech API del navegador (`webkitSpeechRecognition`, `es-CO`); el texto entra como texto plano (`insertText`, nunca HTML) y cuenta como edición («Cambios sin guardar»). El mecanismo compartido lo detiene al perder el foco/visibilidad, al deshabilitarse el campo (guardando, revisión de captura, solo lectura) y al cambiar su `sessionKey` (`voiceSessionKey = documentId` de la prueba). `UatCaseView` le devuelve al editor el HTML que él mismo emitió (y `<p></p>` si está vacío) para que su `sessionKey` no cambie con cada frase y el dictado no se corte solo.
- **Permiso del micrófono (sin tocar el manifiesto ni `src/`).** En el panel lateral Chrome no muestra el aviso de permiso, y sin permiso concedido al origen `chrome-extension://<id>` `SpeechRecognition.start()` falla con `not-allowed`. `src/mic-permission.ts` consulta `navigator.permissions.query({name: 'microphone'})` y `components/useDictationGuard.tsx` intercepta en fase de captura (`onClickCapture` del contenedor del editor UAT) el clic del micrófono: `granted` lo deja pasar; `prompt`/no disponible lo cancela y muestra el aviso con «Permitir micrófono» (abre `mic-permission.html` con `chrome.tabs.create`); `denied` lo cancela y explica el bloqueo. El panel escucha el `change` del `PermissionStatus` (y vuelve a consultar al recuperar el foco) y, al pasar a `granted`, informa «Micrófono permitido. Pulsa el micrófono para dictar.» sin iniciar el dictado. La intercepción no depende del texto ni de la estructura del componente compartido: con formato, marcadores y tablas ocultos el único botón del contenedor es el micrófono, así que se frena cualquier clic en un botón del contenedor salvo el ya pulsado (`aria-pressed="true"`, «Detener dictado»): si el componente compartido cambia, falla cerrando, no abriendo.
- **Página de permiso.** `mic-permission.html` + `src/mic-permission-page.ts` (empaquetada por `scripts/build.mjs` junto con `mic-permission.css`; sin scripts en línea, así que respeta la CSP). Al pulsar «Permitir micrófono» llama a `getUserMedia({audio: true})`, detiene de inmediato todas las pistas (no se graba ni se guarda audio), muestra «Listo. Vuelve al panel de QA Tracker Assistant.» e intenta cerrar la pestaña (`tabs.getCurrent` + `tabs.remove`). Si se rechaza o está bloqueado explica los pasos y ofrece «Reintentar»; sin micrófono lo dice. No añade permisos, hosts ni `web_accessible_resources` al manifiesto.
- **Privacidad.** Ni se graba ni se guarda audio; el navegador puede enviarlo a su servicio de reconocimiento de voz (el aviso del panel y la página de permiso lo dicen). Sin peticiones de red propias nuevas.

## UAT: una sola imagen por captura

Al añadir una captura en una prueba UAT, la imagen queda solo dentro del comentario. Con un enlace que permite comentar y subir evidencia, `draft.evidenceImage` sigue a la primera imagen del comentario (como `derivePublicUatEvidencePayload` en la web): si la persona borra la imagen antes de guardar, la evidencia vuelve a lo guardado y no se envía. El recuadro «Evidencia» aparte solo se muestra cuando la evidencia no está ya en el comentario (el enlace no permite comentar, o es una evidencia guardada antes por otra vía), con el rótulo «Evidencia por guardar» si aún no está en el servidor y «Evidencia guardada» si sí. Escribir texto nunca recalcula la evidencia. Con la evaluación finalizada, la barra muestra «Finalizada» en lugar de «Vence el …».

## Estructura de `src/`

| Archivo | Qué hace |
|---|---|
| `panel.tsx` | Arranque y `<App/>`: estado global, cambio de vistas, restauración al abrir. |
| `views/Home.tsx` | Inicio: tarjetas UAT y exploratoria; la tarjeta exploratoria sigue a la pestaña activa. |
| `views/RunPicker.tsx` | Elegir ejecución: búsqueda sin tildes, «Este proyecto», bloque «Finalizadas». |
| `views/ExplorerWorkspace.tsx` | Notas, editor, capturas, pausar/reanudar/finalizar, conflicto 409, guardado incierto. |
| `views/UatWorkspace.tsx` | Lista «Tus pruebas», tarjeta «Cierre de evaluación» (`UatClosing`), vista de una prueba, guardado por campos cambiados, diálogo de cambios sin guardar. |
| `components/` | `ContextBar`, `SaveStatus`, `Notice`, `ConfirmDialog`, `CapturePreview`, `NoteList`, `NoteEditorForm`, `UatList`, `UatClosing`, `UatCaseView`, `RadioChips`, `RichContent`, `Spinner`. |
| `core.ts` | Perfiles, transporte HTTP (`makeApi`), escrituras verificadas (`writeNote`, `transitionRun`, `writeUat`, `completeUat`, `exclusive`, `pending`, `reconciles`). |
| `browser.ts` | `connect()` (única lectura del JWT), `sanitizeEvidence`, `profileFromUrl`, `permissionOrigins`. |
| `tab-context.ts` | `describeActiveTab` y `watchActiveTab`: solo leen la URL de la pestaña activa. |
| `session-store.ts` | Conexión, último contexto y borradores en `chrome.storage.session`. |
| `font-scale.ts`, `components/FontSizeControl.tsx` | Preferencia de tamaño de letra (lista de valores, lectura saneada, pasos, `--font-scale`) y el botón «Aa» con su desplegable. |
| `hooks.ts` | `useDraftBackup` (respaldo automático con `flush` y `discard`), `useSaveState`, `useNotice`. |
| `errors.ts`, `strings.ts`, `format.ts` | Explicación de errores en llano, todos los textos visibles, fechas y estados cortos. |
| `mic-permission.ts`, `mic-permission-page.ts`, `mic-permission.css`, `components/useDictationGuard.tsx` | Consulta del permiso del micrófono, página que lo pide en una pestaña y guarda que frena el clic del micrófono de UAT hasta que esté concedido. |
| `capture.ts`, `image-input.ts`, `uat-link.ts`, `uat-types.ts`, `note-types.ts`, `background.ts`, `panel.css` | Captura de pantalla, pegado de imágenes, validación del enlace UAT, tipos, abrir el panel al pulsar el icono y estilos. |

Reutiliza del cliente web (`client/src`) el editor `EvidenceRichEditor`, el modelo del cuaderno exploratorio y `parseExploratoryNotebook`; no se modifica nada fuera de esta carpeta.

## Entornos y permisos

| Entorno | Web | API | `dist/` | Tienda |
|---|---|---|---|---|
| Local (localhost:3002) | `http://localhost:3002` | `http://localhost:1338` | sí | no |
| Local de pruebas (localhost:3000) | `http://localhost:3000` | `http://localhost:1337` | sí | no |
| Local (127.0.0.1:3002) | `http://127.0.0.1:3002` | `http://127.0.0.1:1338` | sí | no |
| Digheon (producción) | `https://qa-tracker-client.sandbox.digheontech.com` | `https://qa-tracker-api.sandbox.digheontech.com` | sí | sí |
| QA Tracker (producción) | `https://www.qa-tracker.online` (UAT también en `https://qa-tracker.online`) | `https://api-production-cd96.up.railway.app` | sí | sí |

El destino sale de la URL exacta de la pestaña activa (exploratoria) o del enlace UAT pegado; nunca se deduce una API a partir de un nombre de host arbitrario, y una URL desconocida no cae en local. Producción exige marcar una casilla antes de conectar. La interfaz muestra solo la etiqueta del entorno, no las URLs.

Manifiesto: permisos `activeTab`, `scripting`, `storage`, `sidePanel`; hosts `localhost`, `127.0.0.1`, la web Digheon y `www.qa-tracker.online` (en la variante de tienda, solo los dos últimos, y la CSP sin `http://`); las dos APIs remotas son opcionales y se piden con un clic. No hay `tabs` ni `<all_urls>`. La CSP de las páginas (`script-src 'self'`, `connect-src` solo a las APIs listadas) no se relaja. Chrome no restringe puertos en patrones de host: el acceso local abarca también sus APIs, pero el código y la CSP mantienen los puertos exactos.

### Imágenes y CSP (`img-src`)

La directiva `img-src` del manifiesto admite únicamente imágenes propias (`'self'`), `data:`, `blob:` y las de `https://res.cloudinary.com/dpzwma6ep/`, que es donde la web sube las imágenes de los pasos de prueba y de las evidencias. Cualquier otra imagen externa (otra cuenta de Cloudinary, otro dominio, `http:`) queda bloqueada por la CSP y no se ve en el panel. Si otro entorno usa otra cuenta de Cloudinary, hay que añadir su prefijo (con la barra final) a `img-src` en `manifest.json`.

## Revisión de capturas («Marcar o tapar»)

`components/CapturePreview.tsx` muestra la vista previa tal como se añadiría. «Marcar o tapar» abre el mismo `ScreenshotEditor` que usa el widget «Enviar comentario» (se importa de `src/modules/observations/widget/annotate/`, no se copia) a pantalla completa, con las herramientas rectángulo, óvalo, línea, flecha, texto, desenfocar, **tapar**, deshacer/rehacer y zoom. Los textos del editor salen de `widgetMessages('es')`.

- **Datos sensibles: usa «Tapar».** «Desenfocar» solo pixela; «Tapar» pinta un rectángulo opaco `#111827` (los píxeles originales desaparecen de la imagen resultante). «Tapar» es una herramienta opcional del editor compartido (`enableCover`, oculta por defecto: el widget no cambia) y la extensión la activa.
- El origen se reduce a 1280 px de lado mayor antes de abrir la revisión. El editor aplana (origen + marcas) y la extensión vuelve a codificar con `encodeJpeg(..., {limit: 600000})`; si no cabe, muestra el aviso de imagen demasiado grande.
- Las marcas se conservan mientras dura la revisión: al reabrir el editor se pueden mover, borrar o deshacer sobre la imagen original.
- Mientras el editor está abierto, el resto del documento queda inerte (`inert`) y el editor vive en su propia raíz de React, así que ni Tab ni los atajos del panel (Ctrl+Enter) actúan por detrás. Al cerrarlo el foco vuelve a «Marcar o tapar».
- **Estilos del editor.** El editor usa clases de Tailwind y la extensión no incluye Tailwind. `scripts/editor-styles.mjs` (llamado desde `scripts/build.mjs`) compila con `tailwindcss` y `@tailwindcss/node`/`@tailwindcss/oxide` (ya presentes en `node_modules`, sin dependencias nuevas ni red) SOLO las utilidades que aparecen en `src/modules/observations/widget/annotate/`, sin reset (preflight) y sin capas, y las limita al ámbito `.qa-capture-editor` (el contenedor del editor). Resultado: `dist/annotate.css`, enlazado desde `panel.html`. Al estar limitadas a ese ámbito no cambian nada del resto del panel, aunque otros componentes compartidos usen clases con nombres de Tailwind (hay una prueba que lo comprueba comparando los estilos calculados con y sin la hoja).

## Invariantes de seguridad

1. Sin formulario de contraseña. El JWT se lee solo con `connect()` (clave `qa_tracker_api_jwt` de la pestaña activa, mundo aislado) y vive en memoria y en `chrome.storage.session` con acceso `TRUSTED_CONTEXTS`; nunca en `storage.local/sync`, DOM, URL ni registros. Detectar o seguir pestañas nunca lee credenciales ni inyecta scripts.
2. `chrome.permissions.request` solo se llama tras un clic de la persona. El enlace UAT público no envía credenciales.
3. Todo HTML de la API o del portapapeles pasa por `sanitizeEvidence` antes de mostrarse (`RichContent`, editor) o enviarse.
4. Las imágenes solo entran por la vista previa de revisión (captura o UNA imagen pegada PNG/JPG/WebP de hasta 8 MB) y se pueden marcar y tapar con el editor del widget («Marcar o tapar»); la imagen que se añade siempre es la aplanada (origen + marcas) y la original nunca sale del componente. Se rechazan HTML con `<img>`, archivos arrastrados y copias sin revisar; si el enlace UAT no permite evidencia, también se rechaza cualquier cambio de imágenes.
5. En UAT solo se envían los campos que la persona cambió y que el enlace permite (`allowResultEditing`, `allowCommentEditing`, `allowEvidenceUpload`). Una recarga no convierte cambios remotos en cambios locales: lo no tocado sigue al servidor.
6. El guardado en el servidor es siempre explícito (botón o Ctrl+Enter). Si queda incierto no se reenvía: se bloquea hasta «Comprobar guardado», que recarga y reconcilia sin duplicar.
7. Los borradores respaldados (hasta 6, en `storage.session`) no son guardado: el aviso de «Guardado a las HH:mm» solo sale tras una escritura verificada. Tras guardar o descartar, el respaldo se elimina y no vuelve a escribirse hasta que la persona cambie algo.
8. No se usan `window.confirm`, `alert` ni `prompt`: las confirmaciones son diálogos propios.

## Tamaño de letra

El botón «Tamaño de letra» (una «A», `FontSizeControl`) está arriba a la derecha de todas las pantallas: a la derecha del título en Inicio y en la primera fila de `ContextBar` (junto a «Inicio»/«Volver»/«Cambiar enlace») en el resto. Abre un desplegable propio con un `<input type="range">` (una «A» pequeña y una grande que avanzan un paso, valor «110 %» y «Restablecer»). Escala fija: 80, 90, 100 (por defecto), 110, 120, 130, 140 y 150 %; se aplica en vivo. Se cierra con Escape, clic fuera o volviendo a pulsar el botón, y el foco vuelve al botón.

- **Cómo escala.** La variable `--font-scale` fija `:root { font-size: calc(15px * var(--font-scale)) }` y todos los tamaños de texto de `panel.css` están en `rem` (`calc(17rem / 15)` = 17 px a 100 %), así que a 100 % todo mide igual que antes. `body` fija `font-size: 1rem` de forma explícita (Chrome aplica 75 % a `body` en `chrome-extension://`). El tema de antd (`fontSize` del `ConfigProvider`, también el del editor de capturas) usa `14 * escala`, y el editor de capturas usa rem de Tailwind. No se usa `zoom` ni `transform: scale`. Iconos, bordes y rellenos siguen en px.
- **Persistencia (única excepción a la regla de no persistir).** La escala se guarda SOLO como un número (p. ej. `1.3`) en `localStorage` de la página de la extensión, clave `qa-assistant.font-scale`, y solo desde `src/font-scale.ts`; se aplica de forma síncrona al arrancar. Al leer se valida contra la lista; cualquier otro valor, o un `localStorage` inaccesible, da 100 % sin error. Tokens, enlaces, borradores y sesión siguen en `chrome.storage.session`; no se usa `chrome.storage.local/sync`.

## Pruebas

Desde `client`:

```sh
node node_modules/typescript/bin/tsc -p extensions/qa-tracker-assistant/tsconfig.json --pretty false
node extensions/qa-tracker-assistant/scripts/build.mjs
node --test extensions/qa-tracker-assistant/tests/mic-permission.test.mjs extensions/qa-tracker-assistant/tests/core.test.mjs extensions/qa-tracker-assistant/tests/api-contract.test.mjs extensions/qa-tracker-assistant/tests/browser.test.mjs extensions/qa-tracker-assistant/tests/capture.test.mjs extensions/qa-tracker-assistant/tests/errors.test.mjs extensions/qa-tracker-assistant/tests/tab-context.test.mjs extensions/qa-tracker-assistant/tests/session-store.test.mjs extensions/qa-tracker-assistant/tests/format.test.mjs extensions/qa-tracker-assistant/tests/font-scale.test.mjs
node --test extensions/qa-tracker-assistant/tests/ui.test.mjs extensions/qa-tracker-assistant/tests/ui-smoke.test.mjs
node --test extensions/qa-tracker-assistant/tests/browser-build.test.mjs extensions/qa-tracker-assistant/tests/browser-load.test.mjs extensions/qa-tracker-assistant/tests/browser-host-access.test.mjs extensions/qa-tracker-assistant/tests/capture-browser.test.mjs
node --test extensions/qa-tracker-assistant/tests/store-package.test.mjs extensions/qa-tracker-assistant/tests/store-load.test.mjs
node --test extensions/qa-tracker-assistant/tests/store-images.test.mjs
```

- Las pruebas de lógica (`core`, `api-contract`, `browser`, `capture`, `errors`, `tab-context`, `session-store`, `format`, `font-scale`) no usan red ni navegador.
- `ui.test.mjs` y `ui-smoke.test.mjs` comparten `ui-harness.mjs`: compilan el panel real con esbuild, lo sirven en local con la CSP del manifiesto y lo abren en Chromium (`channel: 'chromium'`) con un `window.chrome` simulado (el `storage.session` simulado devuelve copias con las claves reordenadas, como Chrome) y respuestas HTTP sintéticas interceptadas. Toda URL no prevista se aborta y hace fallar la prueba; también fallan un diálogo nativo, una llamada a `confirm/alert/prompt`, un error de página sin capturar o una petición con credenciales mal enviadas.
- `browser-build`, `browser-load` y `browser-host-access` construyen la extensión en una carpeta temporal propia (`scripts/build.mjs <carpeta>`, ver `tests/build-fixture.mjs`) y la cargan en un perfil temporal de Chromium; `capture-browser` genera su propia carpeta. Ya no comparten `dist/`, así que pueden ejecutarse juntos y en paralelo sin competir (antes, reconstruir `dist/` mientras otro archivo lo cargaba provocaba tiempos de espera). Un build manual con `scripts/build.mjs` sin argumento sigue escribiendo en `dist/`. `capture-browser` usa Edge por defecto (`QA_CAPTURE_CHANNEL`); `browser-host-access` admite `QA_ASSISTANT_BROWSER_CHANNEL`.
- `store-package.test.mjs` (sin navegador) construye en carpetas temporales la variante de tienda y comprueba el manifiesto (hosts, CSP exacta), que `panel.js` de tienda no contiene los perfiles locales (y el normal sí), y el ZIP con un lector propio de la prueba (EOCD, directorio central, inflate, CRC, nombres seguros, mismos bytes que la carpeta). `store-load.test.mjs` carga la variante de tienda en Chromium: service worker, pantalla de Inicio sin errores de consola/CSP y un enlace UAT local ya no se acepta.
- `store-images.test.mjs` (sin navegador) solo lee los PNG versionados de `store-assets/`: existen los siete, firma válida, dimensiones exactas, RGB de 8 bits sin alfa en las seis que lo exigen y menos de 1 MB. No regenera nada: tras cambiar el panel o los titulares hay que ejecutar `make-store-images.mjs`.
- Los temporales y perfiles viven bajo `%LOCALAPPDATA%/hermes/cache/scratch`, nunca en un perfil real. No ejecutes estas pruebas contra cuentas, enlaces ni entornos reales.

## Límites no verificados

- El reconocimiento de voz real (calidad, idioma, red) y el aviso real de permiso del micrófono de Chrome no se prueban: las pruebas simulan `webkitSpeechRecognition`, `navigator.permissions` y `getUserMedia`. Tampoco se comprueba que Chrome entregue el evento `change` al panel al conceder el permiso en otra pestaña (hay respaldo al recuperar el foco) ni que el permiso concedido a `chrome-extension://<id>` sirva al panel lateral.
- CORS y despliegue reales de cada API, credenciales y roles reales, y los avisos de permisos de cada navegador no se prueban sin contactar servicios reales.
- La captura con permisos reales de una página de la persona usuaria solo se comprobó con una pestaña sintética.
- Un borrador respaldado vive en `chrome.storage.session`: se pierde al cerrar el navegador o al recargar/actualizar la extensión.
- Una nota guardada cuyo HTML termina en una imagen y no tiene el párrafo final vacío que emite el editor puede abrirse marcada como «Cambios sin guardar» sin que la persona haya escrito nada; no afecta a lo guardado.
