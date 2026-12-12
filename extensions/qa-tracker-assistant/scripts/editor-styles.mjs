// Genera la hoja de estilos del editor de capturas compartido (src/modules/observations/widget/annotate/).
// El editor usa utilidades de Tailwind y la extensión no incluye Tailwind: aquí se compilan SOLO las
// utilidades que el editor usa, sin reset (preflight) y sin capas, para no alterar el resto del panel
// y para que no pierdan contra las reglas sin capa de panel.css. Sin red y determinista.
import {compile} from '@tailwindcss/node';
import {Scanner} from '@tailwindcss/oxide';
import {createRequire} from 'node:module';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const extensionDir = fileURLToPath(new URL('..', import.meta.url));
const repoRoot = join(extensionDir, '../..');
export const ANNOTATE_DIR = join(repoRoot, 'src/modules/observations/widget/annotate');

// Sin `layer(...)`: la salida queda fuera de capas. theme.css aporta las variables (--spacing, colores…)
// que usan las utilidades; solo se emiten las que se usan. No se importa preflight.css.
// Las utilidades quedan DENTRO de `.qa-capture-editor` (anfitrión del editor en CapturePreview): el panel ya usa
// clases con nombres de Tailwind en otros componentes compartidos (p. ej. el editor de texto) y no deben cambiar.
export const EDITOR_SCOPE = '.qa-capture-editor';
const INPUT = `@import "tailwindcss/theme.css";\n${EDITOR_SCOPE} {\n  @tailwind utilities;\n}\n`;

// Palabras sueltas del código (p. ej. el id de herramienta «blur») que Tailwind reconoce como utilidad sin serlo aquí.
const FALSE_POSITIVES = new Set(['blur', 'visible', 'start']);

export async function buildEditorStyles({sourceDir = ANNOTATE_DIR} = {}) {
  const require = createRequire(join(repoRoot, 'package.json'));
  const base = dirname(require.resolve('tailwindcss/package.json'));
  const compiler = await compile(INPUT, {base, onDependency: () => {}});
  const scanner = new Scanner({sources: [{base: sourceDir, pattern: '**/*', negated: false}]});
  const css = compiler.build(scanner.scan().filter(candidate => !FALSE_POSITIVES.has(candidate)));
  // Las variables del tema también se limitan al ámbito del editor.
  return dropPropertiesLayer(css).replace(/:root, :host/g, EDITOR_SCOPE).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\n{2,}/g, '\n').trim() + '\n';
}

// El respaldo `@layer properties` (solo para Safari/Firefox antiguos) pone variables `--tw-*` en `*`: el panel
// es Chrome 116+, que ya soporta `@property`, así que se quita para no tocar nada global.
function dropPropertiesLayer(css) {
  let out = css.replace('@layer properties;', '');
  for (;;) {
    const start = out.indexOf('@layer properties {');
    if (start < 0) return out;
    let depth = 0;
    let end = start;
    for (; end < out.length; end++) {
      if (out[end] === '{') depth++;
      else if (out[end] === '}' && --depth === 0) break;
    }
    out = out.slice(0, start) + out.slice(end + 1);
  }
}
