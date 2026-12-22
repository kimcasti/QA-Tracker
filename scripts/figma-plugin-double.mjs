// Doble ESTRICTO de la API de plugins de Figma, compartido por las pruebas del plugin local
// («tests/figmaPlugin.test.ts» y «scripts/test-figma-auto-layout.test.mjs»). Lanza como la API real
// en los casos que más se rompen: FILL sin padre con auto layout, HUG en un marco sin auto layout,
// escribir texto sin fuente cargada, wrap en vertical y `resize` (que deja el marco en FIXED).
import vm from 'node:vm';

const SIZING = ['FIXED', 'HUG', 'FILL'];
const LAYOUT_MODES = ['NONE', 'HORIZONTAL', 'VERTICAL'];
const ALIGN_PRIMARY = ['MIN', 'CENTER', 'MAX', 'SPACE_BETWEEN'];
const ALIGN_COUNTER = ['MIN', 'CENTER', 'MAX', 'BASELINE'];
const AUTO_RESIZE = ['NONE', 'WIDTH_AND_HEIGHT', 'HEIGHT', 'TRUNCATE'];
const fail = message => { throw new Error(message); };
const num = (value, what, min = 0) => { if (typeof value !== 'number' || !Number.isFinite(value) || value < min) fail(`${what} debe ser un número finito >= ${min}`); return value; };
const color = rgb => rgb && typeof rgb.r === 'number' && typeof rgb.g === 'number' && typeof rgb.b === 'number';

class BaseNode {
  constructor(env, type) {
    this._env = env; this.type = type; this.name = type; this.parent = null; this.removed = false;
    this.x = 0; this.y = 0; this.width = 100; this.height = 100;
    this._h = 'FIXED'; this._v = 'FIXED';
    this.strokes = []; this.strokeWeight = 0; this.strokeAlign = 'CENTER';
    env.nodes.push(this);
  }
  get isAutoLayoutParent() { return this.parent && this.parent.type === 'FRAME' && this.parent.layoutMode !== 'NONE'; }
  _checkSizing(value, axis) {
    if (!SIZING.includes(value)) fail(`layoutSizing${axis} inválido: ${value}`);
    if (value === 'FILL' && !this.isAutoLayoutParent) fail('FILL solo se puede usar en hijos de un marco con auto layout (el nodo debe estar ya dentro de él)');
    if (value === 'HUG' && !(this.type === 'TEXT' || (this.type === 'FRAME' && this.layoutMode !== 'NONE'))) fail('HUG solo vale en marcos con auto layout y en textos');
  }
  get layoutSizingHorizontal() { return this._h; }
  set layoutSizingHorizontal(value) { this._checkSizing(value, 'Horizontal'); this._h = value; this._afterSizing('h', value); }
  get layoutSizingVertical() { return this._v; }
  set layoutSizingVertical(value) { this._checkSizing(value, 'Vertical'); this._v = value; this._afterSizing('v', value); }
  _afterSizing() {}
  _needsAutoLayout(what) {
    const own = this.type === 'FRAME' && this.layoutMode !== 'NONE';
    if (!own && !this.isAutoLayoutParent) fail(`${what} solo existe en marcos con auto layout o en sus hijos`);
  }
  set minWidth(v) { this._needsAutoLayout('minWidth'); this._minWidth = v === null ? null : num(v, 'minWidth'); }
  get minWidth() { return this._minWidth ?? null; }
  set maxWidth(v) { this._needsAutoLayout('maxWidth'); this._maxWidth = v === null ? null : num(v, 'maxWidth'); }
  get maxWidth() { return this._maxWidth ?? null; }
  set minHeight(v) { this._needsAutoLayout('minHeight'); this._minHeight = v === null ? null : num(v, 'minHeight'); }
  get minHeight() { return this._minHeight ?? null; }
  resize(w, h) {
    num(w, 'width', 0.01); num(h, 'height', 0.01);
    this.width = w; this.height = h;
    this._h = 'FIXED'; this._v = 'FIXED'; // como la API real: resize deja ambos ejes en FIXED
    if (this.type === 'TEXT') this._autoResize = 'NONE';
  }
  remove() {
    if (this.removed) fail('El nodo ya se eliminó');
    if (this.parent) this.parent.children = this.parent.children.filter(child => child !== this);
    this.parent = null;
    const mark = node => { node.removed = true; (node.children ?? []).forEach(mark); };
    mark(this);
  }
}

