# Widget "Enviar comentario"

Dentro de QA Tracker el módulo y los datos siguen llamándose «Observaciones»; «Enviar comentario» es solo el nombre visible del widget para quien lo usa.

Botón flotante (arrastrable) y panel lateral que permiten a cualquier persona (sin conocimientos técnicos) dejar un comentario sobre la pantalla que está viendo, sin salir de ella. Sirve para medir qué tan intuitiva es una aplicación. Funciona en cualquier aplicación web, no solo en QA Tracker, y no necesita que sea React.

## 1. Qué es y cómo funciona

Distribución tipo "etiqueta de analítica": un script de carga más un formulario en un iframe servido por QA Tracker.

```
Aplicación anfitriona (cualquier dominio)              QA Tracker
┌────────────────────────────────────────┐
│ observaciones.js (sin dependencias)    │
│  - botón + drawer lateral (Shadow DOM) │
│  - recoge contexto y captura pantalla  │   iframe    ┌──────────────────┐
│  - guarda el borrador (sessionStorage) │ ──────────▶ │ /widget.html     │
│                                        │ ◀────────── │ formulario React │
│            postMessage (tipado)        │             └──────────────────┘
│                                        │
│  fetch POST  /api/observation-widget/submit  ──────▶  API de QA Tracker
│  (Authorization: Bearer qao_…)         │   (CORS: lista blanca de dominios)
└────────────────────────────────────────┘
```

- El `fetch` lo hace la página anfitriona, por eso la cabecera `Origin` es el dominio real de la aplicación y el CORS de la API aplica.
- El iframe aísla por completo el CSS y la versión de React de la aplicación anfitriona.
- Seguridad del `postMessage`: el anfitrión solo acepta mensajes del origen de `widgetUrl` y de su propio iframe, y siempre envía con ese origen como destino. El iframe fija el origen del anfitrión con el primer mensaje `init` y a partir de ahí solo habla con él.
- Atajo de teclado: `Alt+Shift+O` abre el panel o, si ya está abierto, le da el foco. El panel solo se cierra con el botón «Cerrar» del formulario (o por la API del anfitrión); ni `Esc` ni un clic fuera lo cierran. El iframe se conserva al cerrar, así un cierre accidental no pierde lo escrito.
- **Panel:** es un drawer lateral que siempre abre en el lado derecho, a alto completo, sin fondo oscuro (la aplicación sigue siendo usable). Su ancho es redimensionable arrastrando el asa del borde izquierdo (ratón o táctil): mínimo 360 px, máximo 760 px y dejando siempre al menos 320 px libres para la aplicación. Con el asa enfocada: `←` ensancha 16 px, `→` estrecha 16 px, `Inicio` pone el máximo, `Fin` el mínimo y doble clic restablece los 420 px por defecto. En pantallas de hasta 479 px ocupa toda la pantalla y el botón se oculta mientras está abierto.
- **Botón:** se puede arrastrar (el arrastre empieza al mover más de 5 px; un clic normal abre/cierra) y, con el botón enfocado, `Shift+Flecha` lo mueve 16 px. La posición se recuerda y se mantiene pegada al borde más cercano si cambia el tamaño de la ventana. Si el drawer abierto lo tapa, el botón se coloca a su izquierda mientras esté abierto (sin guardar esa posición) y vuelve a su sitio al cerrarlo.

## 2. Integrar el widget en una aplicación nueva

### a) Clave y dominio

1. En QA Tracker: **Observaciones → Conectar aplicación**. Copia la clave de escritura (`qao_` + 48 caracteres hexadecimales). El modal muestra la clave y la etiqueta de script lista para pegar.
2. Pide que habiliten el dominio de la aplicación en la API: variable `OBSERVATION_WIDGET_ORIGINS` (lista separada por comas, por ejemplo `https://app.hospital.com`).

### b) Variables de entorno (en QA Tracker, que monta el widget por el mismo camino)

Las variables `VITE_OBSERVACIONES_*` solo aplican al propio cliente de QA Tracker (para mostrar el botón dentro de QA Tracker); las demás aplicaciones se integran con la etiqueta de script.

