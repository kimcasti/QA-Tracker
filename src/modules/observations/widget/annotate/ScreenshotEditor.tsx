import { Button, Popconfirm, Tooltip } from 'antd';
import { Eraser, EyeOff, Circle, Minus, MousePointer2, MoveUpRight, Redo2, Square, Trash2, Type, Undo2, ZoomIn, ZoomOut } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { OBSERVATION_LIMITS } from '../../types/contract';
import type { WidgetMessages } from '../messages';
import {
  buildShape,
  clampMove,
  clampToImage,
  findShapeAt,
  fontSize,
  MAX_TEXT_LENGTH,
  MIN_SHAPE_SCREEN_PX,
  moveShape,
  TEXT_LINE_HEIGHT,
} from './geometry';
import * as H from './history';
import { flattenToDataUrl, measureText, renderAnnotations, textFont } from './render';
import { toolsFor } from './tools';
import { DEFAULT_ZOOM, fitWidthScale, nextZoom, scrollForZoom, ZOOM_LEVELS } from './zoom';
import type { DrawTool, Point, Shape, StrokeSize, TextShape, Tool } from './types';

interface Props {
  original: string;
  initialShapes: Shape[];
  t: WidgetMessages;
  /** Añade la herramienta «Tapar» (rectángulo opaco). Por defecto no: el widget no cambia. */
  enableCover?: boolean;
  onSave(result: { dataUrl: string; shapes: Shape[] }): void;
  onCancel(): void;
}

const COLORS = [
  { id: 'red', value: '#e11d48' },
  { id: 'amber', value: '#f59e0b' },
  { id: 'green', value: '#16a34a' },
  { id: 'blue', value: '#2563eb' },
  { id: 'black', value: '#111827' },
  { id: 'white', value: '#ffffff' },
] as const;

const SIZES: StrokeSize[] = ['thin', 'medium', 'thick'];

const TOOL_ICONS: Record<Tool, typeof Square> = {
  select: MousePointer2,
  rect: Square,
  oval: Circle,
  line: Minus,
  arrow: MoveUpRight,
  text: Type,
  blur: EyeOff,
  cover: Square,
};

interface Draft {
  tool: DrawTool;
  id: string;
  start: Point;
  current: Point;
}

interface Move {
  original: Shape;
  current: Shape;
  start: Point;
  moved: boolean;
}

interface TextEdit {
  x: number;
  y: number;
  value: string;
}

const STAGE_PADDING = 8;
const WHEEL_THROTTLE_MS = 70;

interface ZoomAnchor {
  x: number;
  y: number;
  oldW: number;
  oldH: number;
  left: number;
  top: number;
}

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

function isEditable(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable === true);
}

