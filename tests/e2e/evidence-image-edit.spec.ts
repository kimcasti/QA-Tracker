import { expect, test, type Page } from '@playwright/test';

// Real EvidenceRichEditor inside an Ant Design Modal, mounted through Vite without login or execution records.
const SHOTS = process.env.QA_SHOTS_DIR;
const REMOTE = 'https://res.cloudinary.com/demo/image/upload/original.png';
const EDITED = 'https://res.cloudinary.com/demo/image/upload/edited.png';
const DIALOG = 'Editar captura de pantalla';

async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

async function pngBytes(page: Page) {
  return page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 240; canvas.height = 140;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#dbeafe'; context.fillRect(0, 0, 240, 140);
    context.fillStyle = '#93c5fd'; context.fillRect(10, 10, 100, 40);
    return canvas.toDataURL('image/png').split(',')[1];
  });
}

test.beforeEach(async ({ page }) => {
  page.on('pageerror', error => console.error('Image edit harness:', error.message));
  // Safety net: no test may reach the real Cloudinary. Tests that need it register their own
  // mock afterwards (in Playwright the most recently registered route takes priority).
  await page.route('https://api.cloudinary.com/**', route => route.abort());
  await page.route('**/__evidence-image-edit*', route => route.fulfill({
    contentType: 'text/html',
    body: `<html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head>
      <body><div id="root"></div>
      <script type="module">
        import RefreshRuntime from '/@react-refresh';
        RefreshRuntime.injectIntoGlobalHook(window);
        window.$RefreshReg$ = () => {};
        window.$RefreshSig$ = () => type => type;
        window.__vite_plugin_react_preamble_installed__ = true;
        await import('/tests/e2e/support/evidence-image-edit-harness.tsx');
      </script></body></html>`,
  }));
});

// Ant Design animates modals, tooltips and confirmations; geometry checks wait until they settle.
const settled = (page: Page) =>
  page.waitForFunction(() => document.getAnimations().every(animation => animation.playState !== 'running'));

async function open(page: Page, query = '', initialHtml = '', width = 1280) {
  await page.setViewportSize({ width, height: 850 });
  const png = await pngBytes(page);
  await page.addInitScript(({ html, data }) => {
    const url = `data:image/png;base64,${data}`;
    (window as any).__png = url;
    (window as any).__initialHtml = html.replaceAll('{PNG}', url);
  }, { html: initialHtml, data: png });
  await page.goto(`/__evidence-image-edit${query}`);
  await expect(page.locator('.ProseMirror')).toBeVisible();
  await settled(page);
}

async function pasteImage(page: Page) {
  await page.locator('.ProseMirror').click();
  await page.evaluate(async () => {
    const blob = await (await fetch((window as any).__png)).blob();
    const transfer = new DataTransfer();
    transfer.items.add(new File([blob], 'captura.png', { type: 'image/png' }));
    document.querySelector('.ProseMirror')!.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true }));
  });
  await expect(page.locator('.ProseMirror img')).toHaveCount(1);
}

const lastHtml = (page: Page) => page.evaluate(() => (window as any).__html as string | undefined);
const changes = (page: Page) => page.evaluate(() => (window as any).__changes.length as number);
const srcs = (page: Page) => page.locator('.ProseMirror img').evaluateAll(list => list.map(img => img.getAttribute('src')));
const editButtons = (page: Page) => page.getByRole('button', { name: 'Editar captura' });

