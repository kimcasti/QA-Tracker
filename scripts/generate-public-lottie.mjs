// Genera las tres animaciones Lottie de la parte pública (bug, QA, developers).
// Sin dependencias: `npm run generate:lottie` escribe los JSON en src/modules/public/assets/lottie/.
// Regla de pintado: en Lottie el PRIMER elemento de `shapes` (y de `layers`) se pinta ENCIMA.
// Colores: solo la paleta de marca (src/theme/palette.ts). Lienzo 400x300, 30 fps, bucle de 180 fotogramas.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const FR = 30;
const W = 400;
const H = 300;
const LOOP = 180;

export const PALETTE = {
  navy: '#123F68',
  navyDeep: '#0B2945',
  cyan: '#17B6D3',
  green: '#149B8B',
  amber: '#F3A322',
  red: '#E25A5F',
  slate: '#5D748B',
  border: '#D9E5EF',
  mist: '#E8F8FC',
  surface: '#F4F8FB',
  text: '#102A43',
  white: '#FFFFFF',
};

const rgb = hex => [1, 3, 5].map(i => Math.round((parseInt(hex.slice(i, i + 2), 16) / 255) * 10000) / 10000);
const color = name => ({ a: 0, k: [...rgb(PALETTE[name]), 1] });

// --- Propiedades y fotogramas clave -------------------------------------------------------------
// Propiedad ya construida: con `a` (valor o claves) o con dimensiones separadas (`s: true`, `x`, `y`).
const isProp = v => typeof v === 'object' && v !== null && !Array.isArray(v) && ('a' in v || v.s === true);
const prop = v => (isProp(v) ? v : { a: 0, k: v });

const EASES = {
  ease: { o: { x: 0.42, y: 0 }, i: { x: 0.58, y: 1 } },
  out: { o: { x: 0.2, y: 0.8 }, i: { x: 0.25, y: 1 } },
};

// keys: [fotograma, valor, modo, extra]. El modo describe el tramo hasta la siguiente clave:
// 'ease' (suavizado), 'out' (arranque rápido, final suave) o 'hold' (se mantiene y salta).
function anim(keys) {
  return {
    a: 1,
    k: keys.map(([t, v, mode = 'ease', extra = {}], idx) => {
      const s = Array.isArray(v) ? v : [v];
      if (idx === keys.length - 1) return { t, s, ...extra };
      if (mode === 'hold') return { t, s, h: 1, ...extra };
      return { t, s, i: EASES[mode].i, o: EASES[mode].o, ...extra };
    }),
  };
}

const P = (x, y) => [x, y, 0];
const S = n => [n, n, 100];

// --- Formas -------------------------------------------------------------------------------------
const ellipse = (w, h, p = [0, 0]) => ({ ty: 'el', d: 1, nm: 'Elipse', s: prop([w, h]), p: prop(p) });
const roundRect = (w, h, r, p = [0, 0]) => ({ ty: 'rc', d: 1, nm: 'Rectángulo', s: prop([w, h]), p: prop(p), r: prop(r) });
const path = (pts, closed = false) => ({
  ty: 'sh',
  d: 1,
  nm: 'Ruta',
  ks: prop({ i: pts.map(() => [0, 0]), o: pts.map(() => [0, 0]), v: pts, c: closed }),
});
const bar = (x1, x2, y) => path([[x1 + 5, y], [x2 - 5, y]]);
const fill = (c, o = 100) => ({ ty: 'fl', nm: 'Relleno', c: color(c), o: prop(o), r: 1, bm: 0 });
const stroke = (c, w, o = 100) => ({ ty: 'st', nm: 'Contorno', c: color(c), o: prop(o), w: prop(w), lc: 2, lj: 2, ml: 4, bm: 0 });
const trim = end => ({ ty: 'tm', nm: 'Recorte de trazo', s: prop(0), e: prop(end), o: prop(0), m: 1 });

function group(nm, items, tr = {}) {
  return {
    ty: 'gr',
    nm,
    it: [
      ...items,
      {
        ty: 'tr',
        nm: 'Transformación',
        p: prop(tr.p ?? [0, 0]),
        a: prop(tr.a ?? [0, 0]),
        s: prop(tr.s ?? [100, 100]),
        r: prop(tr.r ?? 0),
        o: prop(tr.o ?? 100),
        sk: prop(0),
        sa: prop(0),
      },
    ],
    np: items.length,
    bm: 0,
  };
}

