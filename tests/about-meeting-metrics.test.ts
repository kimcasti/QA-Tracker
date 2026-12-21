import './support/spanishI18n';
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MeetingNotesSummary } from '../src/components/about/MeetingNotesList';

// Defecto que protege: la etiqueta «Participantes» del resumen de minutas se partía o se cortaba
// cuando la columna era estrecha. Debe poder envolver (no nowrap, sin elipsis ni overflow oculto).
test('meeting PARTICIPANTES label wraps visibly inside the narrow summary instead of forcing nowrap or clipping', () => {
  const html = renderToStaticMarkup(React.createElement(MeetingNotesSummary, { notes: 4, participants: 3 }));
  assert.match(html, />Participantes</);
  assert.match(html, />Minutas</);
  assert.doesNotMatch(html, /whitespace-nowrap|truncate|text-overflow:ellipsis|overflow:hidden|display:none/);
  const label = html.match(/<dt[^>]*>Participantes<\/dt>/)?.[0] ?? '';
  assert.ok(label.length > 0, 'the label must be its own <dt> element');
  assert.match(label, /white-space:normal/);
  assert.match(label, /overflow-wrap:anywhere/);
  assert.match(label, /min-width:0/);
});

test('meeting summary keeps both figures side by side with a vertical divider and no card box', () => {
  const html = renderToStaticMarkup(React.createElement(MeetingNotesSummary, { notes: 4, participants: 3 }));
  assert.match(html, /grid-cols-2/);
  assert.match(html, /border-l border-qa-border/);
  assert.doesNotMatch(html, /shadow|rounded|gradient|dashed/);
});