async function cover(page: Page) {
  const dialog = page.getByRole('dialog', { name: DIALOG });
  await expect(dialog.getByRole('img', { name: 'Imagen que estás editando' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Tapar' }).click();
  const box = (await dialog.getByRole('img', { name: 'Imagen que estás editando' }).boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.25);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.75, { steps: 6 });
  await page.mouse.up();
  return dialog;
}

const saveButton = (page: Page) => page.getByRole('dialog', { name: DIALOG }).getByRole('button', { name: /Guardar|Guardando/ });

async function pixel(page: Page, src: string, fx: number, fy: number) {
  return page.evaluate(async ({ src: url, fx: x, fy: y }) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    return Array.from(context.getImageData(Math.floor(image.naturalWidth * x), Math.floor(image.naturalHeight * y), 1, 1).data);
  }, { src, fx, fy });
}

test('edits a pasted screenshot inside a Modal, saves it in place and undoes with Ctrl+Z', async ({ page }) => {
  await open(page);
  await pasteImage(page);
  const [before] = await srcs(page);
  expect(before).toMatch(/^data:image\/png/);
  const image = page.locator('.ProseMirror img');
  await page.locator('.ProseMirror p').first().click();
  await page.mouse.move(5, 5);
  await shot(page, 'a1-reposo');
  const action = editButtons(page);
  await expect(action).toHaveCount(1);
  await expect(action).toHaveCSS('opacity', '0');
  await image.hover();
  await expect(action).toHaveCSS('opacity', '1');
  await shot(page, 'a2-hover');
  await image.click({ position: { x: 20, y: 100 } });
  await page.mouse.move(5, 5);
  await expect(page.locator('.qa-evidence-image.ProseMirror-selectednode')).toHaveCount(1);
  await expect(action).toHaveCSS('opacity', '1');
  await shot(page, 'a3-seleccionada');

  await action.click();
  const dialog = await cover(page);
  await shot(page, 'a4-editor-abierto');
  await expect(page.getByRole('dialog', { name: 'Evidencia de ejecución' })).toBeVisible();
  await saveButton(page).click();
  await expect(dialog).toHaveCount(0);

  const [after] = await srcs(page);
  expect(after).toMatch(/^data:image\/jpeg/);
  expect(after).not.toBe(before);
  const [r, g, b] = await pixel(page, after!, 0.5, 0.5);
  expect(Math.max(r, g, b)).toBeLessThan(60);
  const html = (await lastHtml(page))!;
  expect(html.match(/<img /g)).toHaveLength(1);
  expect(html).not.toContain('qa-evidence-image');
  expect(html).not.toContain('button');
  await expect(page.getByRole('dialog', { name: 'Evidencia de ejecución' })).toBeVisible();
  await expect(editButtons(page)).toBeFocused();
  await shot(page, 'a5-guardada');

  await page.locator('.ProseMirror').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await srcs(page))[0]).toBe(before);
  expect(((await lastHtml(page))!.match(/<img /g) || [])).toHaveLength(1);
});

