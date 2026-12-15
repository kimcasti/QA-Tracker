import React from 'react';
import type { SvgNode } from './sketchSvg';

// Atributos SVG en kebab-case -> propiedades de React. Sin dangerouslySetInnerHTML: el árbol se
// recorre con createElement, así que ningún texto del servidor se interpreta como marcado.
const toReactProp = (name: string) => name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());

function renderNode(node: SvgNode, key?: number): React.ReactNode {
  const props: Record<string, unknown> = { key };
  for (const [name, value] of Object.entries(node.attrs)) props[toReactProp(name)] = value;
  const children = (node.children ?? []).map((child, i) => (typeof child === 'string' ? child : renderNode(child, i)));
  return React.createElement(node.tag, props, ...children);
}

type Props = { node: SvgNode; label?: string; className?: string };

export function SketchSvgView({ node, label, className }: Props) {
  const attrs: Record<string, string | number> = { ...node.attrs };
  // Escala al ancho del contenedor; el viewBox conserva la proporción.
  const { width: _width, height: _height, ...rest } = attrs;
  const scaled: SvgNode = { ...node, attrs: { ...rest } };
  const element = renderNode(scaled) as React.ReactElement<Record<string, unknown>>;
  return React.cloneElement(element, {
    className,
    role: 'img',
    ...(label ? { 'aria-label': label } : {}),
    style: { width: '100%', height: 'auto', display: 'block' },
  });
}
