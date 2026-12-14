import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  page.on('pageerror', error => console.error('Voice harness:', error.message));
  await page.addInitScript(() => {
    const browser = window as any;
    browser.SpeechRecognition = undefined;
    browser.webkitSpeechRecognition = undefined;
    if (location.search.includes('unsupported')) return;
    browser.recognitions = [];
    class MockRecognition {
      onresult: any;
      onerror: any;
      onend: any;
      onstart: any;
      onsoundstart: any;
      onspeechstart: any;
      resultCallback: any;
      aborted = false;
      stopped = false;
      start() {
        this.resultCallback = this.onresult;
        browser.recognitions.push(this);
        if (!browser.skipOnStart) this.onstart?.();
      }
      stop() { this.stopped = true; }
      abort() { this.aborted = true; }
      emit(results: { text: string; final: boolean }[]) {
        this.resultCallback({ resultIndex: 0, results: results.map(result => ({
          isFinal: result.final, 0: { transcript: result.text },
        })) });
      }
    }
    browser.webkitSpeechRecognition = MockRecognition;
  });
  await page.route('**/__voice-dictation*', route => route.fulfill({
    contentType: 'text/html',
    body: `<html><body><div id="root"></div><script type="module">
      import RefreshRuntime from '/@react-refresh';
      RefreshRuntime.injectIntoGlobalHook(window);
      window.$RefreshReg$ = () => {};
      window.$RefreshSig$ = () => type => type;
      window.__vite_plugin_react_preamble_installed__ = true;
      const { React, createRoot, Form } = await import('/tests/e2e/support/browserRuntime.ts');
      const { default: Evidence } = await import('/src/components/EvidenceRichEditor.tsx');
      const { default: Basic } = await import('/src/components/BasicRichTextEditor.tsx');
      const { default: TextArea } = await import('/src/components/VoiceTextArea.tsx');
      await import('/src/index.css');
      const h = React.createElement;
      function Harness() {
        const [disabled, setDisabled] = React.useState(false);
        const [hidden, setHidden] = React.useState(false);
        const [mounted, setMounted] = React.useState(true);
        const [record, setRecord] = React.useState('one');
        const [value, setValue] = React.useState('<p>Inicio final</p><ul><li><p>Lista</p></li></ul><img src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=">');
        const [inline, setInline] = React.useState('<p>Nota widget</p>');
        const [attach, setAttach] = React.useState(false);
        const [head, setHead] = React.useState('<p>Cabecera</p>');
        const [extras, setExtras] = React.useState('<p>Con extras</p>');
        const [basic, setBasic] = React.useState('<p>Nota</p>');
        const [plain, setPlain] = React.useState('ABC DEF');
        window.controls = { setAttach, setDisabled, setHidden, setMounted, setRecord, setPlain, setValue };
        return h('div', { style: { maxWidth: 640 } },
          mounted && h('div', { style: { display: hidden ? 'none' : undefined } },
            h('section', { 'data-testid': 'evidence' }, h(Evidence, { value, onChange: setValue, disabled, voiceSessionKey: record })),
            h('section', { 'data-testid': 'inline' }, h('div', { 'data-testid': 'inline-box' },
              h(Evidence, { value: inline, onChange: setInline, disabled, voiceSessionKey: 'inline',
                showMarkers: false, showImageUpload: false, showFormatting: false, dictationPlacement: 'inline' }))),
            h('section', { 'data-testid': 'header' },
              h(Evidence, { value: head, onChange: setHead, disabled, voiceSessionKey: 'header',
                showMarkers: false, showImageUpload: false, showFormatting: false, dictationPlacement: 'header',
                headerLabel: h('span', { 'data-testid': 'header-label' }, 'Cuéntanos un poco más'),
                inlineActions: h('button', { type: 'button', 'data-testid': 'header-action' }, 'Cámara') })),
            h('section', { 'data-testid': 'extras' },
              h(Evidence, { value: extras, onChange: setExtras, disabled, voiceSessionKey: 'extras',
                showMarkers: false, showImageUpload: false, showFormatting: false, dictationPlacement: 'inline',
                inlineActions: h('button', { type: 'button', 'data-testid': 'extra-action' }, 'Cámara'),
                inlineAttachment: attach ? h('div', { 'data-testid': 'extra-attachment', style: { height: '100%' } }, 'Adjunto') : null,
                inlineStatus: h('p', { 'data-testid': 'extra-status' }, 'Estado') })),
            h('section', { 'data-testid': 'basic' }, h(Basic, { value: basic, onChange: setBasic, disabled, voiceSessionKey: record })),
            h('section', { 'data-testid': 'plain' }, h(TextArea, { value: plain, onChange: e => setPlain(e.target.value), disabled, voiceSessionKey: record })),
            h('section', { 'data-testid': 'uncontrolled' }, h(TextArea, { defaultValue: 'Libre' })),
            h(Form, { initialValues: { note: 'Base' }, disabled, onValuesChange: (_, values) => { window.formValues = values; } },
              h('section', { 'data-testid': 'form' }, h(Form.Item, { name: 'note' }, h(TextArea, { maxLength: 12, showCount: true })))),
            h('section', { 'data-testid': 'readonly' }, h(TextArea, { value: 'Solo lectura', readOnly: true }))),
          h('output', { 'data-testid': 'html' }, value),
          h('output', { 'data-testid': 'plain-value' }, plain));
      }
      createRoot(document.getElementById('root')).render(h(Harness));
    </script></body></html>`,
  }));
});