| Variable | Descripción |
|---|---|
| `VITE_OBSERVACIONES_ENABLED` | `true` activa el widget; cualquier otro valor o ausencia lo desactiva. |
| `VITE_OBSERVACIONES_KEY` | Clave `qao_…` del proyecto que recibe las observaciones. |
| `VITE_OBSERVACIONES_API_URL` | Opcional. Por defecto `VITE_API_URL`. |
| `VITE_OBSERVACIONES_WIDGET_URL` | Opcional. Por defecto el propio origen. |
| `VITE_OBSERVACIONES_PERFIL` | Opcional: `general` o `enfermeria`. |

En QA Tracker se leen con `observacionesConfig` (`src/config/index.ts`) y se pasan al componente `ObservationWidget` (`src/modules/observations/embed/ObservationWidget.tsx`).

### c1) Etiqueta `<script>` (cualquier aplicación)

```html
<script
  src="https://TU-QA-TRACKER/observaciones.js"
  data-api-url="https://TU-API"
  data-key="qao_…"
  data-app="Nombre de la aplicación"
  data-app-version="1.4.0"
  data-environment="production"
  data-lang="es"
  data-profile="enfermeria"
  data-position="bottom-right"
  async
></script>
```

En la etiqueta que genera el modal «Conectar aplicación», `data-app` ya viene con el nombre del proyecto de QA Tracker (escapado y limitado a 100 caracteres); puedes cambiarlo si prefieres otro nombre visible.

`data-widget-url` es opcional: por defecto es el origen del `src` del script.

### c2) Aplicaciones con bundler: inyectar el script solo si está activado

```ts
if (import.meta.env.VITE_OBSERVACIONES_ENABLED === 'true') {
  const s = document.createElement('script');
  s.src = `${import.meta.env.VITE_OBSERVACIONES_WIDGET_URL}/observaciones.js`;
  s.async = true;
  s.dataset.apiUrl = import.meta.env.VITE_OBSERVACIONES_API_URL;
  s.dataset.key = import.meta.env.VITE_OBSERVACIONES_KEY;
  s.dataset.app = 'Mi aplicación';
  document.head.appendChild(s);
}
```

### c2b) Aplicaciones React: componente `ObservationWidget`

```tsx
import ObservationWidget from './modules/observations/embed/ObservationWidget';

<ObservationWidget
  projectKey={import.meta.env.VITE_OBSERVACIONES_KEY}
  apiUrl={import.meta.env.VITE_OBSERVACIONES_API_URL}
  widgetUrl={import.meta.env.VITE_OBSERVACIONES_WIDGET_URL}
  app={{ name: 'Mi aplicación', version: '1.4.0', environment: 'production' }}
  reporter={{ name: user.name, email: user.email, externalId: String(user.id) }}
  enabled={import.meta.env.VITE_OBSERVACIONES_ENABLED === 'true'}
/>
```

La clave se pasa como `projectKey` y no como `key`, porque `key` es una prop reservada de React: nunca llegaría al componente. El componente la convierte internamente en el `key` del cargador.

### c3) API programática

```js
const widget = window.QAObservaciones.init({
  apiUrl: 'https://TU-API',
  key: 'qao_…',
  widgetUrl: 'https://TU-QA-TRACKER',
  app: { name: 'Mi aplicación', version: '1.4.0', environment: 'production' },
  lang: 'es',
  profile: 'enfermeria',
});

// Si la aplicación conoce al usuario, se precargan nombre y correo.
widget.setReporter({ name: 'Ana Pérez', email: 'ana@hospital.com', externalId: 'u-123' });

// Filtros y estado de la vista actual (solo valores sencillos).
widget.setContextProvider(() => ({
  filters: { piso: currentFloor, estados: selectedStatuses },   // arrays de texto permitidos
  state: { vista: 'tabla' },
}));
```

Otras opciones: `shortcuts`, `position` y `offset` (posición por defecto del botón, que la persona puede mover; el panel siempre abre a la derecha), `redactPathIds`, `getModule(path)`. Métodos del handle: `open()`, `close()`, `destroy()`.

### d) Si la aplicación tiene CSP

- `script-src`: origen de QA Tracker (donde se sirve `observaciones.js`).
- `frame-src`: origen de QA Tracker (el iframe `/widget.html`).
- `connect-src`: origen de la API.

### e) Controlar en qué entornos aparece el botón