export default function ScreenshotEditor({ original, initialShapes, t, enableCover = false, onSave, onCancel }: Props) {
  const te = t.editor;
  const tools = useMemo(() => toolsFor(enableCover), [enableCover]);
  const keyToTool = useMemo(
    () => Object.fromEntries(tools.map(item => [item.key.toLowerCase(), item.tool])) as Record<string, Tool>,
    [tools],
  );
  const [history, setHistory] = useState(() => H.createHistory(initialShapes));
  const [tool, setTool] = useState<Tool>('rect');
  const [color, setColor] = useState<string>(COLORS[0].value);
  const [size, setSize] = useState<StrokeSize>('medium');
  const [selectedId, setSelectedIdState] = useState<string | null>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [stageWidth, setStageWidth] = useState(0);
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);
  const [panning, setPanning] = useState(false);
  const [hoverShape, setHoverShape] = useState(false);
  const [textEdit, setTextEdit] = useState<TextEdit | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textInputRef = useRef<HTMLInputElement>(null);
  const initialRef = useRef(initialShapes);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const shapesRef = useRef<Shape[]>(history.present);
  const selectedRef = useRef<string | null>(null);
  const styleRef = useRef({ color, size });
  const draftRef = useRef<Draft | null>(null);
  const moveRef = useRef<Move | null>(null);
  const panRef = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const zoomRef = useRef(DEFAULT_ZOOM);
  const zoomAnchorRef = useRef<ZoomAnchor | null>(null);
  const lastWheelRef = useRef(0);
  const rafRef = useRef(0);
  const idCounter = useRef(0);
  const textClosing = useRef(false);

  shapesRef.current = history.present;
  styleRef.current = { color, size };
  imageRef.current = image;
  zoomRef.current = zoom;

  // Tamaño en pantalla: ajuste al ancho del escenario multiplicado por el zoom.
  const display = useMemo(() => {
    if (!image || stageWidth <= 0) return null;
    const scale = fitWidthScale(stageWidth, STAGE_PADDING, image.naturalWidth) * zoom;
    return {
      w: Math.max(1, Math.round(image.naturalWidth * scale)),
      h: Math.max(1, Math.round(image.naturalHeight * scale)),
    };
  }, [image, stageWidth, zoom]);

  const nextId = () => `s${Date.now().toString(36)}${(idCounter.current += 1)}`;
  const setSelectedId = useCallback((id: string | null) => {
    selectedRef.current = id;
    setSelectedIdState(id);
  }, []);

  // ---- Carga de la imagen original ----
  useEffect(() => {
    const img = new Image();
    img.onload = () => (img.naturalWidth > 0 ? setImage(img) : setLoadError(true));
    img.onerror = () => setLoadError(true);
    img.src = original;
    return () => {
      img.onload = null;
      img.onerror = null;
    };
  }, [original]);

  // ---- Dibujo (un único camino de render, coalescido con requestAnimationFrame) ----
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const img = imageRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !img || !ctx) return;
    const move = moveRef.current;
    const shapes = shapesRef.current.map(s => (move && s.id === move.original.id ? move.current : s));
    const draft = draftRef.current;
    let selected = selectedRef.current;
    if (draft && draft.tool !== 'text') {
      const preview = buildShape(draft.tool, draft.id, draft.start, draft.current, styleRef.current, 0);
      if (preview) {
        shapes.push(preview);
        if (preview.type === 'blur') selected = preview.id; // borde guía del desenfoque mientras se arrastra
      }
    }
    renderAnnotations(ctx, img, shapes, { selectedId: selected });
  }, []);

  const scheduleDraw = useCallback(() => {
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      draw();
    });
  }, [draw]);

  useEffect(() => {
    scheduleDraw();
  }, [history.present, selectedId, image, display, scheduleDraw]);

  useEffect(
    () => () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    },
    [],
  );

  // ---- Ancho del escenario (el ajuste al ancho se recalcula manteniendo el zoom) ----
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !image) return;
    const observer = new ResizeObserver(entries => setStageWidth(Math.floor(entries[0].contentRect.width)));
    observer.observe(stage);
    setStageWidth(stage.clientWidth);
    return () => observer.disconnect();
  }, [image]);

  // ---- Zoom (solo visualización: no entra en el historial ni en la exportación) ----
  const applyZoom = (next: number, anchor?: { x: number; y: number }) => {
    const stage = stageRef.current;
    if (next === zoomRef.current) return;
    if (stage && display && !zoomAnchorRef.current) {
      zoomAnchorRef.current = {
        x: anchor ? anchor.x : stage.clientWidth / 2,
        y: anchor ? anchor.y : stage.clientHeight / 2,
        oldW: display.w,
        oldH: display.h,
        left: stage.scrollLeft,
        top: stage.scrollTop,
      };
    }
    zoomRef.current = next;
    setZoom(next);
  };
  const zoomStep = (direction: 'in' | 'out', anchor?: { x: number; y: number }) =>
    applyZoom(nextZoom(zoomRef.current, direction), anchor);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    const pending = zoomAnchorRef.current;
    zoomAnchorRef.current = null;
    if (!stage || !pending || !display) return;
    stage.scrollLeft = scrollForZoom({
      scroll: pending.left,
      anchor: pending.x,
      oldSize: pending.oldW,
      newSize: display.w,
      padding: STAGE_PADDING,
      viewportSize: stage.clientWidth,
    });
    stage.scrollTop = scrollForZoom({
      scroll: pending.top,
      anchor: pending.y,
      oldSize: pending.oldH,
      newSize: display.h,
      padding: STAGE_PADDING,
      viewportSize: stage.clientHeight,
    });
  }, [zoom, display]);

  // Ctrl/⌘ + rueda: listener NO pasivo para poder evitar el zoom del navegador.
  const wheelHandler = useRef<(event: WheelEvent) => void>(() => undefined);
  wheelHandler.current = (event: WheelEvent) => {
    if (!(event.ctrlKey || event.metaKey) || !imageRef.current) return;
    event.preventDefault();
    if (saving || event.deltaY === 0) return;
    const now = performance.now();
    if (now - lastWheelRef.current < WHEEL_THROTTLE_MS) return;
    lastWheelRef.current = now;
    const rect = stageRef.current!.getBoundingClientRect();
    zoomStep(event.deltaY < 0 ? 'in' : 'out', { x: event.clientX - rect.left, y: event.clientY - rect.top });
  };
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const listener = (event: WheelEvent) => wheelHandler.current(event);
    stage.addEventListener('wheel', listener, { passive: false });
    return () => stage.removeEventListener('wheel', listener);
  }, []);

  // ---- Foco inicial en la primera herramienta ----
  useEffect(() => {
    toolbarRef.current?.querySelector<HTMLElement>('button')?.focus();
  }, []);

  // ---- Historial ----
  const commit = useCallback((fn: (h: H.History) => H.History) => setHistory(fn), []);
  const gestureActive = () => !!draftRef.current || !!moveRef.current;

  const undo = () => {
    if (gestureActive()) return;
    setSelectedId(null);
    commit(H.undo);
  };
  const redo = () => {
    if (gestureActive()) return;
    setSelectedId(null);
    commit(H.redo);
  };
  const removeSelected = () => {
    const id = selectedRef.current;
    if (!id || gestureActive()) return;
    setSelectedId(null);
    commit(h => H.remove(h, id));
  };
  const clearAll = () => {
    setSelectedId(null);
    commit(H.clear);
  };

  const chooseTool = (next: Tool) => {
    setTool(next);
    if (next !== 'select') setSelectedId(null);
  };

  const selectedShape = history.present.find(s => s.id === selectedId);

  const applyStyle = (patch: { color?: string; size?: StrokeSize }) => {
    if (patch.color) setColor(patch.color);
    if (patch.size) setSize(patch.size);
    if (!selectedShape || selectedShape.type === 'blur' || selectedShape.type === 'cover' || !image) return;
    let next: Shape = { ...selectedShape, ...patch };
    if (next.type === 'text') {
      const box = measureText(next.text, next.size, image.naturalWidth);
      next = { ...next, w: box.w, h: box.h };
    }
    commit(h => H.update(h, next));
  };

  // ---- Conversión de coordenadas ----
  const imagePerScreen = () => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return rect.width > 0 ? imageRef.current!.naturalWidth / rect.width : 1;
  };
  const toImagePoint = (event: ReactPointerEvent): Point => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const img = imageRef.current!;
    const k = rect.width > 0 ? img.naturalWidth / rect.width : 1;
    return clampToImage(
      { x: (event.clientX - rect.left) * k, y: (event.clientY - rect.top) * k },
      img.naturalWidth,
      img.naturalHeight,
    );
  };

  // ---- Texto ----
  const openText = (point: Point) => {
    textClosing.current = false;
    setSelectedId(null);
    setTextEdit({ x: point.x, y: point.y, value: '' });
  };
  const closeText = (confirm: boolean) => {
    if (textClosing.current || !textEdit || !image) return;
    textClosing.current = true;
    const value = textEdit.value.trim().slice(0, MAX_TEXT_LENGTH);
    setTextEdit(null);
    if (!confirm || !value) return;
    const { color: c, size: s } = styleRef.current;
    const box = measureText(value, s, image.naturalWidth);
    const shape: TextShape = {
      id: nextId(),
      type: 'text',
      text: value,
      color: c,
      size: s,
      x: Math.max(0, Math.min(textEdit.x, image.naturalWidth - box.w)),
      y: Math.max(0, Math.min(textEdit.y, image.naturalHeight - box.h)),
      w: box.w,
      h: box.h,
    };
    commit(h => H.add(h, shape));
  };
  useEffect(() => {
    if (!textEdit) return;
    const frame = requestAnimationFrame(() => textInputRef.current?.focus());
    return () => cancelAnimationFrame(frame);
    // Solo al abrir el campo (no en cada tecla).
  }, [textEdit === null]);

  // ---- Puntero ----
  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0 || !imageRef.current || textEdit || gestureActive()) return;
    const point = toImagePoint(event);
    if (tool === 'select') {
      const hit = findShapeAt(shapesRef.current, point, 8 * imagePerScreen());
      setSelectedId(hit ? hit.id : null);
      event.currentTarget.setPointerCapture(event.pointerId);
      if (hit) {
        moveRef.current = { original: hit, current: hit, start: point, moved: false };
      } else if (stageRef.current) {
        // Zona sin forma: arrastrar desplaza la vista.
        panRef.current = { x: event.clientX, y: event.clientY, left: stageRef.current.scrollLeft, top: stageRef.current.scrollTop };
        setPanning(true);
      }
      scheduleDraw();
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    draftRef.current = { tool, id: nextId(), start: point, current: point };
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!imageRef.current) return;
    const pan = panRef.current;
    if (pan && stageRef.current) {
      stageRef.current.scrollLeft = pan.left - (event.clientX - pan.x);
      stageRef.current.scrollTop = pan.top - (event.clientY - pan.y);
      return;
    }
    const point = toImagePoint(event);
    const move = moveRef.current;
    if (move) {
      const img = imageRef.current;
      const d = clampMove(move.original, point.x - move.start.x, point.y - move.start.y, img.naturalWidth, img.naturalHeight);
      move.current = moveShape(move.original, d.x, d.y);
      move.moved = move.moved || d.x !== 0 || d.y !== 0;
      scheduleDraw();
      return;
    }
    const draft = draftRef.current;
    if (draft) {
      draft.current = point;
      scheduleDraw();
      return;
    }
    if (tool === 'select') {
      const over = !!findShapeAt(shapesRef.current, point, 8 * imagePerScreen());
      if (over !== hoverShape) setHoverShape(over);
    }
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    const move = moveRef.current;
    const draft = draftRef.current;
    moveRef.current = null;
    draftRef.current = null;
    if (panRef.current) {
      panRef.current = null;
      setPanning(false);
    }
    if (move) {
      if (move.moved) commit(h => H.update(h, move.current));
      scheduleDraw();
      return;
    }
    if (!draft || !imageRef.current) return;
    if (draft.tool === 'text') {
      openText(draft.start);
      return;
    }
    const min = MIN_SHAPE_SCREEN_PX * imagePerScreen();
    const shape = buildShape(draft.tool, draft.id, draft.start, toImagePoint(event), styleRef.current, min);
    if (shape) commit(h => H.add(h, shape));
    scheduleDraw();
  };

  const onPointerCancel = () => {
    if (panRef.current) {
      panRef.current = null;
      setPanning(false);
    }
    moveRef.current = null;
    draftRef.current = null;
    scheduleDraw();
  };

  // ---- Teclado (atajos) ----
  const keyHandler = useRef<(event: KeyboardEvent) => void>(() => undefined);
  keyHandler.current = (event: KeyboardEvent) => {
    if (saving) return;
    const editable = isEditable(event.target);
    const key = event.key.toLowerCase();
    if ((event.ctrlKey || event.metaKey) && !event.altKey) {
      if (editable) return; // el campo de texto conserva su propio deshacer
      if (key === 'z' && !event.shiftKey) {
        event.preventDefault();
        undo();
      } else if (key === 'y' || (key === 'z' && event.shiftKey)) {
        event.preventDefault();
        redo();
      }
      return;
    }
    if (editable || event.altKey || event.metaKey) return;
    if (event.key === 'Escape') {
      if (gestureActive()) {
        draftRef.current = null;
        moveRef.current = null;
        scheduleDraw();
      } else if (selectedRef.current) {
        setSelectedId(null);
      }
      return;
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      if (selectedRef.current) {
        event.preventDefault();
        removeSelected();
      }
      return;
    }
    if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      zoomStep('in');
      return;
    }
    if (event.key === '-') {
      event.preventDefault();
      zoomStep('out');
      return;
    }
    if (event.key === '0') {
      event.preventDefault();
      applyZoom(DEFAULT_ZOOM);
      return;
    }
    const next = keyToTool[key];
    if (next && key.length === 1 && !event.repeat) {
      event.preventDefault();
      chooseTool(next);
    }
  };
  useEffect(() => {
    const listener = (event: KeyboardEvent) => keyHandler.current(event);
    document.addEventListener('keydown', listener);
    return () => document.removeEventListener('keydown', listener);
  }, []);

  // Focus trap sencillo dentro del diálogo.
  const onRootKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const root = rootRef.current;
    if (event.key !== 'Tab' || !root || !root.contains(event.target as Node)) return;
    const items = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(el => el.offsetParent !== null);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  // ---- Guardar ----
  const handleSave = async () => {
    if (saving || !image) return;
    const shapes = shapesRef.current;
    if (shapes.length === 0) {
      onSave({ dataUrl: original, shapes: [] });
      return;
    }
    setSaving(true);
    setSaveError(false);
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    try {
      const dataUrl = flattenToDataUrl(image, shapes);
      if (dataUrl.length > OBSERVATION_LIMITS.screenshot || !dataUrl.startsWith('data:image/jpeg')) throw new Error('invalid-export');
      onSave({ dataUrl, shapes });
    } catch {
      setSaveError(true);
      setSaving(false);
    }
  };

  const dirty = history.present !== initialRef.current;
  const blurMode = tool === 'blur' || tool === 'cover';
  const cursor = tool !== 'select' ? 'crosshair' : hoverShape ? 'move' : panning ? 'grabbing' : 'grab';
  const scale = image && display ? display.w / image.naturalWidth : 1;

  const cancelButton = (
    <Button disabled={saving} onClick={dirty ? undefined : onCancel}>
      {te.cancel}
    </Button>
  );

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label={te.dialogLabel}
      onKeyDown={onRootKeyDown}
      className="fixed inset-0 z-50 flex flex-col bg-white"
    >
      <div
        ref={toolbarRef}
        className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-slate-200 bg-white px-3 py-2"
      >
        <div role="group" aria-label={te.toolsLabel} className="flex flex-wrap items-center gap-1">
          {tools.map(({ tool: id, key }) => {
            const Icon = TOOL_ICONS[id];
            const active = tool === id;
            const name = te.tools[id];
            return (
              <Tooltip key={id} title={`${name} (${key})`}>
                <Button
                  type={active ? 'primary' : 'default'}
                  aria-pressed={active}
                  aria-label={name}
                  icon={<Icon size={16} aria-hidden fill={id === 'cover' ? 'currentColor' : 'none'} />}
                  disabled={saving}
                  onClick={() => chooseTool(id)}
                />
              </Tooltip>
            );
          })}
        </div>
        <span aria-hidden className="hidden h-6 w-px bg-slate-200 sm:block" />
        <div role="group" aria-label={te.colorLabel} className="flex items-center gap-1.5">
          {COLORS.map(item => {
            const active = color === item.value;
            const name = te.colors[item.id];
            return (
              <Tooltip key={item.id} title={name}>
                <button
                  type="button"
                  aria-label={name}
                  aria-pressed={active}
                  disabled={blurMode || saving}
                  onClick={() => applyStyle({ color: item.value })}
                  style={{ backgroundColor: item.value }}
                  className={`h-6 w-6 cursor-pointer rounded-full border border-slate-300 outline-offset-2 focus-visible:outline-2 focus-visible:outline-[#17b6d3] disabled:cursor-not-allowed disabled:opacity-40 ${
                    active ? 'ring-2 ring-[#123f68] ring-offset-2' : ''
                  }`}
                />
              </Tooltip>
            );
          })}
        </div>
        <div role="group" aria-label={te.sizeLabel} className="flex items-center gap-1">
          {SIZES.map((item, index) => {
            const active = size === item;
            return (
              <Tooltip key={item} title={te.sizes[item]}>
                <Button
                  size="small"
                  type={active ? 'primary' : 'default'}
                  aria-pressed={active}
                  aria-label={te.sizes[item]}
                  disabled={blurMode || saving}
                  onClick={() => applyStyle({ size: item })}
                  icon={<span aria-hidden className="inline-block rounded-full bg-current" style={{ width: 4 + index * 3, height: 4 + index * 3 }} />}
                />
              </Tooltip>
            );
          })}
        </div>
        <span aria-hidden className="hidden h-6 w-px bg-slate-200 sm:block" />
        <div role="group" aria-label={te.historyLabel} className="flex items-center gap-1">
          <Tooltip title={`${te.undo} (Ctrl+Z)`}>
            <Button aria-label={te.undo} icon={<Undo2 size={16} aria-hidden />} disabled={saving || history.past.length === 0} onClick={undo} />
          </Tooltip>
          <Tooltip title={`${te.redo} (Ctrl+Y)`}>
            <Button aria-label={te.redo} icon={<Redo2 size={16} aria-hidden />} disabled={saving || history.future.length === 0} onClick={redo} />
          </Tooltip>
          <Tooltip title={`${te.delete} (Supr)`}>
            <Button aria-label={te.delete} icon={<Trash2 size={16} aria-hidden />} disabled={saving || !selectedId} onClick={removeSelected} />
          </Tooltip>
          <Tooltip title={te.clearAll}>
            <Button aria-label={te.clearAll} icon={<Eraser size={16} aria-hidden />} disabled={saving || history.present.length === 0} onClick={clearAll} />
          </Tooltip>
        </div>
        <span aria-hidden className="hidden h-6 w-px bg-slate-200 sm:block" />
        <div role="group" aria-label={te.zoomLabel} className="flex items-center gap-1">
          <Tooltip title={`${te.zoomOut} (-)`}>
            <Button
              aria-label={te.zoomOut}
              icon={<ZoomOut size={16} aria-hidden />}
              disabled={saving || !image || zoom <= ZOOM_LEVELS[0]}
              onClick={() => zoomStep('out')}
            />
          </Tooltip>
          <Tooltip title={`${te.fitWidth} (0)`}>
            <Button
              aria-label={`${te.fitWidth} (${Math.round(zoom * 100)}%)`}
              disabled={saving || !image}
              onClick={() => applyZoom(DEFAULT_ZOOM)}
              className="min-w-14 px-2 tabular-nums"
            >
              {Math.round(zoom * 100)}%
            </Button>
          </Tooltip>
          <Tooltip title={`${te.zoomIn} (+)`}>
            <Button
              aria-label={te.zoomIn}
              icon={<ZoomIn size={16} aria-hidden />}
              disabled={saving || !image || zoom >= ZOOM_LEVELS[ZOOM_LEVELS.length - 1]}
              onClick={() => zoomStep('in')}
            />
          </Tooltip>
        </div>
      </div>

      <div ref={stageRef} className="flex min-h-0 flex-1 overflow-auto bg-slate-100 [scrollbar-gutter:stable]">
        {loadError ? (
          <p role="alert" className="m-0 text-sm text-red-700">
            {te.loadError}
          </p>
        ) : !image ? (
          <p role="status" className="m-0 text-sm text-slate-500">
            {te.loading}
          </p>
        ) : (
          <div className="m-auto shrink-0" style={{ padding: STAGE_PADDING }}>
          <div className="relative shrink-0" style={{ width: display?.w, height: display?.h }}>
            <canvas
              ref={canvasRef}
              role="img"
              aria-label={te.canvasLabel}
              width={image.naturalWidth}
              height={image.naturalHeight}
              className="block rounded bg-white shadow"
              style={{ width: '100%', height: '100%', touchAction: 'none', cursor }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerCancel}
            />
            {textEdit && (
              <input
                ref={textInputRef}
                type="text"
                value={textEdit.value}
                maxLength={MAX_TEXT_LENGTH}
                aria-label={te.textLabel}
                placeholder={te.textPlaceholder}
                onChange={event => setTextEdit({ ...textEdit, value: event.target.value })}
                onKeyDown={event => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    closeText(true);
                  } else if (event.key === 'Escape') {
                    event.preventDefault();
                    event.stopPropagation();
                    closeText(false);
                  }
                }}
                onBlur={() => closeText(true)}
                className="absolute m-0 border-0 bg-white/30 p-0 outline-2 outline-dashed outline-[#17b6d3]"
                style={{
                  left: textEdit.x * scale,
                  top: textEdit.y * scale,
                  height: fontSize(size, image.naturalWidth) * TEXT_LINE_HEIGHT * scale,
                  width: `max(${Math.round(fontSize(size, image.naturalWidth) * 6 * scale)}px, ${textEdit.value.length + 1}ch)`,
                  maxWidth: `calc(100% - ${textEdit.x * scale}px)`,
                  font: textFont(size, image.naturalWidth).replace(/\d+px/, `${fontSize(size, image.naturalWidth) * scale}px`),
                  lineHeight: TEXT_LINE_HEIGHT,
                  color,
                  textShadow: color.toLowerCase() === '#ffffff' ? '0 0 2px #0f172a, 0 0 2px #0f172a' : '0 0 2px #fff, 0 0 2px #fff',
                }}
              />
            )}
          </div>
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-slate-200 bg-white px-3 py-2">
        <div role="alert">
          {saveError && <p className="m-0 mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">{te.saveError}</p>}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p className="m-0 min-w-0 flex-1 text-xs text-slate-600">{te.help[tool]}</p>
          <div className="flex shrink-0 items-center gap-2">
            {dirty && !saving ? (
              <Popconfirm
                title={te.discardTitle}
                description={te.discardBody}
                okText={te.discardOk}
                cancelText={te.discardKeep}
                okButtonProps={{ danger: true }}
                onConfirm={onCancel}
              >
                {cancelButton}
              </Popconfirm>
            ) : (
              cancelButton
            )}
            <Button type="primary" loading={saving} disabled={!image} onClick={() => void handleSave()}>
              {saving ? te.saving : te.save}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