async function emit(page: import('@playwright/test').Page, results: { text: string; final: boolean }[], index = 0) {
  await page.evaluate(({ results, index }) => (window as any).recognitions[index].emit(results), { results, index });
}

test('dictates at selection end, preserves HTML and deduplicates final results', async ({ page }) => {
  await page.goto('/__voice-dictation');
  const field = page.getByTestId('evidence');
  const editor = field.locator('.ProseMirror');
  await editor.click();
  await page.evaluate(() => {
    const text = document.querySelector('[data-testid=evidence] .ProseMirror p')!.firstChild!;
    const range = document.createRange();
    range.setStart(text, 0); range.setEnd(text, 6);
    const selection = window.getSelection()!;
    selection.removeAllRanges(); selection.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
  });
  await field.getByRole('button', { name: 'Iniciar dictado' }).click();
  await emit(page, [{ text: 'provisional', final: false }]);
  await expect(field.getByRole('status')).toContainText('provisional');
  await expect(editor).not.toContainText('provisional');
  await emit(page, [{ text: 'dictado <b>literal</b>', final: true }]);
  await emit(page, [{ text: 'dictado <b>literal</b>', final: true }]);
  await expect(editor.locator('p').first()).toHaveText('Inicio dictado <b>literal</b> final');
  await expect(editor.locator('img')).toHaveCount(1);
  await expect(editor.locator('ul li')).toHaveCount(1);
  await expect(page.getByTestId('html')).toContainText('&lt;b&gt;literal&lt;/b&gt;');
  await field.getByRole('button', { name: 'Detener dictado' }).click();
  await emit(page, [{ text: 'dictado <b>literal</b>', final: true }, { text: 'último', final: true }]);
  await page.evaluate(() => (window as any).recognitions[0].onend());
  await expect(editor).toContainText('último');
  await editor.press('Control+z');
  await expect(editor).not.toContainText('último');
});

