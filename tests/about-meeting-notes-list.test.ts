import './support/spanishI18n';
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MeetingNotesList } from '../src/components/about/MeetingNotesList';
import type { MeetingNote } from '../src/types';

const makeNote = (index: number): MeetingNote =>
  ({
    id: `n${index}`,
    title: `Minuta ${index}`,
    date: '2026-03-10',
    time: '10:00',
    participants: 'Ana, Luis',
    notes: '<p>Contenido</p>',
  }) as MeetingNote;

const baseProps = {
  totalNotes: 8,
  participants: 2,
  latestDate: '2026-03-10',
  searchTerm: '',
  onSearchTermChange: () => {},
  filterDate: null,
  onFilterDateChange: () => {},
  onClearFilters: () => {},
  onEdit: () => {},
};

test('list shows six notes per page with a collapsed detail control and the edit action for editors', () => {
  const notes = Array.from({ length: 8 }, (_, index) => makeNote(index + 1));
  const html = renderToStaticMarkup(React.createElement(MeetingNotesList, { ...baseProps, notes, canEdit: true }));
  assert.equal((html.match(/aria-label="Ver detalle de la minuta"/g) || []).length, 6);
  assert.equal((html.match(/aria-label="Editar minuta"/g) || []).length, 6);
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /8 resultados/);
  assert.doesNotMatch(html, /<table|ant-table/);
});

test('viewers get no edit action and empty states keep their texts', () => {
  const viewer = renderToStaticMarkup(React.createElement(MeetingNotesList, { ...baseProps, notes: [makeNote(1)], canEdit: false }));
  assert.doesNotMatch(viewer, /Editar minuta/);
  const empty = renderToStaticMarkup(React.createElement(MeetingNotesList, { ...baseProps, notes: [], canEdit: false }));
  assert.match(empty, /No hay minutas registradas todavía\./);
  const filtered = renderToStaticMarkup(React.createElement(MeetingNotesList, { ...baseProps, notes: [], searchTerm: 'x', canEdit: false }));
  assert.match(filtered, /No encontramos minutas con esos filtros\./);
  assert.match(filtered, /Filtros aplicados/);
});