test('cancel and save without marks leave the note untouched', async ({ page }) => {
  await open(page);
  await pasteImage(page);
  const baseline = await changes(page);
  const [before] = await srcs(page);

  await page.locator('.ProseMirror img').hover();
  await editButtons(page).click();
  const dialog = page.getByRole('dialog', { name: DIALOG });
  await expect(dialog.getByRole('img', { name: 'Imagen que estás editando' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(editButtons(page)).toBeFocused();

  await page.locator('.ProseMirror img').hover();
  await editButtons(page).click();
  await expect(dialog.getByRole('img', { name: 'Imagen que estás editando' })).toBeVisible();
  await saveButton(page).click();
  await expect(dialog).toHaveCount(0);

  expect(await changes(page)).toBe(baseline);
  expect(await srcs(page)).toEqual([before]);
});

test('with the screenshot editor open, Escape, letter shortcuts and clicks do not reach the modal or the note', async ({ page }) => {
  await open(page);
  await pasteImage(page);
  const baseline = await changes(page);
  await page.locator('.ProseMirror img').hover();
  await editButtons(page).click();
  const dialog = await cover(page);

  await page.keyboard.press('Escape');
  await page.keyboard.press('r');
  await page.keyboard.press('o');
  await page.keyboard.press('Control+Enter');
  await page.mouse.click(4, 4);
  await expect(dialog).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Evidencia de ejecución' })).toBeVisible();
  expect(await page.evaluate(() => ({ closed: (window as any).__modalClosed, saves: (window as any).__saves }))).toEqual({ closed: 0, saves: 0 });
  expect(await changes(page)).toBe(baseline);
  await expect(page.locator('.ProseMirror')).not.toContainText(/[ro]/);
  // The note behind is inert: it cannot take focus or keystrokes.
  expect(await page.evaluate(() => document.querySelector('.ProseMirror')!.closest('[inert]') !== null)).toBe(true);

  const tool = dialog.getByRole('button', { name: 'Tapar' });
  await tool.hover();
  const tooltip = page.locator('.ant-tooltip:not(.ant-tooltip-hidden)').filter({ hasText: 'Tapar (C)' });
  await expect(tooltip).toBeVisible();
  const onTop = async (selector: string) => {
    await settled(page);
    return page.evaluate(selector_ => {
    const element = document.querySelector(selector_) as HTMLElement;
    const box = element.getBoundingClientRect();
    const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    return Boolean(hit && element.contains(hit));
    }, selector);
  };
  expect(await onTop('.ant-tooltip:not(.ant-tooltip-hidden)')).toBe(true);

  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  const confirm = page.locator('.ant-popconfirm:not(.ant-popover-hidden)');
  await expect(confirm).toBeVisible();
  expect(await onTop('.ant-popconfirm:not(.ant-popover-hidden)')).toBe(true);
  await shot(page, 'c-confirmacion');
  await confirm.getByRole('button', { name: 'Seguir editando' }).click();
  await expect(dialog).toBeVisible();

  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await confirm.getByRole('button', { name: 'Descartar' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('dialog', { name: 'Evidencia de ejecución' })).toBeVisible();
  expect(await changes(page)).toBe(baseline);
  await expect(editButtons(page)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Evidencia de ejecución' })).toHaveCount(0);
});

test('with two identical images only the edited one changes', async ({ page }) => {
  await open(page, '', '<p>Nota</p><img src="{PNG}"><img src="{PNG}"><img src="{PNG}">');
  const before = await srcs(page);
  expect(new Set(before).size).toBe(1);
  await page.locator('.ProseMirror img').nth(1).hover();
  await editButtons(page).nth(1).click();
  await cover(page);
  await saveButton(page).click();
  await expect(page.getByRole('dialog', { name: DIALOG })).toHaveCount(0);
  const after = await srcs(page);
  expect(after).toHaveLength(3);
  expect(after[0]).toBe(before[0]);
  expect(after[2]).toBe(before[2]);
  expect(after[1]).toMatch(/^data:image\/jpeg/);
  expect((await lastHtml(page))!.match(/<img /g)).toHaveLength(3);
});

test('remote originals are downloaded before opening, and a failed download opens nothing', async ({ page }) => {
  const png = Buffer.from(await pngBytes(page), 'base64');
  let reachable = true;
  let requests = 0;
  await page.route(REMOTE, route => {
    requests += 1;
    return reachable
      ? route.fulfill({ contentType: 'image/png', body: png, headers: { 'access-control-allow-origin': '*' } })
      : route.abort('failed');
  });
  await open(page, '', `<img src="${REMOTE}">`);
  await expect(page.locator('.ProseMirror img')).toHaveCount(1);

  reachable = false;
  await page.locator('.ProseMirror img').hover();
  await editButtons(page).click();
  await expect(page.getByText('No se pudo abrir la imagen para editarla.')).toBeVisible();
  await expect(page.getByRole('dialog', { name: DIALOG })).toHaveCount(0);
  expect(await changes(page)).toBe(0);
  expect(await srcs(page)).toEqual([REMOTE]);
  await expect(editButtons(page)).toBeFocused();

  reachable = true;
  await page.locator('.ProseMirror img').hover();
  await editButtons(page).click();
  await cover(page);
  await saveButton(page).click();
  await expect(page.getByRole('dialog', { name: DIALOG })).toHaveCount(0);
  const [after] = await srcs(page);
  expect(after).toMatch(/^data:image\/jpeg/);
  expect(requests).toBeGreaterThan(1);
});

test.describe('with Cloudinary', () => {
  const upload = 'https://api.cloudinary.com/v1_1/demo/image/upload';

  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      (window as any).process = { env: { NODE_ENV: 'development', CLOUDINARY_CLOUD_NAME: 'demo', CLOUDINARY_UPLOAD_PRESET: 'preset' } };
    });
    const png = Buffer.from(await pngBytes(page), 'base64');
    await page.route(REMOTE, route => route.fulfill({ contentType: 'image/png', body: png, headers: { 'access-control-allow-origin': '*' } }));
  });

  test('uploads the edited image once and uses the returned URL', async ({ page }) => {
    let uploads = 0;
    await page.route(upload, async route => {
      uploads += 1;
      await new Promise(resolve => setTimeout(resolve, 600));
      await route.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ secure_url: EDITED, public_id: 'edited' }) });
    });
    await open(page, '', `<p>Nota</p><img src="${REMOTE}">`);
    await page.locator('.ProseMirror img').hover();
    await editButtons(page).click();
    await cover(page);
    await saveButton(page).dblclick();
    await expect(saveButton(page)).toContainText('Guardando');
    await expect(page.getByRole('dialog', { name: DIALOG })).toHaveCount(0);
    expect(uploads).toBe(1);
    expect(await srcs(page)).toEqual([EDITED]);
    expect((await lastHtml(page))!).toContain(`src="${EDITED}"`);
  });

  test('a failed upload keeps the note as it was and shows an error', async ({ page }) => {
    let fail = true;
    await page.route(upload, route => fail
      ? route.fulfill({ status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ error: { message: 'boom' } }) })
      : route.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ secure_url: EDITED, public_id: 'edited' }) }));
    await open(page, '', `<p>Nota</p><img src="${REMOTE}">`);
    await page.locator('.ProseMirror img').hover();
    await editButtons(page).click();
    const dialog = await cover(page);
    await saveButton(page).click();
    await expect(page.getByRole('alert').filter({ hasText: 'No se pudo guardar la imagen editada' })).toBeVisible();
    await expect(dialog).toBeVisible();
    expect(await changes(page)).toBe(0);
    expect(await srcs(page)).toEqual([REMOTE]);
    // Marks are kept: retrying works without drawing again.
    fail = false;
    await expect(saveButton(page)).toHaveText('Guardar');
    await saveButton(page).click();
    await expect(dialog).toHaveCount(0);
    expect(await srcs(page)).toEqual([EDITED]);
  });
});