test('inline dictation without formatting shows one mic inside the editor box and inserts text', async ({ page }) => {
  await page.goto('/__voice-dictation');
  const field = page.getByTestId('inline');
  await expect(field.getByRole('button', { name: 'Negrita' })).toHaveCount(0);
  await expect(field.getByRole('button', { name: 'Checklist' })).toHaveCount(0);
  const mic = field.getByRole('button', { name: 'Iniciar dictado' });
  await expect(mic).toHaveCount(1);
  const editor = field.locator('.ProseMirror');
  const box = await editor.evaluate(element => {
    const rect = element.closest('.rounded-xl')!.getBoundingClientRect();
    return { top: rect.top, right: rect.right, bottom: rect.bottom };
  });
  const micBox = (await mic.boundingBox())!;
  expect(micBox.y).toBeGreaterThan(box.top);
  expect(micBox.y + micBox.height).toBeLessThanOrEqual(box.bottom);
  expect(micBox.x + micBox.width).toBeLessThanOrEqual(box.right);
  expect(await editor.evaluate((element, button) => element.closest('.rounded-xl')!.contains(button), await mic.elementHandle())).toBe(true);
  await mic.click();
  await emit(page, [{ text: 'desde el widget', final: true }]);
  await expect(editor).toContainText('Nota widget desde el widget');
});

test('inlineAttachment toggles a vertical splitter keeping text, history and dictation; inlineStatus always renders', async ({ page }) => {
  await page.goto('/__voice-dictation');
  const field = page.getByTestId('extras');
  const mic = field.getByRole('button', { name: 'Iniciar dictado' });
  const editor = field.locator('.ProseMirror');
  const action = field.getByTestId('extra-action');
  const box = field.locator('.rounded-xl').first();
  await expect(mic).toHaveCount(1);
  await expect(action).toHaveCount(1);
  await expect(field.locator('.ant-splitter')).toHaveCount(0);
  await expect(field.getByTestId('extra-status')).toHaveCount(1);
  await expect(page.getByTestId('inline').getByTestId('extra-action')).toHaveCount(0);
  await expect(page.getByTestId('inline').getByTestId('extra-status')).toHaveCount(0);
  await expect(page.getByTestId('inline').locator('.ant-splitter')).toHaveCount(0);

  await editor.click();
  await editor.press('Control+End');
  await page.keyboard.type(' escrito');
  await expect(editor).toContainText('Con extras escrito');
  await mic.click();
  const stop = field.getByRole('button', { name: 'Detener dictado' });
  await page.evaluate(() => (window as any).controls.setAttach(true));
  await expect(field.locator('.ant-splitter')).toHaveCount(1);
  await expect(field.locator('.ant-splitter-panel')).toHaveCount(2);
  await expect(field.locator('.ant-splitter-panel').nth(0).locator('.ProseMirror')).toHaveCount(1);
  await expect(field.locator('.ant-splitter-panel').nth(1).getByTestId('extra-attachment')).toHaveCount(1);
  await expect(editor).toContainText('Con extras escrito');
  await expect(field.getByTestId('extra-status')).toHaveCount(1);
  await expect(stop).toHaveCount(1);
  // El cambio de modo no remonta el micrófono: el dictado en curso sigue y no se aborta.
  expect(await page.evaluate(() => (window as any).recognitions[0].aborted)).toBe(false);
  await emit(page, [{ text: 'hablado', final: true }]);
  await expect(editor).toContainText('Con extras escrito hablado');
  const [a, m, t, e] = await Promise.all([action.boundingBox(), stop.boundingBox(),
    field.getByTestId('extra-attachment').boundingBox(), editor.boundingBox()]);
  expect(a!.x + a!.width).toBeLessThanOrEqual(m!.x);
  expect(t!.y).toBeGreaterThanOrEqual(e!.y + e!.height - 1);
  const boxRect = (await box.boundingBox())!;
  expect(m!.y).toBeGreaterThan(t!.y + t!.height - 1);
  expect(m!.y + m!.height).toBeLessThanOrEqual(boxRect.y + boxRect.height);

  await page.evaluate(() => (window as any).controls.setAttach(false));
  await expect(field.locator('.ant-splitter')).toHaveCount(0);
  await expect(editor).toContainText('Con extras escrito hablado');
  await editor.click();
  await editor.press('Control+z');
  await expect(editor).not.toContainText('hablado');
});