La misma etiqueta `<script>` (misma clave) puede ir en pruebas y en producción: QA Tracker decide dónde se ve el botón. Al cargar la página, el script consulta una sola vez `GET {apiUrl}/api/observation-widget/config` (con `Authorization: Bearer <clave>`, sin cookies y sin guardar nada entre cargas) y, hasta tener la respuesta (3 s como máximo), el botón no es visible ni enfocable.

- **200:** el botón aparece. Solo se ve en los dominios listados en `OBSERVATION_WIDGET_ORIGINS` de la API.
- **401 (clave inválida o revocada) o 403 (dominio no autorizado):** el widget no se muestra, no se reintenta y la consola avisa una vez con el prefijo `[qa-observaciones]`. El atajo Alt+Shift+O y `open()` no hacen nada.
- **Cualquier otro resultado** (red caída, tiempo agotado, 404, 429, 5xx, respuesta inesperada): el botón se muestra igualmente, sin grabación. Un fallo del servidor no esconde el canal de comentarios. Un servidor antiguo con un dominio no autorizado da un error de red (CORS) y cae aquí.
- El script se descarga y se ejecuta aunque no pinte nada.

## 3. Notas de privacidad

La lista de lo que se recoge está en un único sitio, `CAPTURED_FIELDS` (`src/modules/observations/embed/collectContext.ts`), y es la misma que ve la persona, con sus valores actuales, antes de enviar: se consulta desde el icono de información de la cabecera del formulario ("¿Qué información se envía junto con tu comentario?").

| Dato | Qué se recoge | Para qué |
|---|---|---|
| `app` | Nombre, versión y entorno de la aplicación | Saber de qué aplicación viene |
| `page` | Ruta (sin ids), título, módulo y parámetros de la URL (ya filtrados) | Saber en qué pantalla estaba |
| `filters` | Filtros que la aplicación decide compartir | Reproducir lo que veía |
| `state` | Otros valores sencillos que la aplicación decide compartir | Reproducir lo que veía |
| `trail` | Últimas 5 pantallas de la sesión y segundos en cada una | Entender cómo llegó hasta ahí |
| `secondsOnPage` | Segundos en la pantalla actual | Medir cuánto tardó |
| `device` | Ventana, pantalla, navegador, idioma, zona horaria | Reproducir problemas visuales |
| `capturedAt` | Fecha y hora | Ordenar las observaciones |

**Nunca se recoge:** contenido de la página o del DOM, valores de campos de formulario, pulsaciones de teclado, movimientos o clics, cookies, almacenamiento local de la aplicación, dirección IP, geolocalización ni contenido de respuestas de red.

- **Parámetros sensibles:** se eliminan los parámetros de la URL (y las claves de `filters`/`state`) cuyo nombre contenga `token`, `secret`, `password`, `auth`, `session`, `key`, `code`, `otp`, `jwt`, `signature`, `email`, `correo`, `phone`, `telefono`, `dni`, `ssn` y similares; también los valores con forma de JWT (`eyJ…`) o de más de 200 caracteres. Máximo 30 parámetros.
- **Ids en la ruta:** por defecto se sustituyen por `:id` los segmentos numéricos, UUID y cadenas opacas largas (`redactPathIds: false` lo desactiva).
- **Captura de pantalla:** solo por acción explícita de la persona. El navegador pide permiso cada vez y la persona ve una vista previa, con el aviso de revisar que no aparezcan datos personales o de pacientes, y puede quitarla.
- **Borrador:** se guarda en `sessionStorage` de la aplicación anfitriona (nombre, correo, resultado, categoría y nota; sin la captura) y se borra tras un envío correcto. Nombre y correo también en `localStorage` (`qa-observaciones:reporter`) para no pedirlos cada vez, salvo que la aplicación los aporte.
- **Preferencias de interfaz:** en `localStorage` del anfitrión se guarda `qa-observaciones:ui` con solo la posición del botón y el ancho del panel; ningún dato personal.
- **Transparencia:** la persona ve el detalle y los valores actuales antes de enviar.

## 4. Atajos por perfil

Chips de un toque que clasifican la observación y proponen un texto inicial.

