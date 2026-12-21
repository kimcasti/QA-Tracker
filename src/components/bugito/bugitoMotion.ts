import { qaPalette } from '../../theme/palette';
import type { BugitoPose } from './poses';

/**
 * Constructor puro de la animación Lottie de cada pose de Bugito (sin React ni DOM).
 * La composición deja un margen alrededor de la figura para que el movimiento no se recorte.
 */

export const BUGITO_MOTION_PADDING = 40;

const FRAME_RATE = 30;
const ASSET_ID = 'bugito';

type Vec = number[];
/** Punto de una pista: [fotograma, ...valor]. */
type Point = [number, ...number[]];

interface DetailSpec {
  kind: 'spark' | 'z';
  /** Centro del detalle en coordenadas de la composición. */
  x: number;
  y: number;
  /** Fotograma de inicio y duración del destello. */
  start: number;
  dur: number;
  /** Deriva del detalle durante su vida (solo las «z»). */
  drift?: [number, number];
}

interface MotionSpec {
  op: number;
  /** [t, dx, dy] respecto a la posición de reposo. */
  pos?: Point[];
  /** [t, sx, sy] en porcentaje. */
  scale?: Point[];
  /** [t, grados]. */
  rot?: Point[];
  /** Detalles vectoriales que reciben (ancho, alto) de la composición. */
  details?: (width: number, height: number) => DetailSpec[];
}

const SPECS: Record<BugitoPose, MotionSpec> = {
  explorando: {
    op: 120,
    rot: [
      [30, -2.5],
      [60, 0],
      [90, 2.5],
    ],
  },
  'casos-de-prueba': {
    op: 90,
    pos: [
      [11, 0, -3],
      [22, 0, 0],
      [34, 0, 0],
      [45, 0, -3],
      [56, 0, 0],
    ],
    rot: [
      [11, -1.2],
      [22, 0],
      [34, 0],
      [45, 1.2],
      [56, 0],
    ],
  },
  dormido: {
    op: 150,
    scale: [
      [75, 98.5, 103],
    ],
    details: width => [0, 35, 70].map(start => ({
      kind: 'z' as const,
      x: width - 48,
      y: 135,
      start,
      dur: 70,
      drift: [22, -40] as [number, number],
    })),
  },
  pensando: {
    op: 150,
    rot: [
      [25, -2],
      [45, -2],
      [75, 0],
      [105, 1.5],
    ],
  },
  sorpresa: {
    op: 120,
    pos: [
      [9, 0, -14],
      [18, 0, 0],
      [60, 0, 0],
      [63, 3, 0],
      [66, -3, 0],
      [69, 3, 0],
      [72, -3, 0],
      [75, 0, 0],
    ],
    scale: [
      [9, 98, 102],
      [18, 104, 95],
      [26, 100, 100],
    ],
  },
  gracias: {
    op: 90,
    scale: [
      [8, 104, 104],
      [16, 100, 100],
      [26, 103, 103],
      [36, 100, 100],
    ],
  },
  computadora: {
    op: 60,
    pos: [
      [8, 0, -2],
      [15, 0, 0],
      [23, 0, -2],
      [30, 0, 0],
    ],
    rot: [
      [8, -0.8],
      [15, 0],
      [23, 0.8],
      [30, 0],
    ],
  },
  bienvenida: {
    op: 120,
    rot: [
      [10, 3],
      [25, -2],
      [42, 3],
      [60, 0],
    ],
  },
  celebrando: {
    op: 60,
    pos: [
      [14, 0, -26],
      [28, 0, 0],
      [34, 0, 0],
    ],
    scale: [
      [6, 96, 104],
      [14, 98, 102],
      [28, 104, 95],
      [34, 100, 100],
    ],
    details: width => [
      { kind: 'spark', x: 26, y: 140, start: 0, dur: 24 },
      { kind: 'spark', x: width - 28, y: 96, start: 12, dur: 24 },
      { kind: 'spark', x: 72, y: 52, start: 26, dur: 24 },
    ],
  },
  reconocimiento: {
    op: 120,
    pos: [
      [30, 0, -8],
      [60, 0, 0],
      [90, 0, 0],
    ],
    rot: [
      [30, -1.5],
      [60, 0],
      [90, 1.5],
    ],
    details: width => [
      { kind: 'spark', x: width - 64, y: 70, start: 8, dur: 36 },
      { kind: 'spark', x: width - 118, y: 46, start: 52, dur: 36 },
    ],
  },
  despliegue: {
    op: 90,
    pos: [
      [15, 4, -6],
      [30, 0, 0],
      [52, -3, -3],
      [70, 0, 0],
    ],
    rot: [
      [15, -1.5],
      [30, 0],
      [52, 1],
      [70, 0],
    ],
  },
  cafe: {
    op: 150,
    scale: [
      [75, 99, 101.5],
    ],
    rot: [
      [40, -1],
      [75, 0],
      [110, 1],
    ],
  },
  mantenimiento: {
    op: 90,
    pos: [
      [12, 0, -8],
      [24, 0, 0],
      [48, 0, 0],
      [60, 0, -8],
      [72, 0, 0],
    ],
    rot: [
      [12, -2],
      [24, 0],
      [48, 0],
      [60, 2],
      [72, 0],
    ],
  },
  // Acecho: balanceo lento, respiración mínima desde la base y tramos quietos.
  ninja: {
    op: 150,
    pos: [
      [30, 3, 0],
      [55, 3, 0],
      [90, -3, 0],
      [115, -3, 0],
    ],
    scale: [
      [75, 100, 101.5],
    ],
  },
  // Saludo amable: balanceo suave de lado a lado.
  owner: {
    op: 120,
    rot: [
      [30, -2],
      [60, 0],
      [90, 2],
    ],
  },
  // Diseño: balanceo leve y destellos sobre el boceto.
  disenador: {
    op: 120,
    rot: [
      [30, -1.5],
      [60, 0],
      [90, 1.5],
    ],
    details: width => [
      { kind: 'spark', x: width - 52, y: 100, start: 6, dur: 30 },
      { kind: 'spark', x: width - 96, y: 66, start: 48, dur: 30 },
      { kind: 'spark', x: 60, y: 84, start: 82, dur: 30 },
    ],
  },
  // Agradecimiento sereno: leve inclinación hacia la mano tendida y respiración mínima.
  agradecido: {
    op: 120,
    rot: [
      [30, 2],
      [60, 0],
      [90, -1],
    ],
    scale: [
      [60, 100, 101.5],
    ],
  },
};

