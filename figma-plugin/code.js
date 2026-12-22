// QA Tracker · Bocetos: crea marcos con Auto Layout a partir del JSON que copia el botón
// «Copiar con Auto Layout». El JSON es texto NO confiable: se valida entero antes de crear nada.
// Sin red, sin almacenamiento del plugin y sin leer el contenido del archivo (solo la posición de los nodos de primer
// nivel de la página, para colocar las pantallas a su derecha). JS plano: no necesita compilación.
'use strict';

var KIND = 'qa-tracker/figma-wireframes';
var VERSION = 2;
var PRIMARY_FONT = { family: 'Patrick Hand', style: 'Regular' };
var FALLBACK_FONT = { family: 'Inter', style: 'Regular' };
var SANS_BOLD_FONTS = [{ family: 'Inter', style: 'Semi Bold' }, { family: 'Inter', style: 'Bold' }];
var FONT_KINDS = ['hand', 'sans'];
var WEIGHTS = ['regular', 'bold'];
var SCREEN_GAP = 120;
var LIMITS = {
  bytes: 12 * 1024 * 1024, screens: 60, nodes: 30000, depth: 12, children: 500,
  name: 120, text: 5000, svg: 20000, project: 200, size: 10000, spacing: 2000, fontSize: 400,
};

var FRAME_KEYS = ['type', 'name', 'direction', 'width', 'height', 'gap', 'crossGap', 'wrap', 'padding', 'align', 'justify',
  'minWidth', 'maxWidth', 'minHeight', 'fill', 'stroke', 'radius', 'children'];
var TEXT_KEYS = ['type', 'name', 'text', 'size', 'color', 'width', 'align', 'weight'];
var SVG_KEYS = ['type', 'name', 'svg', 'width', 'height'];
var STROKE_KEYS = ['color', 'width', 'sides', 'dash'];
var SIDES = ['top', 'right', 'bottom', 'left'];
var HEX = /^#[0-9A-Fa-f]{6}$/;

// ---------- Validación ----------

function userError(message) {
  var error = new Error(message);
  error.expected = true;
  return error;
}