class FrameNode extends BaseNode {
  constructor(env, { svg = false } = {}) {
    super(env, 'FRAME');
    this.children = []; this.layoutMode = 'NONE'; this.clipsContent = true;
    this.fills = svg ? [] : [{ type: 'SOLID', color: { r: 1, g: 1, b: 1 } }];
    this.cornerRadius = 0; this._layoutWrap = 'NO_WRAP'; this._itemSpacing = 0; this._counterAxisSpacing = null;
    this.paddingTop = 0; this.paddingRight = 0; this.paddingBottom = 0; this.paddingLeft = 0;
    this._primary = 'MIN'; this._counter = 'MIN';
    this.strokeTopWeight = 0; this.strokeRightWeight = 0; this.strokeBottomWeight = 0; this.strokeLeftWeight = 0; this.dashPattern = [];
    this.svg = null;
  }
  set strokeWeight(v) { num(v, 'strokeWeight'); this._sw = v; this.strokeTopWeight = this.strokeRightWeight = this.strokeBottomWeight = this.strokeLeftWeight = v; }
  get strokeWeight() { return this._sw ?? 0; }
  set layoutMode(v) {
    if (!LAYOUT_MODES.includes(v)) fail(`layoutMode inválido: ${v}`);
    if (v === 'VERTICAL' && this._layoutWrap === 'WRAP') fail('layoutWrap solo existe con layoutMode HORIZONTAL');
    // Como la API real: activar auto layout deja el marco ajustado al contenido (HUG) en los dos ejes.
    if ((this._layoutMode ?? 'NONE') === 'NONE' && v !== 'NONE') { this._h = 'HUG'; this._v = 'HUG'; }
    this._layoutMode = v;
  }
  get layoutMode() { return this._layoutMode ?? 'NONE'; }
  set layoutWrap(v) {
    if (v !== 'WRAP' && v !== 'NO_WRAP') fail(`layoutWrap inválido: ${v}`);
    if (v === 'WRAP' && this.layoutMode !== 'HORIZONTAL') fail('layoutWrap solo existe con layoutMode HORIZONTAL');
    this._layoutWrap = v;
  }
  get layoutWrap() { return this._layoutWrap; }
  set itemSpacing(v) { if (this.layoutMode === 'NONE') fail('itemSpacing exige auto layout'); this._itemSpacing = num(v, 'itemSpacing'); }
  get itemSpacing() { return this._itemSpacing; }
  set counterAxisSpacing(v) {
    if (this.layoutMode !== 'HORIZONTAL' || this._layoutWrap !== 'WRAP') fail('counterAxisSpacing solo existe con layoutMode HORIZONTAL y layoutWrap WRAP');
    this._counterAxisSpacing = v === null ? null : num(v, 'counterAxisSpacing');
  }
  get counterAxisSpacing() { return this._counterAxisSpacing; }
  set primaryAxisAlignItems(v) { if (!ALIGN_PRIMARY.includes(v)) fail(`primaryAxisAlignItems inválido: ${v}`); this._primary = v; }
  get primaryAxisAlignItems() { return this._primary; }
  set counterAxisAlignItems(v) { if (!ALIGN_COUNTER.includes(v)) fail(`counterAxisAlignItems inválido: ${v}`); this._counter = v; }
  get counterAxisAlignItems() { return this._counter; }
  set fills(v) { if (!Array.isArray(v) || !v.every(p => p.type === 'SOLID' && color(p.color))) fail('fills inválido'); this._fills = v; }
  get fills() { return this._fills; }
  appendChild(child) {
    if (this.removed) fail('El padre ya se eliminó');
    if (!(child instanceof BaseNode)) fail('appendChild espera un nodo');
    if (child.parent) child.parent.children = child.parent.children.filter(c => c !== child);
    child.parent = this; this.children.push(child);
  }
  set maxHeight(v) { this._needsAutoLayout('maxHeight'); this._maxHeight = num(v, 'maxHeight'); }
  get maxHeight() { return this._maxHeight ?? null; }
}