function layer(nm, shapes, ks = {}) {
  return {
    ddd: 0,
    ind: 0,
    ty: 4,
    nm,
    sr: 1,
    ks: {
      o: prop(ks.o ?? 100),
      r: prop(ks.r ?? 0),
      p: prop(ks.p ?? P(0, 0)),
      a: prop(ks.a ?? P(0, 0)),
      s: prop(ks.s ?? S(100)),
    },
    ao: 0,
    shapes,
    ip: 0,
    op: LOOP,
    st: 0,
    bm: 0,
  };
}

// layersBottomToTop: se escribe de abajo arriba y se invierte (la primera capa de Lottie queda encima).
function composition(nm, layersBottomToTop) {
  const layers = [...layersBottomToTop].reverse().map((l, idx) => ({ ...l, ind: idx + 1 }));
  return { v: '5.7.0', fr: FR, ip: 0, op: LOOP, w: W, h: H, nm, ddd: 0, assets: [], layers, markers: [] };
}

// Opacidad de capa que se desvanece al final del bucle (fotogramas 155-178).
const fadeOutAtEnd = from => [[0, 100, 'hold'], [from, 100, 'ease'], [178, 0, 'hold'], [180, 0]];

// --- 1. Bug: lupa que encuentra un bug entre documentos sueltos --------------------------------
function bugHunt() {
  // Orden de pintado: en `shapes` (y dentro de cada grupo) el PRIMER elemento se pinta ENCIMA.
  // Por eso las líneas van antes que la tarjeta; si no, el relleno blanco las taparía.
  const card = (nm, x, y, rot, lines) =>
    layer(
      nm,
      [
        ...lines.map(([x1, x2, y1, c], n) => group(`Línea ${n + 1}`, [bar(x1, x2, y1), stroke(c, 8)])),
        group('Tarjeta', [roundRect(130, 165, 14), stroke('border', 4), fill('white')]),
      ],
      { p: P(x, y), r: rot },
    );

  const cards = [
    card('Documento izquierdo', 112, 156, -8, [[-42, 30, -34, 'border'], [-42, 44, -8, 'border'], [-42, 6, 18, 'mist']]),
    card('Documento derecho', 288, 150, 7, [[-42, 34, -34, 'border'], [-42, 40, -8, 'border'], [-42, 10, 18, 'mist']]),
    card('Documento central', 200, 148, 2, [[-42, 26, -34, 'border'], [-42, 44, -8, 'border'], [-42, 4, 18, 'mist']]),
  ];

  // Posición con dimensiones separadas (sin tangentes espaciales): el arco sale de dar a `y` sus
  // propios fotogramas clave (sube y baja) mientras `x` avanza con su suavizado.
  const lens = layer(
    'Lupa',
    [
      group('Aro', [ellipse(100, 100), stroke('navy', 9)]),
      group('Mango', [path([[37, 37], [69, 69]]), stroke('navy', 11)]),
      group('Cristal', [ellipse(100, 100), fill('mist', 55)]),
    ],
    {
      p: {
        s: true,
        x: anim([[0, 90, 'ease'], [50, 200, 'ease'], [140, 200, 'ease'], [165, 285, 'hold'], [166, 90, 'ease'], [180, 90]]),
        y: anim([[0, 148, 'ease'], [25, 120, 'ease'], [50, 140, 'ease'], [165, 140, 'hold'], [166, 148, 'ease'], [180, 148]]),
      },
      o: anim([[0, 100, 'ease'], [155, 100, 'ease'], [166, 0, 'ease'], [168, 0, 'ease'], [180, 100]]),
    },
  );

  const bug = layer(
    'Bug',
    [
      group('Antenas', [path([[-4, -24], [-12, -34]]), path([[4, -24], [12, -34]]), stroke('red', 5)]),
      group('Patas', [
        path([[-14, -3], [-28, -9]]),
        path([[-16, 6], [-31, 6]]),
        path([[-14, 15], [-28, 21]]),
        path([[14, -3], [28, -9]]),
        path([[16, 6], [31, 6]]),
        path([[14, 15], [28, 21]]),
        stroke('red', 5),
      ]),
      group('Cabeza', [ellipse(19, 19, [0, -18]), fill('red')]),
      group('Cuerpo', [ellipse(32, 40, [0, 5]), fill('red')]),
    ],
    {
      p: P(200, 144),
      s: anim([[0, S(0), 'hold'], [50, S(0), 'ease'], [58, S(118), 'ease'], [65, S(100), 'hold'], [165, S(100), 'hold'], [166, S(0), 'ease'], [180, S(0)]]),
      o: anim([[0, 100, 'hold'], [140, 100, 'ease'], [165, 0, 'ease'], [180, 0]]),
    },
  );

  const pulse = layer('Latido', [group('Anillo', [ellipse(118, 118), stroke('cyan', 4)])], {
    p: P(200, 140),
    s: anim([[0, S(100), 'hold'], [65, S(100), 'ease'], [90, S(135), 'hold'], [180, S(135)]]),
    o: anim([[0, 0, 'hold'], [65, 60, 'ease'], [90, 0, 'hold'], [180, 0]]),
  });

  return composition('bug-hunt', [...cards, pulse, lens, bug]);
}