test.describe('no editing action', () => {
  const html = '<p></p><img src="{PNG}">';
  const typed = async (page: Page) => {
    await page.locator('.ProseMirror').click({ position: { x: 5, y: 5 } });
    await page.keyboard.type('x');
    return (await lastHtml(page))!;
  };

  test('without the prop the action does not exist and the emitted HTML is unchanged', async ({ page }) => {
    await open(page, '?noprop', html);
    await expect(page.locator('.ProseMirror img')).toHaveCount(1);
    await expect(page.locator('.qa-evidence-image')).toHaveCount(0);
    await expect(editButtons(page)).toHaveCount(0);
    const png = await page.evaluate(() => (window as any).__png as string);
    expect(await typed(page)).toBe(`<p>x</p><img src="${png}"><p></p>`);
  });

  test('with the prop the emitted HTML for existing notes is the same', async ({ page }) => {
    await open(page, '', html);
    await expect(editButtons(page)).toHaveCount(1);
    const png = await page.evaluate(() => (window as any).__png as string);
    expect(await typed(page)).toBe(`<p>x</p><img src="${png}"><p></p>`);
  });

  test('disabled editors have no action', async ({ page }) => {
    await open(page, '?disabled', html);
    await expect(page.locator('.ProseMirror img')).toHaveCount(1);
    await expect(editButtons(page)).toHaveCount(0);
    await page.locator('.ProseMirror img').click();
    await expect(editButtons(page)).toHaveCount(0);
  });
});

test('English interface: action and dialog use English texts', async ({ page }) => {
  await open(page, '?lang=en', '<p>Note</p><img src="{PNG}">');
  await page.locator('.ProseMirror img').hover();
  await page.getByRole('button', { name: 'Edit screenshot' }).click();
  await expect(page.getByRole('dialog', { name: 'Edit screenshot' })).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Edit screenshot' }).getByRole('button', { name: 'Cover' })).toBeVisible();
});

test('opening the screenshot editor stops an active dictation', async ({ page }) => {
  await page.addInitScript(() => {
    const browser = window as any;
    browser.recognitions = [];
    browser.SpeechRecognition = undefined;
    browser.webkitSpeechRecognition = class {
      aborted = false;
      onstart: any;
      start() { browser.recognitions.push(this); this.onstart?.(); }
      stop() {}
      abort() { this.aborted = true; }
    };
  });
  await open(page, '', '<p>Nota</p><img src="{PNG}">');
  await page.getByRole('button', { name: 'Iniciar dictado' }).click();
  await expect.poll(() => page.evaluate(() => (window as any).recognitions.length)).toBe(1);
  await page.locator('.ProseMirror img').hover();
  await editButtons(page).click();
  await expect(page.getByRole('dialog', { name: DIALOG })).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as any).recognitions[0].aborted)).toBe(true);
});

test('the action is usable at 390px without horizontal overflow', async ({ page }) => {
  await open(page, '', '', 390);
  await pasteImage(page);
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  // A tap selects the image and reveals the action.
  await page.locator('.ProseMirror img').click({ position: { x: 20, y: 100 } });
  const action = editButtons(page);
  await expect(action).toHaveCSS('opacity', '1');
  const box = (await action.boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(32);
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  expect(await overflow()).toBe(true);
  await shot(page, 'h1-390-seleccionada');
  await action.click();
  const dialog = await cover(page);
  expect(await overflow()).toBe(true);
  await shot(page, 'h2-390-editor');
  await saveButton(page).click();
  await expect(dialog).toHaveCount(0);
  expect(await overflow()).toBe(true);
  await shot(page, 'h3-390-guardada');
  expect((await srcs(page))[0]).toMatch(/^data:image\/jpeg/);
});
