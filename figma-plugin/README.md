# QA Tracker · Bocetos (plugin local de Figma)

Crea en Figma los bocetos de pantallas de QA Tracker como **marcos con Auto Layout** (editables y que se
reajustan solos), en lugar de las cajas de trazo fijo que da el SVG. Es un plugin local: no usa red ni guarda nada.

## Instalar (una sola vez)

1. Abre la **app de escritorio** de Figma (los plugins locales no se pueden importar desde el navegador).
2. Abre cualquier archivo de diseño.
3. Menú **Plugins → Development → Import new plugin from manifest…**.
4. Elige `figma-plugin/manifest.json` de esta carpeta.

Aparece como **QA Tracker · Bocetos** en *Plugins → Development*.

## Actualizar el plugin

Si QA Tracker o el plugin avisan de que hay una versión nueva (por ejemplo, el estilo «Librería» necesita la versión 2):

1. Descarga el ZIP de nuevo desde «Bocetos de pantallas» (o copia la carpeta `figma-plugin/` actualizada).
2. Sustituye los archivos de la carpeta donde lo tenías: Figma usa esa misma carpeta y no hace falta importar nada más.
3. Si lo extrajiste en otra carpeta, importa de nuevo su `manifest.json` (*Plugins → Development → Import new plugin from manifest…*).

## Usar

1. En QA Tracker, en «Bocetos de pantallas», pulsa **Copiar con Auto Layout**.
2. En Figma abre **Plugins → Development → QA Tracker · Bocetos**.
3. Pega con **Ctrl+V** (Cmd+V en Mac) en el área de texto. Se crean las pantallas al pegar; si prefieres, pulsa **Crear pantallas**.

Para probarlo sin QA Tracker, pega el contenido de `ejemplo-bocetos.json` (tres pantallas ficticias).

## Qué se crea

- Una fila de pantallas de 1280 px de ancho, separadas 120 px, **a la derecha** de lo que ya haya en la página (no encima).
  Al terminar quedan seleccionadas y centradas en la vista.
- Cada pantalla es un marco con título, subtítulo y una «Ventana» (barra del navegador, barra lateral si la hay y contenido).
- Todo es Auto Layout: campos, botones, tabla, lista, tarjetas, pestañas, búsqueda, avisos y notas. Los textos se
  ajustan solos y los botones crecen con su etiqueta. Las capas tienen nombres legibles («Campo: Correo», «Botón: Guardar», «Tabla»).
- Fuente: a mano alzada, **Patrick Hand** si está disponible; si no, **Inter**, y el plugin te lo avisa. Con el estilo «Librería» usa **Inter** (Regular y Semi Bold para la negrita; si falta Semi Bold prueba Bold, y si no hay ninguna lo avisa).
- Los iconos son vectores pequeños; las líneas onduladas que simulan texto y datos tienen ancho fijo.

## Solución de problemas

- **«Eso es un SVG…»**: copiaste con «Copiar para Figma». Usa **Copiar con Auto Layout**. El SVG se pega directamente en el lienzo, no en el plugin.
- **«versión más nueva»**: QA Tracker genera un formato más reciente que el del plugin. Actualiza el plugin (ver «Actualizar el plugin»).
- **«no es un JSON válido»**: la copia se cortó. Vuelve a copiar y pega de nuevo.
- **«No se pudo copiar al portapapeles» en QA Tracker**: permite el acceso al portapapeles en el navegador y repite.
- **Un error al crear**: el plugin elimina lo que hubiera creado a medias y sigue abierto; vuelve a intentarlo.
- **No ves el plugin**: asegúrate de usar la app de escritorio y de haber importado `manifest.json` (no la carpeta).
