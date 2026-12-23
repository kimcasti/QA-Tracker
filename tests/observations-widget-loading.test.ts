import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import test, { mock } from 'node:test';
import {
  createLoadingWatch,
  LOADING_IMAGE,
  SLOW_LOADING_MS,
  type LoadingState,
} from '../src/modules/observations/embed/loadingWatch';
import { hostMessages } from '../src/modules/observations/embed/messages';
import { widgetMessages } from '../src/modules/observations/widget/messages';

for (const lang of ['es', 'en'] as const) {
  test(`textos del indicador de carga del cargador (${lang})`, () => {
    const texts = hostMessages(lang);
    for (const text of [texts.loading, texts.loadingSlow, texts.close]) assert.ok(text.trim());
    assert.equal(texts.loading, widgetMessages(lang).connecting);
  });
}

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('Bugito del indicador: archivo estático ligero y la misma ruta en el cargador y el formulario', () => {
  assert.equal(LOADING_IMAGE.path, '/widget/bugito-cargando-v1.webp');
  assert.ok(statSync(new URL(`../public${LOADING_IMAGE.path}`, import.meta.url)).size <= 8 * 1024);
  for (const file of ['embed/loader.ts', 'widget/WidgetApp.tsx']) {
    const source = read(`src/modules/observations/${file}`);
    assert.match(source, /LOADING_IMAGE\.path/);
    assert.ok(!source.includes('bugito-cargando'), `${file} no debe repetir la ruta`);
  }
  // El cargador va sin React: el módulo compartido no puede arrastrar dependencias.
  assert.doesNotMatch(read('src/modules/observations/embed/loadingWatch.ts'), /^\s*(import|export .* from)\b/m);
});

function withWatch(run: (watch: ReturnType<typeof createLoadingWatch>, states: LoadingState[]) => void) {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const states: LoadingState[] = [];
    run(createLoadingWatch(state => states.push(state)), states);
  } finally {
    mock.timers.reset();
  }
}

test('el indicador pasa a «tarda demasiado» a los 15 s y se oculta si el ready llega después', () => {
  withWatch((watch, states) => {
    assert.equal(SLOW_LOADING_MS, 15_000);
    watch.start();
    mock.timers.tick(SLOW_LOADING_MS - 1);
    assert.deepEqual(states, ['loading']);
    mock.timers.tick(1);
    assert.deepEqual(states, ['loading', 'slow']);
    watch.ready();
    assert.deepEqual(states, ['loading', 'slow', 'done']);
  });
});

test('un ready a tiempo cancela el aviso de demora', () => {
  withWatch((watch, states) => {
    watch.start();
    watch.ready();
    mock.timers.tick(SLOW_LOADING_MS);
    assert.deepEqual(states, ['loading', 'done']);
  });
});

test('reset descarta una carga lenta y el siguiente intento vuelve a empezar la cuenta', () => {
  withWatch((watch, states) => {
    watch.start();
    mock.timers.tick(SLOW_LOADING_MS);
    watch.reset();
    watch.start();
    mock.timers.tick(SLOW_LOADING_MS - 1);
    assert.deepEqual(states, ['loading', 'slow', 'done', 'loading']);
    mock.timers.tick(1);
    assert.equal(states.at(-1), 'slow');
  });
});

test('stop (al destruir el widget) cancela el aviso sin notificar', () => {
  withWatch((watch, states) => {
    watch.start();
    watch.stop();
    mock.timers.tick(SLOW_LOADING_MS);
    assert.deepEqual(states, ['loading']);
  });
});
