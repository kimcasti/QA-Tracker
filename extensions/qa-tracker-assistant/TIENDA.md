# QA Tracker Assistant · publicación en tiendas

Textos y datos para rellenar los formularios de **Chrome Web Store** y **Microsoft Edge Add-ons**. El paquete que se sube es el ZIP de la variante de tienda (ver «Variante de tienda» en `README.md`); el mismo ZIP sirve para las dos tiendas.

Firefox y Safari quedan fuera: Firefox no admite `sidePanel` ni `background.service_worker`, y Safari exige convertir la extensión con Xcode.

## 1. Antes de enviar

- [ ] Cuenta de desarrollador de Chrome Web Store (pago único de 5 USD) con una cuenta de Google de la empresa y verificación en dos pasos.
- [ ] Cuenta de Microsoft Partner Center, programa «Microsoft Edge» (gratuita).
- [ ] Correo de contacto del editor verificado y declaración de comerciante / no comerciante (la piden ambas tiendas para la UE).
- [x] Apartados de la extensión de la política de privacidad (punto 7) desplegados en `https://www.qa-tracker.online/privacidad` (2026-12-21).
- [x] Capturas e imágenes del punto 6 (generadas en `store-assets/`).
- [ ] Enlace UAT de demostración y, si se quiere que revisen la prueba exploratoria, una cuenta de demostración (punto 8). Las credenciales se escriben solo en el formulario de la tienda, nunca en este repositorio.
- [ ] `version` de `manifest.json` subida si ya se envió antes ese mismo número: las tiendas rechazan una versión repetida.

## 2. Ficha

| Campo | Valor |
|---|---|
| Nombre | QA Tracker Assistant (sale del manifiesto) |
| Resumen (máx. 132 caracteres) | Panel lateral para pruebas UAT y exploratorias de QA Tracker. (sale del manifiesto) |
| Categoría | Herramientas para desarrolladores (Chrome) · Herramientas de desarrollo (Edge) |
| Idioma | Español |
| Sitio web | `https://www.qa-tracker.online` |
| Política de privacidad | `https://www.qa-tracker.online/privacidad` |
| Precio | Gratis |
| Visibilidad | Pública, todas las regiones |

### Descripción larga

```text
QA Tracker Assistant abre un panel al costado del navegador para registrar pruebas en QA Tracker sin salir de la página que estás probando.

PRUEBAS UAT (sin cuenta)
• Pega el enlace de pruebas que te compartieron y verás la lista de pruebas asignadas.
• Lee los pasos y el resultado esperado, y marca cada prueba como Aprobada, Fallida, Bloqueada o No ejecutada.
• Añade comentarios escribiendo o dictando por voz, y adjunta una captura de pantalla como evidencia.
• Cierra la evaluación desde el propio panel cuando todas las pruebas tengan resultado.

PRUEBA EXPLORATORIA (para equipos de QA)
• Conecta el panel con tu sesión abierta de QA Tracker: no pide contraseña.
• Elige una ejecución exploratoria y toma notas con formato mientras exploras: observaciones, bugs, mejoras y preguntas.
• Pausa, reanuda y finaliza la exploración desde el panel.

CAPTURAS BAJO TU CONTROL
• Cada captura se revisa antes de añadirla: puedes marcarla con flechas, formas y texto, y tapar los datos sensibles con un bloque opaco.
• Nada se envía hasta que pulsas Guardar.

PRIVACIDAD
• La extensión solo se comunica con QA Tracker. No incluye publicidad, analítica ni rastreadores.
• No pide ni guarda contraseñas. La sesión y los borradores se guardan solo mientras el navegador está abierto.
• El dictado usa el reconocimiento de voz del propio navegador; la extensión no graba ni guarda audio.

Requiere Chrome o Edge 116 o posterior. Para la prueba exploratoria necesitas una cuenta de QA Tracker; para las pruebas UAT basta con el enlace que te compartan.
```

## 3. Propósito único

```text
Registrar en QA Tracker los resultados, las notas y las evidencias de pruebas UAT y exploratorias desde un panel lateral, sin salir de la página que se está probando.
```

## 4. Justificación de permisos

Una respuesta por cada casilla del formulario. Todo el código va empaquetado en la extensión; no se descarga ni se ejecuta código remoto (`script-src 'self'`).

| Permiso | Justificación |
|---|---|
| `sidePanel` | Toda la interfaz de la extensión es un panel lateral que se abre al pulsar su icono. |
| `activeTab` | Al pulsar «Capturar pantalla», toma una imagen de la pestaña visible para adjuntarla como evidencia. Solo ocurre tras un clic de la persona y la imagen se revisa antes de guardarla. |
| `scripting` | Al pulsar «Conectar con QA Tracker», ejecuta una única función incluida en la extensión dentro de la pestaña de QA Tracker para leer la sesión ya iniciada, de modo que no haga falta escribir la contraseña en el panel. Solo se ejecuta en los dominios de QA Tracker y nunca inyecta código remoto. |
| `storage` | Guarda en `chrome.storage.session` la conexión, la prueba abierta y los borradores sin guardar mientras el navegador está abierto. Se borra al cerrar el navegador. |
| Hosts `https://www.qa-tracker.online/*` y `https://qa-tracker-client.sandbox.digheontech.com/*` | Son las dos instalaciones de la aplicación web QA Tracker. La extensión necesita reconocer que la pestaña activa es QA Tracker y leer su sesión cuando la persona pulsa «Conectar». |
| Hosts opcionales `https://api-production-cd96.up.railway.app/*` y `https://qa-tracker-api.sandbox.digheontech.com/*` | Son las API de esas dos instalaciones. El permiso se solicita con un clic, solo para la instalación que la persona va a usar, y sirve para leer las pruebas y guardar resultados, notas y evidencias. |