- `general`: `lost` (Me perdí), `not_found` (No encuentro lo que busco), `confusing` (No entiendo esta pantalla), `error` (Algo no funciona), `visual` (Se ve mal o no se lee bien), `idea` (Tengo una sugerencia).
- `enfermeria`: `not_found` (No encuentro al paciente o el dato que necesito), `too_many_steps` (Son demasiados pasos), `lost` (Me perdí), `confusing` (No entiendo qué me pide esta pantalla), `slow` (Me toma mucho tiempo), `error` (Algo no funciona).

Para definir los propios, pasa `shortcuts` en la configuración (sustituye a los del perfil). Los ids deben cumplir `^[a-z0-9_-]{1,40}$`; los demás se descartan.

```js
shortcuts: [
  { id: 'lost', label: 'Me perdí', starter: 'Me perdí buscando…' },
  { id: 'receta', label: 'Problema con la receta', starter: 'Al crear la receta…' },
]
```

## 5. Captura de pantalla: elección y limitaciones

Se usa la Screen Capture API (`getDisplayMedia`): captura los píxeles reales (mapas, gráficos, canvas, iframes, colores exactos), no añade dependencias y el navegador pide permiso explícito cada vez. `html2canvas` redibuja el DOM y falla con colores `oklch` de Tailwind 4, con teselas de mapas de otros dominios y con WebGL.

Limitaciones:

- No está disponible en navegadores móviles: el formulario lo indica y la persona puede pegar una imagen en la nota.
- Exige un gesto del usuario en la página anfitriona. Como el clic ocurre dentro del iframe, algunos navegadores lo rechazan; en ese caso aparece un aviso con el botón "Capturar ahora" y se reintenta con ese clic.
- La imagen se reescala a un máximo de 1600 px de ancho y se exporta en JPEG; si no cabe en el límite del servidor se reduce la calidad o el tamaño.

### Editor de captura (anotaciones y ocultar datos)

Tras capturar, el botón **«Editar captura»** abre un editor que ocupa casi toda la ventana para marcar la imagen y ocultar datos sensibles (por ejemplo, datos de pacientes) antes de enviarla.

- **Herramientas:** seleccionar/mover (V), rectángulo (R), óvalo (O), línea (L), flecha (A), texto (T, máx. 200 caracteres) y desenfocar (B). Color (6 predefinidos) y grosor (fino/medio/grueso), deshacer/rehacer (Ctrl+Z, Ctrl+Y), eliminar la forma seleccionada (Supr) y borrar todo. `Esc` cancela el trazo en curso o deselecciona; no cierra el editor. «Cancelar» descarta los cambios (pide confirmación si los hay) y «Guardar» aplica la edición.
- **Zoom y desplazamiento:** por defecto la captura se ajusta al ancho del editor (hasta 2× su tamaño real) y se desplaza en vertical si es más alta. Los botones de lupa, las teclas `+` / `-` y Ctrl/⌘ + rueda cambian el zoom (50 %–500 %, relativo al ajuste al ancho); `0` o el porcentaje de la barra vuelven a ajustar al ancho. Con «Seleccionar», arrastrar el fondo desplaza la imagen. El zoom es solo visual: no afecta a las anotaciones ni a la imagen enviada.
- **Desenfoque en el navegador:** «Desenfocar» pixela la zona (bloques de al menos 16 px, proporcionales al ancho de la imagen) con Canvas 2D antes de enviar; no se usa `ctx.filter`. Actúa sobre lo que hay debajo en ese punto del orden de pintado y no es reversible en la imagen enviada.
- **Solo se envía la imagen editada:** las anotaciones son objetos vectoriales mientras se edita y, al guardar, se aplanan en un JPEG (mismo límite de tamaño que la captura). La imagen original sin editar solo se conserva en memoria del iframe para poder reabrir el editor; nunca se envía ni se guarda en el borrador. Los adornos de interfaz (borde de selección) no se exportan.
- **Mensaje `layout` del protocolo:** el iframe envía `{ type: 'layout', mode: 'expanded' | 'normal' }` al abrir y cerrar el editor. El script de carga pone/quita `data-expanded` en el panel, que pasa a ocupar la ventana (margen de 16 px; pantalla completa en móvil), oculta el asa de redimensionado y el botón flotante; `Esc` no cierra el panel en ningún modo: solo se cierra con «Cerrar». Es un cambio aditivo (`v: 1`): un script de carga antiguo lo ignora y el editor sigue siendo usable en el panel lateral.

