import './support/spanishI18n';
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DESIGN_LIBRARY_ICONS } from '../src/components/about/designLibraryIcons';
import { DesignLibraryIcon } from '../src/components/about/DesignLibraryIcon';
import { DESIGN_SYSTEM_OPTIONS } from '../src/services/designSystem';

const render = (props: React.ComponentProps<typeof DesignLibraryIcon>) => renderToStaticMarkup(React.createElement(DesignLibraryIcon, props));

test('los logotipos de las librerías tienen trazo y color de marca válidos', () => {
  const entries = Object.entries(DESIGN_LIBRARY_ICONS);
  assert.deepEqual(entries.map(([key]) => key).sort(), ['antd', 'chakra', 'mui']);
  for (const [key, { path, color }] of entries) {
    assert.ok(path.length > 50 && path.startsWith('M'), `${key}: path`);
    assert.match(color, /^#[0-9A-F]{6}$/i, `${key}: color`);
  }
});

test('toda librería con logotipo de DESIGN_SYSTEM_OPTIONS tiene su entrada de icono', () => {
  const withLogo = DESIGN_SYSTEM_OPTIONS.map(option => option.value).filter(value => value !== 'none' && value !== 'custom');
  assert.deepEqual([...withLogo].sort(), Object.keys(DESIGN_LIBRARY_ICONS).sort(), 'añadir una librería exige añadir su icono en designLibraryIcons.ts');
});

test('DesignLibraryIcon pinta un svg decorativo con el color de marca y el tamaño pedido', () => {
  for (const library of ['antd', 'mui', 'chakra'] as const) {
    const html = render({ library });
    assert.match(html, /^<svg /);
    assert.match(html, /aria-hidden="true"/);
    assert.match(html, /focusable="false"/);
    assert.match(html, /viewBox="0 0 24 24"/);
    assert.match(html, /width="16" height="16"/);
    assert.ok(html.includes(`fill="${DESIGN_LIBRARY_ICONS[library].color}"`), library);
    assert.ok(html.includes(`d="${DESIGN_LIBRARY_ICONS[library].path}"`), library);
    assert.doesNotMatch(html, /<title|aria-label|role=/);
  }
  assert.match(render({ library: 'antd', size: 14 }), /width="14" height="14"/);
});

test('DesignLibraryIcon: sin librería no pinta nada y «Otra» pinta un icono neutro', () => {
  for (const library of [null, undefined, 'none' as const]) assert.equal(render({ library }), '');
  const custom = render({ library: 'custom' });
  assert.match(custom, /aria-hidden="true"/);
  assert.match(custom, /text-qa-secondary/);
  assert.doesNotMatch(custom, /fill="#/);
});