**¿Usa código remoto?** No.

## 5. Uso de datos

Casillas que corresponde marcar en «Uso de datos» de Chrome Web Store:

| Categoría | ¿Se marca? | Motivo |
|---|---|---|
| Información de autenticación | Sí | Usa la sesión de QA Tracker ya iniciada en la pestaña para llamar a la API. |
| Contenido de sitios web | Sí | Las capturas de pantalla y las notas que la persona decide guardar se envían a QA Tracker. |
| Información de identificación personal | Revisar | Solo si el enlace UAT pide nombre o correo de quien evalúa. |
| Salud, finanzas, comunicaciones personales, ubicación, historial web, actividad del usuario | No | La extensión no los recoge. |

Las tres declaraciones finales se pueden certificar: no se venden datos a terceros, no se usan para fines ajenos al propósito único y no se usan para evaluar solvencia ni conceder préstamos.

## 6. Imágenes

Están en `store-assets/` y se regeneran con `node extensions/qa-tracker-assistant/scripts/make-store-images.mjs` (desde `client`). Las capturas muestran el panel real con datos ficticios de «Cafeterra · Tienda en línea».

| Imagen | Archivo | Tamaño | Tienda |
|---|---|---|---|
| Icono | `icons/icon-128.png` | 128×128 | Chrome |
| Captura 1: Inicio | `store-assets/captura-1-inicio.png` | 1280×800 | Ambas |
| Captura 2: lista de pruebas UAT | `store-assets/captura-2-uat-lista.png` | 1280×800 | Ambas |
| Captura 3: una prueba UAT con resultado | `store-assets/captura-3-uat-prueba.png` | 1280×800 | Ambas |
| Captura 4: «Marcar o tapar» | `store-assets/captura-4-marcar-tapar.png` | 1280×800 | Ambas |
| Captura 5: notas de prueba exploratoria | `store-assets/captura-5-exploratoria.png` | 1280×800 | Ambas |
| Imagen promocional pequeña | `store-assets/promo-440x280.png` | 440×280 | Chrome |
| Logo de la tienda | `store-assets/logo-300.png` | 300×300 | Edge |

Las capturas y la promocional son PNG RGB sin canal alfa, como pide Chrome Web Store.

El logo de 300×300 sale del emblema de `src/assets/logo.png`, que solo mide unos 150 px: para no ampliarlo se dejó con margen blanco (ocupa el 59 % del lienzo). Con un emblema vectorial o más grande quedaría mejor.

Los tamaños y cuáles son obligatorios pueden cambiar: el formulario de cada tienda lo indica al subir.

## 7. Política de privacidad

La política pública (`client/src/modules/legal/content.tsx`, documento `/privacidad`) ya incluye dos apartados sobre la extensión: «Extensión QA Tracker Assistant» y «Capturas, dictado y permisos de la extensión». Cubren qué datos trata, a dónde se envían, qué queda en el navegador, las capturas, el dictado por voz y los permisos.

Ese cambio está desplegado desde el 2026-12-21: la ficha enlaza a `https://www.qa-tracker.online/privacidad` y quien revisa puede abrirla.

## 8. Instrucciones para quien revisa

Campo «Instrucciones de prueba» de la tienda. Sustituye los valores entre corchetes en el formulario.

```text
1. Pulsa el icono de la extensión: se abre el panel lateral con «¿Qué vas a probar?».
2. Pruebas UAT (sin cuenta): en la tarjeta «Pruebas UAT» pega este enlace y pulsa «Abrir pruebas»: [ENLACE UAT DE DEMOSTRACIÓN]. El navegador pedirá permiso para consultar la API de QA Tracker; acéptalo.
3. Abre una prueba, elige un resultado, escribe un comentario y pulsa «Guardar resultado».
4. Prueba exploratoria (opcional): inicia sesión en https://www.qa-tracker.online con [USUARIO Y CONTRASEÑA DE DEMOSTRACIÓN], deja esa pestaña activa, marca la casilla de datos reales y pulsa «Conectar con QA Tracker».
```

## 9. Después de publicar

- La extensión de tienda tiene un ID distinto del de la instalación manual: quien tenga la manual debe quitarla, y el navegador volverá a pedir el permiso del micrófono.
- Cada actualización exige subir `version`, regenerar el ZIP y pasar otra revisión.
- Verificar el dominio `qa-tracker.online` en Google Search Console con la cuenta del editor añade la marca de editor verificado en Chrome Web Store.