### Grabación de pantalla (10 segundos)

Además de la foto, el formulario puede ofrecer **«Grabar 10 segundos»** (un botón de solo icono, junto al micrófono y la cámara, con un tooltip que explica la opción y avisa de los datos sensibles): un clip de la pestaña actual, sin sonido. Es opcional y está **desactivada por defecto**.

- **Activación por proyecto:** en QA Tracker, módulo Observaciones, «Conectar aplicación», interruptor «Permitir grabación de pantalla (10 segundos)». La etiqueta de script no cambia: la opción se lee del servidor. El script de carga la consulta una vez por carga de página, al iniciarse (la misma consulta que decide si el botón se muestra; ver 2.e): `GET {apiUrl}/api/observation-widget/config` con `Authorization: Bearer <clave>` → `{ "data": { "recordingEnabled": boolean } }` (tiempo límite de 3 s). Cualquier fallo (red, CORS, servidor antiguo con 404) equivale a `false`, en silencio. El botón solo aparece si, además, el navegador soporta `getDisplayMedia` y `MediaRecorder`.
- **Límites:** 10 s como máximo (se puede detener antes; menos de ~0,8 s se descarta), sin audio, 1280 px de ancho máximo, 15 fps, ~1 Mbps y un data URL de hasta 3 500 000 caracteres (`OBSERVATION_LIMITS.recording`). Si lo supera, el formulario sugiere repetirlo con la pantalla más quieta o usar una foto.
- **Formatos:** WebM (VP9 o VP8) y, en Safari, MP4. El data URL se envía con el contenedor, sin `;codecs=`: `data:video/webm;base64,…` o `data:video/mp4;base64,…`.
- **Excluyente con la foto:** una observación lleva grabación o captura, nunca ambas (el servidor responde 400 si llegan las dos o si el proyecto no tiene la grabación activada). Tomar una foto descarta la grabación y al revés.
- **No se puede editar ni desenfocar:** el formulario avisa de que se evite grabar pantallas con datos de pacientes o personales y pide reproducirla antes de enviarla. Mientras se graba, el botón y el panel se ocultan y aparece una píldora con punto rojo, cuenta atrás y botón «Detener» en la posición del botón flotante (esa píldora sale en el vídeo).
- **Protocolo (`v: 1`, cambios aditivos):** el iframe envía `{ type: 'record-request' }`; el anfitrión responde `{ type: 'record-result', dataUrl }` o `{ type: 'record-result', error }` con `error` = `denied` | `unsupported` | `failed` | `too_large`. El `init` lleva `recordingEnabled?: boolean` (ausente = `false`). `submit` admite `form.recording`. Un script de carga antiguo ignora `record-request` y no envía `recordingEnabled`, así que el botón no aparece.
- **Gestión:** el listado marca las observaciones «Con grabación» y el detalle las reproduce en un `<video>` (solo si el data URL cumple exactamente el formato anterior).

## 6. Solución de problemas

| Síntoma | Causa probable | Qué hacer |
|---|---|---|
| El botón no aparece | Clave con formato inválido, URL mal escrita o `VITE_OBSERVACIONES_ENABLED` distinto de `true` | Revisa la consola del navegador (`[qa-observaciones]`) |
| El botón no aparece (aviso `401` o `403` en la consola) | Dominio no autorizado o clave inválida o revocada | Añade el dominio a `OBSERVATION_WIDGET_ORIGINS` en la API o copia de nuevo la clave en Observaciones → Conectar aplicación |
| 401 al enviar | Clave inválida o revocada | Genera/copia de nuevo la clave en Observaciones → Conectar aplicación |
| 403 al enviar | Dominio no habilitado | Añade el origen a `OBSERVATION_WIDGET_ORIGINS` en la API |
| 429 al enviar | Demasiados envíos seguidos | Esperar un minuto |
| El panel queda en blanco o se bloquea | CSP de la aplicación anfitriona | Añade `script-src`, `frame-src` y `connect-src` (ver 2.d) |
| No se puede capturar la pantalla | Navegador móvil o permiso denegado | Pegar una imagen en la nota; el envío no se bloquea |
| El dictado por voz no funciona | Falta el permiso de micrófono | El iframe se crea con `allow="microphone"`; revisa la política de permisos de la página |