const EASE_IN_OUT = { o: { x: [0.42], y: [0] }, i: { x: [0.58], y: [1] } };

/**
 * Pista animada con bucle sin costura: empieza y termina en `rest`.
 * Los puntos fuera del intervalo abierto (0, op) se descartan.
 */
function track(op: number, rest: Vec, points: Point[]) {
  const frames: [number, Vec][] = [
    [0, rest],
    ...points.filter(([t]) => t > 0 && t < op).map(([t, ...value]): [number, Vec] => [t, value]),
    [op, rest],
  ];
  return {
    a: 1,
    k: frames.map(([t, s], index) =>
      index === frames.length - 1 ? { t, s: [...s] } : { t, s: [...s], ...EASE_IN_OUT },
    ),
  };
}

const still = (value: number | Vec) => ({ a: 0, k: value });

/** Color [r, g, b, a] de Lottie (0-1) a partir de un hex `#RRGGBB`. */
function lottieColor(hex: string): number[] {
  const channel = (start: number) => Number.parseInt(hex.slice(start, start + 2), 16) / 255;
  return [channel(1), channel(3), channel(5), 1];
}

const ACCENT = lottieColor(qaPalette.accent);

function pathShape(vertices: Vec[], closed: boolean) {
  const zeros = vertices.map(() => [0, 0]);
  return { ty: 'sh', nm: 'Trazo', ks: { a: 0, k: { i: zeros, o: zeros, v: vertices, c: closed } } };
}

const groupTransform = {
  ty: 'tr',
  p: still([0, 0]),
  a: still([0, 0]),
  s: still([100, 100]),
  r: still(0),
  o: still(100),
};