class TextNode extends BaseNode {
  constructor(env) {
    super(env, 'TEXT');
    this._font = { family: 'Inter', style: 'Regular' }; this._characters = ''; this._autoResize = 'WIDTH_AND_HEIGHT';
    this._size = 12; this.textAlignHorizontal = 'LEFT'; this._fills = [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 } }];
  }
  _requireFont(font) {
    if (!this._env.loadedFonts.has(`${font.family}|${font.style}`)) fail(`Cannot write to node with unloaded font "${font.family} ${font.style}". Call figma.loadFontAsync() first`);
  }
  set fontName(font) { this._requireFont(font); this._font = { family: font.family, style: font.style }; }
  get fontName() { return this._font; }
  set characters(value) { if (typeof value !== 'string') fail('characters debe ser texto'); this._requireFont(this._font); this._characters = value; }
  get characters() { return this._characters; }
  set fontSize(v) { this._requireFont(this._font); this._size = num(v, 'fontSize', 1); }
  get fontSize() { return this._size; }
  set fills(v) { if (!Array.isArray(v) || !v.every(p => p.type === 'SOLID' && color(p.color))) fail('fills inválido'); this._fills = v; }
  get fills() { return this._fills; }
  set textAutoResize(v) { if (!AUTO_RESIZE.includes(v)) fail(`textAutoResize inválido: ${v}`); this._autoResize = v; }
  get textAutoResize() { return this._autoResize; }
  _afterSizing(axis, value) {
    // La API real ajusta textAutoResize cuando cambian los modos de un texto.
    if (axis === 'h' && value === 'FILL' && this._autoResize === 'WIDTH_AND_HEIGHT') this._autoResize = 'HEIGHT';
    if (axis === 'h' && value === 'HUG') this._autoResize = 'WIDTH_AND_HEIGHT';
  }
}

const dimension = (svg, name) => { const m = new RegExp(`\\s${name}="([0-9.]+)"`).exec(svg); return m ? Number(m[1]) : 100; };

/**
 * @param {{ existing?: Array<{x:number,y:number,width:number,height:number}>, fonts?: string[], failOn?: (node: unknown, created: number) => boolean }} [options]
 *   `fonts`: fuentes disponibles como «Familia|Estilo». Por defecto Patrick Hand e Inter (Regular, Semi Bold y Bold).
 *   Cada texto guarda su `fontName` (`dumpNode` lo expone) y solo acepta una fuente ya cargada.
 *   `failOn(nodo, nodosCreados)`: si devuelve true, `createFrame`/`createText`/`createNodeFromSvg` lanza.
 */
