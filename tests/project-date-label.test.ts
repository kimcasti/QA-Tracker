import './support/spanishI18n';
import test from 'node:test';
import assert from 'node:assert/strict';
import dayjs from 'dayjs';
import { projectDateLabel } from '../src/modules/projects/utils/projectDateLabel';

const fmt = (value: string) => dayjs(value).format('DD MMM YYYY');

test('projectDateLabel: fecha de inicio valida', () => {
  const result = projectDateLabel({ applicationCreatedAt: '2026-03-02', createdAt: '2026-06-01' });
  assert.equal(result?.label, `Inicio de desarrollo ${fmt('2026-03-02')}`);
  assert.equal(result?.title, 'Fecha en que empezó el desarrollo de la aplicación');
});

test('projectDateLabel: sin inicio usa createdAt', () => {
  const result = projectDateLabel({ createdAt: '2026-06-01' });
  assert.equal(result?.label, `Registrado ${fmt('2026-06-01')}`);
  assert.match(result?.title ?? '', /inicio de desarrollo/);
});

test('projectDateLabel: inicio invalido cae a createdAt', () => {
  for (const applicationCreatedAt of ['', 'no-es-fecha']) {
    const result = projectDateLabel({ applicationCreatedAt, createdAt: '2026-06-01' });
    assert.equal(result?.label, `Registrado ${fmt('2026-06-01')}`);
  }
});

test('projectDateLabel: sin fechas validas devuelve null', () => {
  assert.equal(projectDateLabel({ applicationCreatedAt: 'no-es-fecha', createdAt: '' }), null);
  assert.equal(projectDateLabel({ createdAt: '' }), null);
});