// --- 2. QA: lista de comprobación que se resuelve fila a fila ---------------------------------
function testChecklist() {
  const rows = [
    { y: 78, len: 150, start: 15, ok: true },
    { y: 122, len: 120, start: 40, ok: true },
    { y: 166, len: 170, start: 65, ok: false },
    { y: 210, len: 100, start: 90, ok: true },
  ];
  const cx = 88;

  const base = layer('Lista', [
    ...rows.flatMap((row, n) => [
      group(`Círculo ${n + 1}`, [ellipse(26, 26, [cx, row.y]), stroke('white', 4, 40)]),
      group(`Texto ${n + 1}`, [bar(122, 122 + row.len, row.y), stroke('white', 10, 30)]),
    ]),
    group('Tarjeta', [roundRect(300, 196, 16, [200, 134]), stroke('white', 4, 25), fill('white', 6)]),
  ]);

  const track = layer('Pista de progreso', [group('Pista', [bar(50, 350, 258), stroke('white', 10, 15)])]);

  const rowLayer = (row, n) => {
    const s = row.start;
    const c = row.ok ? 'green' : 'red';
    const markOpacity = at => anim([[0, 0, 'hold'], [at, 100]]);
    const markTrim = at => trim(anim([[0, 0, 'hold'], [at, 0, 'ease'], [at + 10, 100]]));
    const marks = row.ok
      ? [
          group('Marca ✓', [path([[cx - 6, row.y], [cx - 2, row.y + 5], [cx + 7, row.y - 5]]), markTrim(s + 5), stroke('white', 4)], { o: markOpacity(s + 5) }),
        ]
      : [
          group('Marca ✗ (1)', [path([[cx - 5, row.y - 5], [cx + 5, row.y + 5]]), markTrim(s + 5), stroke('white', 4)], { o: markOpacity(s + 5) }),
          group('Marca ✗ (2)', [path([[cx + 5, row.y - 5], [cx - 5, row.y + 5]]), markTrim(s + 8), stroke('white', 4)], { o: markOpacity(s + 8) }),
        ];
    return layer(
      `Estado fila ${n + 1}`,
      [
        ...marks,
        group('Relleno', [ellipse(26, 26, [cx, row.y]), fill(c)], {
          p: [cx, row.y],
          a: [cx, row.y],
          s: anim([[0, [0, 0], 'hold'], [s, [0, 0], 'out'], [s + 10, [100, 100]]]),
        }),
      ],
      { o: anim(fadeOutAtEnd(155)) },
    );
  };

  const progress = layer(
    'Progreso',
    [
      group('Relleno de progreso', [
        bar(50, 350, 258),
        trim(
          anim([
            [0, 0, 'hold'],
            [15, 0, 'ease'],
            [30, 25, 'hold'],
            [40, 25, 'ease'],
            [55, 50, 'hold'],
            [65, 50, 'ease'],
            [80, 75, 'hold'],
            [90, 75, 'ease'],
            [105, 100],
          ]),
        ),
        stroke('cyan', 10),
      ]),
    ],
    { o: anim([[0, 0, 'hold'], [15, 100, 'hold'], [155, 100, 'ease'], [178, 0, 'hold'], [180, 0]]) },
  );

  return composition('test-checklist', [base, track, ...rows.map(rowLayer), progress]);
}