export function createFigmaDouble({ existing = [], fonts = ['Patrick Hand|Regular', 'Inter|Regular', 'Inter|Semi Bold', 'Inter|Bold'], failOn = undefined } = {}) {
  const env = { nodes: [], loadedFonts: new Set() };
  const messages = [];
  const calls = { notify: [], zoom: [], closed: 0, loadFont: [], shownUI: [] };
  const page = {
    children: [],
    appendChild(node) { if (node.parent) node.parent.children = node.parent.children.filter(c => c !== node); node.parent = page; page.children.push(node); },
  };
  const attachExisting = box => { const n = new FrameNode(env); Object.assign(n, box); n.parent = page; page.children.push(n); return n; };
  existing.forEach(attachExisting);
  env.nodes.length = 0; // lo que ya había no cuenta como creado por el plugin
  const make = node => {
    if (failOn && failOn(node, env.nodes.length)) { env.nodes.pop(); fail('Fallo simulado de Figma'); } // como la API real: si lanza, no hay nodo
    return node;
  };
  const figma = {
    currentPage: page, mixed: Symbol('mixed'),
    showUI(html, options) { calls.shownUI.push({ html, options }); },
    ui: { postMessage(message) { messages.push(message); }, onmessage: null },
    viewport: { scrollAndZoomIntoView(nodes) { calls.zoom.push([...nodes]); } },
    notify(text) { calls.notify.push(text); },
    closePlugin() { calls.closed += 1; },
    async loadFontAsync(font) {
      calls.loadFont.push(`${font.family}|${font.style}`);
      if (!fonts.includes(`${font.family}|${font.style}`)) fail(`The font "${font.family} ${font.style}" could not be loaded`);
      env.loadedFonts.add(`${font.family}|${font.style}`);
    },
    createFrame() { return make(new FrameNode(env)); },
    createText() { return make(new TextNode(env)); },
    createNodeFromSvg(svg) {
      if (typeof svg !== 'string' || !/^\s*<svg[\s>]/.test(svg)) fail('Invalid SVG');
      const node = make(new FrameNode(env, { svg: true }));
      node.width = dimension(svg, 'width'); node.height = dimension(svg, 'height'); node.svg = svg; node.name = 'svg';
      return node;
    },
    get clientStorage() { throw new Error('El plugin no debe usar clientStorage'); },
  };
  Object.defineProperty(page, 'selection', {
    get() { return this._selection ?? []; },
    set(nodes) { if (!Array.isArray(nodes) || nodes.some(n => n.parent !== page)) fail('La selección solo admite nodos de la página actual'); this._selection = nodes; },
  });
  return { figma, messages, calls, page, env, created: () => env.nodes.filter(n => !n.removed) };
}

/** Ejecuta `code.js` en un contexto aislado (sin `fetch`, `XMLHttpRequest` ni `require`). */
export function loadPlugin(source, double, { html = '<html></html>' } = {}) {
  const context = vm.createContext({ figma: double.figma, __html__: html });
  vm.runInContext(source, context, { filename: 'code.js' });
  const handler = double.figma.ui.onmessage;
  if (typeof handler !== 'function') throw new Error('code.js no registró figma.ui.onmessage');
  return { send: message => handler(message), context };
}

/** Árbol plano y serializable de lo creado (para pruebas y para la maqueta en Chromium). */
export function dumpNode(node) {
  const base = { type: node.type, name: node.name, width: node.width, height: node.height, h: node.layoutSizingHorizontal, v: node.layoutSizingVertical, x: node.x, y: node.y };
  if (node.type === 'TEXT') {
    return { ...base, characters: node.characters, fontName: node.fontName, fontSize: node.fontSize, autoResize: node.textAutoResize, align: node.textAlignHorizontal, fills: node.fills };
  }
  return {
    ...base, layoutMode: node.layoutMode, wrap: node.layoutWrap, gap: node.itemSpacing, crossGap: node.counterAxisSpacing,
    padding: [node.paddingTop, node.paddingRight, node.paddingBottom, node.paddingLeft],
    primary: node.primaryAxisAlignItems, counter: node.counterAxisAlignItems, minWidth: node.minWidth, maxWidth: node.maxWidth, minHeight: node.minHeight,
    fills: node.fills, strokes: node.strokes, strokeWeights: [node.strokeTopWeight, node.strokeRightWeight, node.strokeBottomWeight, node.strokeLeftWeight],
    dash: node.dashPattern, radius: node.cornerRadius, clips: node.clipsContent, svg: node.svg, children: node.children.map(dumpNode),
  };
}