function sparkGroup() {
  const outer = 12;
  const inner = 3;
  const vertices: Vec[] = [];
  for (let step = 0; step < 8; step += 1) {
    const angle = (step * Math.PI) / 4 - Math.PI / 2;
    const radius = step % 2 === 0 ? outer : inner;
    vertices.push([Number((Math.cos(angle) * radius).toFixed(3)), Number((Math.sin(angle) * radius).toFixed(3))]);
  }
  return {
    ty: 'gr',
    nm: 'Destello',
    it: [
      pathShape(vertices, true),
      { ty: 'fl', nm: 'Relleno', c: still(ACCENT), o: still(100), r: 1 },
      groupTransform,
    ],
  };
}

function zGroup() {
  const half = 7;
  return {
    ty: 'gr',
    nm: 'Z',
    it: [
      pathShape(
        [
          [-half, -half],
          [half, -half],
          [-half, half],
          [half, half],
        ],
        false,
      ),
      { ty: 'st', nm: 'Contorno', c: still(ACCENT), o: still(100), w: still(2.5), lc: 2, lj: 2 },
      groupTransform,
    ],
  };
}

function detailLayer(detail: DetailSpec, index: number, op: number) {
  const { kind, x, y, start, dur, drift } = detail;
  const mid = start + Math.round(dur * 0.4);
  const end = start + dur;
  const hiddenScale = kind === 'z' ? [70, 70, 100] : [0, 0, 100];
  const shownScale = [100, 100, 100];
  const position = drift
    ? track(op, [x, y, 0], [
        [start, x, y, 0],
        [end, x + drift[0], y + drift[1], 0],
      ])
    : still([x, y, 0]);
  return {
    ddd: 0,
    ind: index + 1,
    ty: 4,
    nm: kind === 'z' ? `Z ${index + 1}` : `Destello ${index + 1}`,
    sr: 1,
    ks: {
      o: track(op, [0], [
        [start, 0],
        [mid, 100],
        [end, 0],
      ]),
      r: still(0),
      p: position,
      a: still([0, 0, 0]),
      s: track(op, hiddenScale, [
        [start, ...hiddenScale],
        [mid, ...shownScale],
        [end, ...hiddenScale],
      ]),
    },
    ao: 0,
    shapes: [kind === 'z' ? zGroup() : sparkGroup()],
    ip: 0,
    op,
    st: 0,
    bm: 0,
  };
}

export function buildBugitoAnimation(
  pose: BugitoPose,
  image: { src: string; width: number; height: number },
): object {
  const spec = SPECS[pose];
  const { op } = spec;
  const pad = BUGITO_MOTION_PADDING;
  const width = image.width + pad * 2;
  const height = image.height + pad * 2;
  const rest = [pad + image.width / 2, pad + image.height, 0];

  const details = (spec.details?.(width, height) ?? []).map((detail, index) => detailLayer(detail, index, op));

  const imageLayer = {
    ddd: 0,
    ind: details.length + 1,
    ty: 2,
    nm: 'Bugito',
    refId: ASSET_ID,
    sr: 1,
    ks: {
      o: still(100),
      r: spec.rot ? track(op, [0], spec.rot) : still(0),
      p: spec.pos
        ? track(
            op,
            rest,
            spec.pos.map(([t, dx, dy]): Point => [t, rest[0] + dx, rest[1] + (dy ?? 0), 0]),
          )
        : still(rest),
      a: still([image.width / 2, image.height, 0]),
      s: spec.scale ? track(op, [100, 100, 100], spec.scale.map(([t, sx, sy]): Point => [t, sx, sy ?? sx, 100])) : still([100, 100, 100]),
    },
    ao: 0,
    ip: 0,
    op,
    st: 0,
    bm: 0,
  };

  return {
    v: '5.7.0',
    fr: FRAME_RATE,
    ip: 0,
    op,
    w: width,
    h: height,
    nm: `Bugito ${pose}`,
    ddd: 0,
    assets: [{ id: ASSET_ID, w: image.width, h: image.height, u: '', p: image.src, e: 1 }],
    layers: [...details, imageLayer],
    markers: [],
  };
}