function has(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function checkKeys(object, allowed, where) {
  var keys = Object.keys(object);
  for (var i = 0; i < keys.length; i += 1) {
    if (allowed.indexOf(keys[i]) === -1) throw userError(where + ': la clave «' + String(keys[i]).slice(0, 30) + '» no es válida.');
  }
}

function checkNumber(value, where, what, max) {
  if (typeof value !== 'number' || !isFinite(value) || value < 0) throw userError(where + ': «' + what + '» debe ser un número mayor o igual que 0.');
  if (value > max) throw userError(where + ': «' + what + '» es demasiado grande.');
}

function checkOptionalNumber(object, key, where, max) {
  if (has(object, key)) checkNumber(object[key], where, key, max);
}

function checkEnum(value, options, where, what) {
  if (options.indexOf(value) === -1) throw userError(where + ': «' + what + '» debe ser uno de: ' + options.join(', ') + '.');
}

function checkColor(value, where, what) {
  if (typeof value !== 'string' || !HEX.test(value)) throw userError(where + ': «' + what + '» debe ser un color #RRGGBB.');
}

function checkSize(value, where, what) {
  if (value === 'fill' || value === 'hug') return;
  checkNumber(value, where, what, LIMITS.size);
}

function checkName(node, where) {
  if (typeof node.name !== 'string' || !node.name.length || node.name.length > LIMITS.name) {
    throw userError(where + ': «name» debe ser un texto de 1 a ' + LIMITS.name + ' caracteres.');
  }
}

function checkStroke(stroke, where) {
  if (!isObject(stroke)) throw userError(where + ': «stroke» debe ser un objeto.');
  checkKeys(stroke, STROKE_KEYS, where + ' › stroke');
  checkColor(stroke.color, where, 'stroke.color');
  checkNumber(stroke.width, where, 'stroke.width', 200);
  if (has(stroke, 'sides')) {
    if (!Array.isArray(stroke.sides) || stroke.sides.length < 1 || stroke.sides.length > 4) throw userError(where + ': «stroke.sides» no es válido.');
    for (var i = 0; i < stroke.sides.length; i += 1) {
      checkEnum(stroke.sides[i], SIDES, where, 'stroke.sides');
      if (stroke.sides.indexOf(stroke.sides[i]) !== i) throw userError(where + ': «stroke.sides» tiene lados repetidos.');
    }
  }
  if (has(stroke, 'dash')) {
    if (!Array.isArray(stroke.dash) || stroke.dash.length !== 2) throw userError(where + ': «stroke.dash» debe tener dos números.');
    checkNumber(stroke.dash[0], where, 'stroke.dash', LIMITS.spacing);
    checkNumber(stroke.dash[1], where, 'stroke.dash', LIMITS.spacing);
  }
}

// parent === null: es una pantalla, que cuelga de la página y no puede ser `fill`.
function checkFillInvariant(node, parent, where) {
  var axes = [['width', 'ancho'], ['height', 'alto']];
  for (var i = 0; i < axes.length; i += 1) {
    var axis = axes[i][0];
    if (!has(node, axis) || node[axis] !== 'fill') continue;
    if (parent === null) throw userError(where + ': una pantalla no puede ocupar todo el ' + axes[i][1] + ' (no tiene contenedor).');
    if (parent[axis] === 'hug') throw userError(where + ': un elemento que ocupa todo el ' + axes[i][1] + ' no puede estar dentro de un contenedor que se ajusta al contenido.');
  }
}

function validateFrame(node, ctx, parent, depth, where) {
  checkKeys(node, FRAME_KEYS, where);
  checkName(node, where);
  checkEnum(node.direction, ['row', 'column'], where, 'direction');
  checkSize(node.width, where, 'width');
  checkSize(node.height, where, 'height');
  checkOptionalNumber(node, 'gap', where, LIMITS.spacing);
  checkOptionalNumber(node, 'crossGap', where, LIMITS.spacing);
  checkOptionalNumber(node, 'minWidth', where, LIMITS.size);
  checkOptionalNumber(node, 'maxWidth', where, LIMITS.size);
  checkOptionalNumber(node, 'minHeight', where, LIMITS.size);
  checkOptionalNumber(node, 'radius', where, LIMITS.size);
  if (has(node, 'wrap') && typeof node.wrap !== 'boolean') throw userError(where + ': «wrap» debe ser verdadero o falso.');
  if ((has(node, 'wrap') || has(node, 'crossGap')) && node.direction !== 'row') throw userError(where + ': «wrap» y «crossGap» solo valen en filas.');
  if (has(node, 'padding')) {
    if (!Array.isArray(node.padding) || node.padding.length !== 4) throw userError(where + ': «padding» debe tener cuatro números.');
    for (var p = 0; p < 4; p += 1) checkNumber(node.padding[p], where, 'padding', LIMITS.spacing);
  }
  if (has(node, 'align')) checkEnum(node.align, ['start', 'center', 'end'], where, 'align');
  if (has(node, 'justify')) checkEnum(node.justify, ['start', 'center', 'end', 'between'], where, 'justify');
  if (has(node, 'fill')) checkColor(node.fill, where, 'fill');
  if (has(node, 'stroke')) checkStroke(node.stroke, where);
  checkFillInvariant(node, parent, where);
  if (!Array.isArray(node.children)) throw userError(where + ': «children» debe ser una lista.');
  if (node.children.length > LIMITS.children) throw userError(where + ': tiene demasiados elementos.');
  for (var i = 0; i < node.children.length; i += 1) validateNode(node.children[i], ctx, node, depth + 1, where);
}

function validateText(node, parent, where) {
  checkKeys(node, TEXT_KEYS, where);
  checkName(node, where);
  if (typeof node.text !== 'string' || node.text.length > LIMITS.text) throw userError(where + ': «text» debe ser un texto de hasta ' + LIMITS.text + ' caracteres.');
  checkNumber(node.size, where, 'size', LIMITS.fontSize);
  if (node.size < 1) throw userError(where + ': «size» debe ser al menos 1.');
  checkColor(node.color, where, 'color');
  checkEnum(node.width, ['fill', 'hug'], where, 'width');
  if (has(node, 'align')) checkEnum(node.align, ['left', 'center'], where, 'align');
  if (has(node, 'weight')) checkEnum(node.weight, WEIGHTS, where, 'weight');
  checkFillInvariant(node, parent, where);
}

var FORBIDDEN_SVG = [
  [/<\s*script/i, 'script'], [/foreignobject/i, 'foreignObject'], [/href/i, 'href'], [/[\s"'/]on[a-z]+\s*=/i, 'un atributo on…'],
  [/<\s*(image|use|style|iframe|embed|object)\b/i, 'elementos externos'], [/<!\s*(doctype|entity)/i, 'DOCTYPE o ENTITY'], [/@import/i, '@import'],
  [/url\(\s*["']?\s*(https?:|\/\/|data:)/i, 'recursos externos'],
];

function validateSvg(node, where) {
  checkKeys(node, SVG_KEYS, where);
  checkName(node, where);
  checkNumber(node.width, where, 'width', LIMITS.size);
  checkNumber(node.height, where, 'height', LIMITS.size);
  if (typeof node.svg !== 'string' || node.svg.length > LIMITS.svg) throw userError(where + ': «svg» debe ser un texto de hasta ' + LIMITS.svg + ' caracteres.');
  if (!/^<svg[\s>]/.test(node.svg)) throw userError(where + ': el icono debe empezar por <svg.');
  for (var i = 0; i < FORBIDDEN_SVG.length; i += 1) {
    if (FORBIDDEN_SVG[i][0].test(node.svg)) throw userError(where + ': el icono contiene ' + FORBIDDEN_SVG[i][1] + ', que no se permite.');
  }
}

function validateNode(node, ctx, parent, depth, parentWhere) {
  ctx.count += 1;
  if (ctx.count > LIMITS.nodes) throw userError('El boceto tiene demasiados elementos (máximo ' + LIMITS.nodes + ').');
  if (depth > LIMITS.depth) throw userError('El boceto tiene demasiados niveles anidados (máximo ' + LIMITS.depth + ').');
  if (!isObject(node)) throw userError(parentWhere + ': un elemento no es un objeto.');
  var name = typeof node.name === 'string' ? node.name.slice(0, 40) : '?';
  var where = depth === 1 ? parentWhere : parentWhere + ' › ' + name;
  if (node.type === 'frame') validateFrame(node, ctx, parent, depth, where);
  else if (node.type === 'text') validateText(node, parent, where);
  else if (node.type === 'svg') validateSvg(node, where);
  else throw userError(where + ': el tipo «' + String(node.type).slice(0, 20) + '» no existe.');
}

/** Devuelve la carga validada o lanza un error con un mensaje para la persona usuaria. No toca Figma. */
function parsePayload(text) {
  if (typeof text !== 'string' || !text.trim()) throw userError('No hay nada pegado. Copia con «Copiar con Auto Layout» en QA Tracker y pega aquí.');
  if (text.length > LIMITS.bytes) throw userError('El contenido pegado es demasiado grande (máximo ' + Math.round(LIMITS.bytes / 1048576) + ' MB).');
  var trimmed = text.replace(/^﻿/, '').trim();
  if (/^<(svg|\?xml)/i.test(trimmed)) {
    throw userError('Eso es un SVG, no un boceto con Auto Layout. En QA Tracker usa «Copiar con Auto Layout» y pega aquí; el SVG se pega directamente en el lienzo con Ctrl+V.');
  }
  var data;
  try {
    data = JSON.parse(trimmed);
  } catch (e) {
    throw userError('El contenido pegado no es un JSON válido. Vuelve a copiarlo con «Copiar con Auto Layout»; puede que se haya cortado.');
  }
  if (!isObject(data) || data.kind !== KIND) throw userError('Este JSON no es un boceto de QA Tracker. Copia con «Copiar con Auto Layout».');
  if (typeof data.version !== 'number' || data.version !== Math.floor(data.version) || data.version < 1) throw userError('La versión del boceto no es válida.');
  if (data.version > VERSION) throw userError('Este boceto es de una versión más nueva (' + data.version + ') que la de este plugin (' + VERSION + '). Actualiza el plugin «QA Tracker · Bocetos».');
  checkKeys(data, ['kind', 'version', 'project', 'font', 'screens'], 'Boceto');
  if (has(data, 'font')) checkEnum(data.font, FONT_KINDS, 'Boceto', 'font');
  if (typeof data.project !== 'string' || data.project.length > LIMITS.project) throw userError('El nombre del proyecto no es válido.');
  if (!Array.isArray(data.screens) || !data.screens.length) throw userError('El boceto no tiene pantallas.');
  if (data.screens.length > LIMITS.screens) throw userError('El boceto tiene demasiadas pantallas (máximo ' + LIMITS.screens + ').');
  var ctx = { count: 0 };
  for (var i = 0; i < data.screens.length; i += 1) {
    var screen = data.screens[i];
    if (!isObject(screen) || screen.type !== 'frame') throw userError('Pantalla ' + (i + 1) + ': debe ser un marco.');
    validateNode(screen, ctx, null, 1, 'Pantalla ' + (i + 1));
  }
  return data;
}

// ---------- Creación ----------

function hexToColor(hex) {
  return { r: parseInt(hex.slice(1, 3), 16) / 255, g: parseInt(hex.slice(3, 5), 16) / 255, b: parseInt(hex.slice(5, 7), 16) / 255 };
}

function solid(hex) {
  return [{ type: 'SOLID', color: hexToColor(hex) }];
}

function fixedOr(value, placeholder) {
  return typeof value === 'number' ? Math.max(0.01, value) : placeholder;
}

function sizing(value) {
  return value === 'fill' ? 'FILL' : value === 'hug' ? 'HUG' : 'FIXED';
}

var PRIMARY_ALIGN = { start: 'MIN', center: 'CENTER', end: 'MAX', between: 'SPACE_BETWEEN' };
var COUNTER_ALIGN = { start: 'MIN', center: 'CENTER', end: 'MAX' };

function applyStroke(node, stroke) {
  node.strokes = solid(stroke.color);
  node.strokeAlign = 'INSIDE';
  node.strokeWeight = stroke.width;
  if (stroke.sides) {
    node.strokeTopWeight = stroke.sides.indexOf('top') === -1 ? 0 : stroke.width;
    node.strokeRightWeight = stroke.sides.indexOf('right') === -1 ? 0 : stroke.width;
    node.strokeBottomWeight = stroke.sides.indexOf('bottom') === -1 ? 0 : stroke.width;
    node.strokeLeftWeight = stroke.sides.indexOf('left') === -1 ? 0 : stroke.width;
  }
  if (stroke.dash) node.dashPattern = stroke.dash;
}

function buildNode(spec, parent, state) {
  var node;
  if (spec.type === 'frame') {
    node = figma.createFrame();
    state.created.push(node);
    node.name = spec.name;
    node.fills = spec.fill ? solid(spec.fill) : [];
    node.clipsContent = false;
    // `resize` va ANTES de fijar los modos: deja ambos ejes en FIXED.
    node.resize(fixedOr(spec.width, 100), fixedOr(spec.height, 100));
    node.layoutMode = spec.direction === 'row' ? 'HORIZONTAL' : 'VERTICAL';
    node.itemSpacing = spec.gap || 0;
    if (spec.wrap === true) {
      node.layoutWrap = 'WRAP';
      node.counterAxisSpacing = spec.crossGap || 0;
    }
    var pad = spec.padding || [0, 0, 0, 0];
    node.paddingTop = pad[0];
    node.paddingRight = pad[1];
    node.paddingBottom = pad[2];
    node.paddingLeft = pad[3];
    node.primaryAxisAlignItems = PRIMARY_ALIGN[spec.justify || 'start'];
    node.counterAxisAlignItems = COUNTER_ALIGN[spec.align || 'start'];
    if (typeof spec.radius === 'number') node.cornerRadius = spec.radius;
    if (spec.stroke) applyStroke(node, spec.stroke);
  } else if (spec.type === 'text') {
    node = figma.createText();
    state.created.push(node);
    node.name = spec.name;
    node.fontName = state.sans && spec.weight === 'bold' && state.bold ? state.bold : state.font;
    node.characters = spec.text;
    node.fontSize = spec.size;
    node.fills = solid(spec.color);
    node.textAlignHorizontal = spec.align === 'center' ? 'CENTER' : 'LEFT';
    node.textAutoResize = spec.width === 'fill' ? 'HEIGHT' : 'WIDTH_AND_HEIGHT';
  } else {
    node = figma.createNodeFromSvg(spec.svg);
    state.created.push(node);
    node.name = spec.name;
    node.resize(fixedOr(spec.width, 1), fixedOr(spec.height, 1));
  }

  // Con el padre ya dimensionado se cuelga el nodo; solo después se fijan los modos (FILL exige padre con auto layout).
  parent.appendChild(node);
  if (spec.type === 'text') {
    node.layoutSizingHorizontal = sizing(spec.width);
    node.layoutSizingVertical = 'HUG';
  } else {
    node.layoutSizingHorizontal = sizing(spec.type === 'svg' ? 'fixed' : spec.width);
    node.layoutSizingVertical = sizing(spec.type === 'svg' ? 'fixed' : spec.height);
  }
  if (spec.type === 'frame') {
    if (typeof spec.minWidth === 'number') node.minWidth = spec.minWidth;
    if (typeof spec.maxWidth === 'number') node.maxWidth = spec.maxWidth;
    if (typeof spec.minHeight === 'number') node.minHeight = spec.minHeight;
    for (var i = 0; i < spec.children.length; i += 1) buildNode(spec.children[i], node, state);
  }
  return node;
}

function removeCreated(created) {
  for (var i = created.length - 1; i >= 0; i -= 1) {
    try {
      if (!created[i].removed) created[i].remove();
    } catch (e) { /* ya no existe */ }
  }
}

function pageOrigin() {
  var children = figma.currentPage.children;
  var maxRight = 0;
  var minTop = 0;
  var any = false;
  for (var i = 0; i < children.length; i += 1) {
    var c = children[i];
    if (typeof c.x !== 'number' || typeof c.y !== 'number' || typeof c.width !== 'number') continue;
    var right = c.x + c.width;
    if (!any || right > maxRight) maxRight = right;
    if (!any || c.y < minTop) minTop = c.y;
    any = true;
  }
  return any ? { x: maxRight + SCREEN_GAP, y: minTop } : { x: 0, y: 0 };
}

async function loadFont(kind) {
  if (kind === 'sans') return loadSansFonts();
  try {
    await figma.loadFontAsync(PRIMARY_FONT);
    return { font: PRIMARY_FONT, bold: null, sans: false, warnings: [] };
  } catch (e) { /* se prueba con Inter */ }
  try {
    await figma.loadFontAsync(FALLBACK_FONT);
    return { font: FALLBACK_FONT, bold: null, sans: false, warnings: ['La fuente Patrick Hand no está disponible; se usó Inter.'] };
  } catch (e) {
    throw userError('No se pudo cargar ninguna fuente (ni Patrick Hand ni Inter). Revisa las fuentes disponibles en Figma.');
  }
}

// Estilo «librería»: Inter Regular y, para el texto en negrita, Inter Semi Bold (o Bold); sin ninguna de las dos, Regular y un aviso.
async function loadSansFonts() {
  try {
    await figma.loadFontAsync(FALLBACK_FONT);
  } catch (e) {
    throw userError('No se pudo cargar la fuente Inter. Revisa las fuentes disponibles en Figma.');
  }
  for (var i = 0; i < SANS_BOLD_FONTS.length; i += 1) {
    try {
      await figma.loadFontAsync(SANS_BOLD_FONTS[i]);
      return { font: FALLBACK_FONT, bold: SANS_BOLD_FONTS[i], sans: true, warnings: [] };
    } catch (e) { /* se prueba con la siguiente */ }
  }
  return { font: FALLBACK_FONT, bold: null, sans: true, warnings: ['La fuente Inter Semi Bold no está disponible; la negrita se muestra con Inter Regular.'] };
}

async function createScreens(text) {
  var payload = parsePayload(text);
  var loaded = await loadFont(payload.font || 'hand');
  var origin = pageOrigin();
  var state = { created: [], font: loaded.font, bold: loaded.bold, sans: loaded.sans };
  var screens = [];
  try {
    var x = origin.x;
    for (var i = 0; i < payload.screens.length; i += 1) {
      var screen = buildNode(payload.screens[i], figma.currentPage, state);
      screen.x = x;
      screen.y = origin.y;
      x += screen.width + SCREEN_GAP;
      screens.push(screen);
    }
    figma.currentPage.selection = screens;
    figma.viewport.scrollAndZoomIntoView(screens);
  } catch (e) {
    removeCreated(state.created);
    if (e && e.expected) throw e;
    throw new Error('Figma no pudo crear las pantallas (' + (e && e.message ? String(e.message).slice(0, 200) : 'error desconocido') + '). No se ha dejado nada a medias.');
  }
  return { count: screens.length, warnings: loaded.warnings };
}

// ---------- Mensajes con la interfaz ----------

var busy = false;

figma.showUI(__html__, { width: 440, height: 400, themeColors: true });

figma.ui.onmessage = function (message) {
  if (!isObject(message) || message.type !== 'create' || busy) return undefined;
  busy = true;
  return createScreens(message.text).then(function (summary) {
    figma.ui.postMessage({ type: 'result', ok: true, count: summary.count, warnings: summary.warnings });
  }, function (error) {
    figma.ui.postMessage({ type: 'result', ok: false, error: error && error.message ? String(error.message) : 'No se pudieron crear las pantallas.' });
  }).then(function () {
    busy = false;
  });
};