test('header placement puts the mic after the label, outside the box, with no footer row', async ({ page }) => {
  await page.goto('/__voice-dictation');
  const field = page.getByTestId('header');
  const mic = field.getByRole('button', { name: 'Iniciar dictado' });
  await expect(mic).toHaveCount(1);
  const box = field.locator('.rounded-xl').first();
  await expect(box.getByRole('button')).toHaveCount(0);
  await expect(box.getByTestId('header-action')).toHaveCount(0);
  const [l, m, a, b] = await Promise.all([field.getByTestId('header-label').boundingBox(), mic.boundingBox(),
    field.getByTestId('header-action').boundingBox(), box.boundingBox()]);
  expect(m!.x).toBeGreaterThanOrEqual(l!.x + l!.width);
  expect(a!.x).toBeGreaterThanOrEqual(m!.x + m!.width);
  expect(Math.abs((m!.y + m!.height / 2) - (l!.y + l!.height / 2))).toBeLessThan(10);
  expect(m!.y + m!.height).toBeLessThanOrEqual(b!.y + 1);
  await mic.click();
  await emit(page, [{ text: 'desde la cabecera', final: true }]);
  await expect(field.locator('.ProseMirror')).toContainText('Cabecera desde la cabecera');
});

test('controlled textarea inserts after selection and updates its value', async ({ page }) => {
  await page.goto('/__voice-dictation');
  const field = page.getByTestId('plain');
  await field.locator('textarea').focus();
  await field.locator('textarea').evaluate(element => {
    (element as HTMLTextAreaElement).setSelectionRange(0, 3);
    element.dispatchEvent(new Event('select', { bubbles: true }));
  });
  await field.getByRole('button', { name: 'Iniciar dictado' }).click();
  await emit(page, [{ text: 'voz', final: true }]);
  await expect(field.locator('textarea')).toHaveValue('ABC voz DEF');
  await expect(page.getByTestId('plain-value')).toHaveText('ABC voz DEF');
});

test('Ant Design Form receives dictation and respects maxLength', async ({ page }) => {
  await page.goto('/__voice-dictation');
  const field = page.getByTestId('form');
  await field.getByRole('button', { name: 'Iniciar dictado' }).click();
  await emit(page, [{ text: 'texto demasiado largo', final: true }]);
  await expect(field.locator('textarea')).toHaveValue('Base texto d');
  await expect.poll(() => page.evaluate(() => (window as any).formValues?.note)).toBe('Base texto d');
  await expect(page.getByTestId('readonly').getByRole('button')).toHaveCount(0);
});

test('switching fields cancels previous speech and discards late results', async ({ page }) => {
  await page.goto('/__voice-dictation');
  await page.getByTestId('basic').getByRole('button', { name: 'Iniciar dictado' }).click();
  await page.getByTestId('plain').getByRole('button', { name: 'Iniciar dictado' }).click();
  await emit(page, [{ text: 'resultado viejo', final: true }]);
  await emit(page, [{ text: 'nuevo', final: true }], 1);
  await expect(page.getByTestId('basic').locator('.ProseMirror')).toHaveText('Nota');
  await expect(page.getByTestId('plain').locator('textarea')).toHaveValue('ABC DEF nuevo');
  await expect.poll(() => page.evaluate(() => (window as any).recognitions[0].aborted)).toBe(true);
});

for (const action of ['setHidden', 'setDisabled', 'setMounted', 'setRecord', 'setValue']) {
  test(`cancels when ${action} changes and ignores late results`, async ({ page }) => {
    await page.goto('/__voice-dictation');
    await page.getByTestId('evidence').getByRole('button', { name: 'Iniciar dictado' }).click();
    await page.evaluate(action => {
      (window as any).controls[action](action === 'setMounted' ? false : action === 'setRecord'
        ? 'two' : action === 'setValue' ? '<p>Otro registro</p>' : true);
    }, action);
    await expect.poll(() => page.evaluate(() => (window as any).recognitions[0].aborted)).toBe(true);
    await emit(page, [{ text: 'tardío', final: true }]);
    await expect(page.getByTestId('html')).not.toContainText('tardío');
  });
}