// --- 3. Developers: el editor corrige la línea con error ---------------------------------------
function codeFix() {
  const lineY = [96, 130, 164, 198, 232];
  const errX1 = 98;
  const errX2 = 288;
  const errY = lineY[2];

  const windowLayer = layer('Ventana', [
    group('Puntos', [ellipse(9, 9, [62, 52]), ellipse(9, 9, [78, 52]), ellipse(9, 9, [94, 52]), fill('white', 40)]),
    group('Ventana', [roundRect(320, 232, 14, [200, 150]), stroke('white', 4, 25), fill('white', 6)]),
  ]);

  const staticLines = layer('Líneas de código', [
    group('Línea 1', [bar(74, 194, lineY[0]), stroke('cyan', 10, 70)]),
    group('Línea 2', [bar(98, 268, lineY[1]), stroke('white', 10, 30)]),
    group('Línea 4', [bar(98, 208, lineY[3]), stroke('white', 10, 30)]),
    group('Línea 5', [bar(74, 144, lineY[4]), stroke('white', 10, 30)]),
  ]);

  const wrongLine = layer(
    'Línea con error',
    [group('Línea 3', [bar(errX1, errX2, errY), trim(anim([[0, 100, 'hold'], [55, 100, 'ease'], [70, 0, 'hold'], [155, 100]])), stroke('red', 10)])],
    { o: anim([[0, 100, 'hold'], [70, 0, 'hold'], [155, 0, 'ease'], [180, 100]]) },
  );

  const fixedLine = layer(
    'Línea corregida',
    [group('Línea 3', [bar(errX1, errX2, errY), trim(anim([[0, 0, 'hold'], [70, 0, 'ease'], [95, 100]])), stroke('green', 10)])],
    { o: anim([[0, 0, 'hold'], [70, 100, 'hold'], [155, 100, 'ease'], [180, 0]]) },
  );

  const errorDot = layer('Punto de error', [group('Punto', [ellipse(10, 10, [58, errY]), fill('red')])], {
    o: anim([[0, 0], [10, 100], [17, 25], [24, 100], [31, 25], [40, 100], [70, 100], [95, 0, 'hold'], [180, 0]]),
  });

  const cursor = layer('Cursor', [group('Barra', [path([[0, -9], [0, 9]]), stroke('white', 4)])], {
    p: anim([
      [0, P(296, 130), 'hold'],
      [40, P(296, 130), 'ease'],
      [55, P(296, errY), 'ease'],
      [70, P(116, errY), 'ease'],
      [95, P(296, errY), 'hold'],
      [180, P(296, errY)],
    ]),
    o: anim([[0, 0, 'hold'], [38, 0, 'ease'], [44, 100, 'ease'], [95, 100, 'ease'], [105, 0]]),
  });

  const badge = layer(
    'Insignia',
    [
      group('Marca ✓', [path([[-6, 0], [-2, 5], [6, -5]]), stroke('white', 4)]),
      group('Círculo', [ellipse(30, 30), fill('green')]),
    ],
    {
      p: P(346, 42),
      s: anim([[0, S(0), 'hold'], [95, S(0), 'out'], [103, S(125), 'ease'], [110, S(100), 'hold'], [180, S(100)]]),
      o: anim([[0, 100, 'hold'], [155, 100, 'ease'], [172, 0, 'hold'], [180, 0]]),
    },
  );

  return composition('code-fix', [windowLayer, staticLines, wrongLine, fixedLine, errorDot, cursor, badge]);
}

export function buildAnimations() {
  return {
    'bug-hunt.json': bugHunt(),
    'test-checklist.json': testChecklist(),
    'code-fix.json': codeFix(),
  };
}

// Formato compacto (una línea) y números redondeados para que la salida sea estable.
export const serialize = animation =>
  JSON.stringify(animation, (_key, value) => (typeof value === 'number' ? Math.round(value * 1000) / 1000 : value)) + '\n';

const here = dirname(fileURLToPath(import.meta.url));
export const OUTPUT_DIR = resolve(here, '..', 'src', 'modules', 'public', 'assets', 'lottie');

function main() {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  for (const [file, animation] of Object.entries(buildAnimations())) {
    const text = serialize(animation);
    writeFileSync(join(OUTPUT_DIR, file), text, { encoding: 'utf8' });
    console.log(`${file}: ${Buffer.byteLength(text)} bytes`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