Para probar a mano en desarrollo: `npm run dev` y carga el widget desde una aplicación anfitriona con la etiqueta `<script>` del modal. En desarrollo `http://localhost:3000/observaciones.js` también se sirve (generado al vuelo), así que esa etiqueta funciona en local sin ejecutar `npm run build`.

## 7. Guía en PDF para equipos de desarrollo

- La fuente es `docs/guia-integracion-widget.html`.
- Se regenera con `npm run docs:guia-widget` (requiere los navegadores de Playwright instalados).
- El PDF resultante vive en `src/modules/observations/assets/` y se descarga desde Observaciones → Conectar aplicación.
- La página 2 («Datos de conexión de tu proyecto») se rellena en el navegador al descargar, con pdf-lib (carga diferida), usando las posiciones de `guia-integracion-widget.fields.json`. Ese JSON lo genera el mismo script a partir de las casillas `data-fill` del HTML. Si la personalización falla, se descarga el PDF sin personalizar.
- El ticket de Jira ya no forma parte del PDF: se descarga aparte como `.txt` desde el mismo modal («Descargar ticket (.txt)») y su plantilla vive en `src/modules/observations/utils/jiraTicket.ts`. No incluye la clave del proyecto.
- Hay que actualizar la guía y regenerar el PDF cuando cambie la configuración pública del widget (atributos `data-*`, opciones de `init`, endpoint o códigos de error).

## 8. Sesiones UAT en el widget

El panel del widget puede mostrar, además de «Enviar comentario», una **sesión UAT pública**: la persona invitada pega el enlace de su sesión y registra los resultados sin salir de la aplicación que está probando.

- **Interruptor por proyecto.** Se activa en Observaciones → Conectar aplicación → «Sesiones UAT en el widget» (`uatEnabled`, desactivado por defecto). La API lo expone en `GET /api/observation-widget/config` (`{ data: { recordingEnabled, uatEnabled } }`; una API antigua sin el campo equivale a `false`) y el cargador lo pasa al iframe en el mensaje `init` (`uatEnabled`). Con él desactivado el widget es exactamente el de siempre.
- **Entrada por enlace.** Al pie del formulario de comentario aparece un enlace de texto discreto («¿Tienes un enlace de sesión UAT?», o «Volver a mi sesión UAT» si ya hay una sesión abierta) que cambia al modo UAT; ahí, un enlace «Volver a comentarios» arriba del panel regresa al formulario sin cerrar la sesión. En el modo UAT se pega el mismo enlace `…/uat/<token>` que QA Tracker ya genera desde la ejecución UAT (o solo el token). El enlace se genera como siempre: no hay un modelo de sesiones nuevo.
- **Endpoints que usa** (públicos, sin autenticación; el token va en la ruta): `GET /api/public-uat/:token`, `POST /api/public-uat/:token/results/:resultDocumentId` (solo los campos permitidos por la sesión y que cambian) y `POST /api/public-uat/:token/complete`. Los hace el propio iframe con `fetch` (`credentials: 'omit'`, 30 s de tiempo máximo); CORS ya permite el origen de QA Tracker, que es el del iframe.
- **Dónde vive el token y por qué no pasa al anfitrión.** Solo dentro del iframe: en memoria y en `sessionStorage` del iframe (clave `qa-observaciones:uat-session`, solo el token) para sobrevivir a una recarga. Nunca se envía a la página anfitriona por `postMessage`, ni se escribe en consola o en informes de error, ni va en una query string: la aplicación que hospeda el widget es de terceros y no debe poder leer la sesión. Si el navegador bloquea `sessionStorage` en el iframe, se trabaja en memoria y habrá que volver a pegar el enlace tras recargar. «Salir» borra el token guardado; el cargador (`observaciones.js`) no contiene lógica de UAT.
- **Capturas.** La captura de pantalla pedida desde un modo la recibe solo ese modo. En un caso UAT se abre antes el mismo editor que en el comentario (p. ej. para difuminar datos sensibles): al guardar se inserta en el comentario del caso y al cancelar se descarta.
- **Sin cambios en las sesiones.** Caducidad, revocación, permisos (resultado, comentario, evidencia, solo lectura) y cierre los decide la API igual que en la página pública `/uat/<token>`; el widget solo muestra el motivo con textos propios.