test('permission error is actionable and can be retried', async ({ page }) => {
  await page.goto('/__voice-dictation');
  const field = page.getByTestId('plain');
  await field.getByRole('button', { name: 'Iniciar dictado' }).click();
  await page.evaluate(() => (window as any).recognitions[0].onerror({ error: 'not-allowed' }));
  await expect(field.getByRole('alert')).toContainText('Permiso denegado');
  await field.getByRole('button', { name: 'Iniciar dictado' }).click();
  await expect(field.getByRole('alert')).toHaveCount(0);
  await emit(page, [{ text: 'sesión anterior', final: true }]);
  await emit(page, [{ text: 'reintento', final: true }], 1);
  await expect(field.locator('textarea')).toHaveValue('ABC DEF reintento');
});

test('appends speech after a final image when the editor has no saved cursor', async ({ page }) => {
  await page.goto('/__voice-dictation');
  const field = page.getByTestId('evidence');
  await field.getByRole('button', { name: 'Iniciar dictado' }).click();
  await emit(page, [{ text: 'Después de la imagen', final: true }]);
  await expect(field.locator('.ProseMirror > :last-child')).toHaveText('Después de la imagen');
  await emit(page, [{ text: 'Después de la imagen', final: true }, { text: 'continúa', final: true }]);
  await expect(field.locator('.ProseMirror > :last-child')).toHaveText('Después de la imagen continúa');
  await expect(field.locator('.ProseMirror img')).toHaveCount(1);
});

test('uncontrolled textarea keeps speech across chunks and inherited disabled Form prevents dictation', async ({ page }) => {
  await page.goto('/__voice-dictation');
  const field = page.getByTestId('uncontrolled');
  await field.getByRole('button', { name: 'Iniciar dictado' }).click();
  await emit(page, [{ text: 'uno', final: true }]);
  await emit(page, [{ text: 'uno', final: true }, { text: 'dos', final: true }]);
  await expect(field.locator('textarea')).toHaveValue('Libre uno dos');
  await page.getByTestId('form').getByRole('button', { name: 'Iniciar dictado' }).click();
  await page.evaluate(() => (window as any).controls.setDisabled(true));
  await expect(page.getByTestId('form').getByRole('button')).toHaveCount(0);
  await emit(page, [{ text: 'tardío', final: true }], 1);
  await expect(page.getByTestId('form').locator('textarea')).toHaveValue('Base');
});

test('external textarea changes cancel speech and reset insertion position', async ({ page }) => {
  await page.goto('/__voice-dictation');
  const field = page.getByTestId('plain');
  await field.getByRole('button', { name: 'Iniciar dictado' }).click();
  await page.evaluate(() => (window as any).controls.setPlain('Otro texto'));
  await expect.poll(() => page.evaluate(() => (window as any).recognitions[0].aborted)).toBe(true);
  await emit(page, [{ text: 'tardío', final: true }]);
  await expect(field.locator('textarea')).toHaveValue('Otro texto');
  await field.getByRole('button', { name: 'Iniciar dictado' }).click();
  await emit(page, [{ text: 'nuevo', final: true }], 1);
  await expect(field.locator('textarea')).toHaveValue('Otro texto nuevo');
});

const NO_TEXT = 'No llegó texto del dictado. Comprueba que el micrófono correcto esté seleccionado y sin silenciar e inténtalo de nuevo.';
const HEARD_NO_TEXT = 'Se detectó tu voz, pero el navegador no devolvió texto. Inténtalo de nuevo.';

