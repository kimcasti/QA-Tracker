import './support/spanishI18n';
import assert from 'node:assert/strict';
import test from 'node:test';
import i18n from '../src/i18n/i18n';
import { ALL_PRODUCT_GUIDES } from '../src/components/guides/registry';
import { buildProjectSetupChecklist } from '../src/components/guides/projectSetupChecklist';
import { buildModuleDeletionDescription } from '../src/modules/settings/utils/moduleDeletion';
import { buildExploratoryJiraComment, parseIssueInput, pdfLine, setPdfLine } from '../src/modules/jira/utils/exploratoryJiraComment';

const nonEmpty = { hasContext: false, sprintCount: 0, moduleCount: 0, roleCount: 0, functionalityCount: 0 };

async function inLanguage<T>(lng: 'es' | 'en', run: () => T): Promise<T> {
  await i18n.changeLanguage(lng);
  try {
    return run();
  } finally {
    await i18n.changeLanguage('es');
  }
}

test('las guías de Configuración tienen texto real en es y en (no la clave)', async () => {
  for (const lng of ['es', 'en'] as const) {
    await inLanguage(lng, () => {
      for (const guide of ALL_PRODUCT_GUIDES) {
        // La guía de propuestas pertenece a otra zona y puede seguir con texto fijo.
        const texts = [guide.title, guide.label, ...guide.steps.flatMap(step => [step.title, step.body, ...(step.items ?? [])])];
        for (const text of texts) assert.ok(text.trim() && !/^settings\.guides\./.test(text), `${lng} ${guide.id}: ${text}`);
      }
    });
  }
});

test('el idioma activo cambia los textos de la guía sin recrearla', async () => {
  const guide = ALL_PRODUCT_GUIDES.find(item => item.id === 'config-sprints')!;
  assert.equal(guide.title, 'Sprints del proyecto');
  assert.equal(await inLanguage('en', () => guide.title), 'Project sprints');
});

test('la lista de primeros pasos y el aviso de borrar módulo siguen el idioma', async () => {
  assert.equal(buildProjectSetupChecklist(nonEmpty).items[0].label, 'Contexto del proyecto');
  assert.equal(await inLanguage('en', () => buildProjectSetupChecklist(nonEmpty).items[0].label), 'Project context');
  assert.equal(
    await inLanguage('en', () => buildModuleDeletionDescription(1)),
    '1 functionality will be left without a module. The functionality is not deleted.',
  );
  assert.equal(
    await inLanguage('en', () => buildModuleDeletionDescription(3)),
    '3 functionalities will be left without a module. The functionalities are not deleted.',
  );
});

test('el comentario para Jira sale en el idioma de la interfaz y la línea del PDF se reconoce en cualquiera', async () => {
  const testRun: any = {
    id: 'r1', title: 'Altas', tester: 'Ana', environment: 'QA', sprint: 'S7', status: 'Borrador', results: [],
    exploratoryNotebook: { schemaVersion: 1, revision: 1, state: 'completed', functionalityStates: {}, notes: [], conclusionsHtml: '' },
  };
  const english = await inLanguage('en', () => buildExploratoryJiraComment({ testRun, functionalities: [], withPdf: true }));
  assert.match(english, /^Exploration: Altas\nTester: Ana · Environment: QA · Sprint: S7 · Status: /);
  assert.ok(english.endsWith('Full PDF in the ticket attachments.'));
  assert.equal(await inLanguage('en', () => setPdfLine(english, false)).then(text => text.endsWith('attachments.')), false);
  // Un comentario armado en español se limpia aunque la interfaz ya esté en inglés.
  const spanish = buildExploratoryJiraComment({ testRun, functionalities: [], withPdf: true });
  assert.ok(spanish.endsWith(pdfLine()));
  assert.equal(await inLanguage('en', () => setPdfLine(spanish, false).includes('PDF completo')), false);
  assert.equal(await inLanguage('en', () => parseIssueInput('hola', null).error), 'Enter the ticket key, such as LPAS-123, or paste its link.');
});