test.describe('no-result watchdog', () => {
  test('warns and stops when nothing arrives within 15 s (onstart never fires)', async ({ page }) => {
    await page.clock.install();
    await page.goto('/__voice-dictation');
    const field = page.getByTestId('plain');
    await page.evaluate(() => { (window as any).skipOnStart = true; });
    await field.getByRole('button', { name: 'Iniciar dictado' }).click();
    await page.clock.runFor(14000);
    await expect(field.getByRole('alert')).toHaveCount(0);
    await page.clock.runFor(1500);
    await expect(field.getByRole('alert')).toHaveText(NO_TEXT);
    await expect(field.getByRole('button', { name: 'Iniciar dictado' })).toBeVisible();
    expect(await page.evaluate(() => (window as any).recognitions[0].aborted)).toBe(true);
  });

  test('says the voice was detected when sound started but no text came', async ({ page }) => {
    await page.clock.install();
    await page.goto('/__voice-dictation');
    const field = page.getByTestId('plain');
    await field.getByRole('button', { name: 'Iniciar dictado' }).click();
    await page.evaluate(() => (window as any).recognitions[0].onsoundstart());
    await page.clock.runFor(15500);
    await expect(field.getByRole('alert')).toHaveText(HEARD_NO_TEXT);
    await expect(field.getByRole('button', { name: 'Iniciar dictado' })).toBeVisible();
    expect(await page.evaluate(() => (window as any).recognitions[0].aborted)).toBe(true);
  });

  test.describe('Microsoft Edge', () => {
    test.use({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36 Edg/159.0.0.0' });
    test('mentions Edge and Chrome', async ({ page }) => {
      await page.clock.install();
      await page.goto('/__voice-dictation');
      const field = page.getByTestId('plain');
      await field.getByRole('button', { name: 'Iniciar dictado' }).click();
      await page.clock.runFor(15500);
      await expect(field.getByRole('alert')).toContainText('Microsoft Edge');
      await expect(field.getByRole('alert')).toContainText('Google Chrome');
    });
    test('network error gets the Edge hint', async ({ page }) => {
      await page.goto('/__voice-dictation');
      const field = page.getByTestId('plain');
      await field.getByRole('button', { name: 'Iniciar dictado' }).click();
      await page.evaluate(() => (window as any).recognitions[0].onerror({ error: 'network' }));
      await expect(field.getByRole('alert')).toContainText('Falló la conexión');
      await expect(field.getByRole('alert')).toContainText('prueba con Google Chrome');
    });
  });

  test('stops watching once a result arrives (long pauses are fine)', async ({ page }) => {
    await page.clock.install();
    await page.goto('/__voice-dictation');
    const field = page.getByTestId('plain');
    await field.getByRole('button', { name: 'Iniciar dictado' }).click();
    await page.clock.runFor(5000);
    await emit(page, [{ text: 'hola', final: false }]);
    await page.clock.runFor(40000);
    await expect(field.getByRole('alert')).toHaveCount(0);
    await expect(field.getByRole('button', { name: 'Detener dictado' })).toBeVisible();
    expect(await page.evaluate(() => (window as any).recognitions[0].aborted)).toBe(false);
  });

  test('stopping before the deadline never shows the no-text warning', async ({ page }) => {
    await page.clock.install();
    await page.goto('/__voice-dictation');
    const field = page.getByTestId('plain');
    await field.getByRole('button', { name: 'Iniciar dictado' }).click();
    await page.clock.runFor(5000);
    await field.getByRole('button', { name: 'Detener dictado' }).click();
    await page.evaluate(() => (window as any).recognitions[0].onend());
    await page.clock.runFor(30000);
    await expect(field.getByRole('alert')).toHaveCount(0);
  });

  test('cancelling (disable) before the deadline never shows the warning', async ({ page }) => {
    await page.clock.install();
    await page.goto('/__voice-dictation');
    await page.getByTestId('plain').getByRole('button', { name: 'Iniciar dictado' }).click();
    await page.clock.runFor(5000);
    await page.evaluate(() => (window as any).controls.setRecord('other'));
    await page.clock.runFor(30000);
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
});

test('unsupported browsers keep manual editing available', async ({ page }) => {
  await page.goto('/__voice-dictation?unsupported');
  const field = page.getByTestId('plain');
  await expect(field.getByRole('button', { name: 'Iniciar dictado' })).toBeDisabled();
  await field.locator('textarea').fill('Escritura manual');
  await expect(page.getByTestId('plain-value')).toHaveText('Escritura manual');
});
