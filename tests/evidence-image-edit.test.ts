import assert from 'node:assert/strict';
import { test } from 'node:test';
import { history, undo } from '@tiptap/pm/history';
import { Schema } from '@tiptap/pm/model';
import { EditorState } from '@tiptap/pm/state';
import {
  EDIT_IMAGE_MAX_BYTES,
  ImageDownloadError,
  dataUrlToFile,
  fetchImageAsDataUrl,
  hasImageChanged,
  prepareEditedImage,
  replaceImageSrc,
} from '../src/utils/evidenceImageEdit';

const PNG = 'data:image/png;base64,aGVsbG8=';
const JPG = 'data:image/jpeg;base64,aGVsbG8=';

const schema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: { group: 'block', content: 'text*', toDOM: () => ['p', 0] },
    image: { group: 'block', atom: true, attrs: { src: {}, alt: { default: null } }, toDOM: node => ['img', node.attrs] },
    text: {},
  },
});

function stateWith(...srcs: string[]) {
  const doc = schema.node('doc', null, [
    schema.node('paragraph', null, [schema.text('Nota')]),
    ...srcs.map(src => schema.node('image', { src, alt: 'a' })),
  ]);
  return EditorState.create({ doc, plugins: [history()] });
}

function imagePositions(state: EditorState) {
  const found: number[] = [];
  state.doc.descendants((node, pos) => { if (node.type.name === 'image') found.push(pos); });
  return found;
}

const srcs = (state: EditorState) => imagePositions(state).map(pos => state.doc.nodeAt(pos)!.attrs.src);

test('replaceImageSrc changes only the image at the given position, even with identical images', () => {
  const state = stateWith(PNG, PNG, PNG);
  const [, second] = imagePositions(state);
  const tr = replaceImageSrc(state, second, PNG, JPG)!;
  assert.ok(tr);
  const next = state.apply(tr);
  assert.deepEqual(srcs(next), [PNG, JPG, PNG]);
  assert.equal(next.doc.nodeAt(second)!.attrs.alt, 'a');
  assert.equal(next.doc.childCount, state.doc.childCount);
});

test('replaceImageSrc refuses stale positions or sources', () => {
  const state = stateWith(PNG);
  const [pos] = imagePositions(state);
  assert.equal(replaceImageSrc(state, 0, PNG, JPG), null);
  assert.equal(replaceImageSrc(state, pos, 'otra', JPG), null);
  assert.equal(replaceImageSrc(state, 9999, PNG, JPG), null);
  assert.equal(replaceImageSrc(state, -1, PNG, JPG), null);
});

test('replaceImageSrc is one undo step', () => {
  const state = stateWith(PNG, PNG);
  const [first] = imagePositions(state);
  const next = state.apply(replaceImageSrc(state, first, PNG, JPG)!);
  let restored = next;
  undo(next, tr => { restored = next.apply(tr); });
  assert.deepEqual(srcs(restored), [PNG, PNG]);
});

test('hasImageChanged and prepareEditedImage skip the pipeline without marks', async () => {
  assert.equal(hasImageChanged({ shapes: [] }), false);
  assert.equal(hasImageChanged({ shapes: [{}] }), true);
  let calls = 0;
  const resolve = async () => { calls += 1; return 'x'; };
  assert.equal(await prepareEditedImage({ dataUrl: JPG, shapes: [] }, resolve), null);
  assert.equal(calls, 0);
  assert.equal(await prepareEditedImage({ dataUrl: JPG, shapes: [{}] }, async file => `${file.type}:${file.size}`), 'image/jpeg:5');
});

test('prepareEditedImage propagates pipeline failures and rejects invalid data URLs', async () => {
  await assert.rejects(prepareEditedImage({ dataUrl: JPG, shapes: [{}] }, async () => { throw new Error('upload'); }), /upload/);
  await assert.rejects(prepareEditedImage({ dataUrl: 'nope', shapes: [{}] }, async () => 'x'), ImageDownloadError);
});

test('dataUrlToFile validates the data URL', async () => {
  const file = dataUrlToFile(PNG, 'a.png');
  assert.equal(file.type, 'image/png');
  assert.equal(file.name, 'a.png');
  assert.equal(await file.text(), 'hello');
  for (const bad of ['', 'data:text/html;base64,aGVsbG8=', 'data:image/svg+xml;base64,aGVsbG8=', 'data:image/png;utf8,abc', 'https://x/y.png', 'data:image/png;base64,@@@']) {
    assert.throws(() => dataUrlToFile(bad), (error: unknown) => error instanceof ImageDownloadError && error.code === 'INVALID_DATA_URL', bad);
  }
});

const respond = (body: string | Uint8Array, init: ResponseInit & { type?: string } = {}) => async () =>
  new Response(body as BodyInit, { status: 200, headers: { 'content-type': init.type ?? 'image/png' }, ...init });
const base = 'https://app.example.com/';

test('fetchImageAsDataUrl returns data URLs untouched and converts remote images with credentials omitted', async () => {
  assert.equal(await fetchImageAsDataUrl(PNG, { baseUrl: base }), PNG);
  let init: RequestInit | undefined;
  const result = await fetchImageAsDataUrl('https://res.cloudinary.com/x/a.png', {
    baseUrl: base,
    fetchImpl: async (_url, options) => { init = options; return respond('hello')(); },
  });
  assert.equal(result, PNG);
  assert.equal(init?.credentials, 'omit');
  assert.equal(await fetchImageAsDataUrl('/uploads/a.png', { baseUrl: base, fetchImpl: respond('hello') }), PNG);
});

test('fetchImageAsDataUrl fails safely', async () => {
  const code = (src: string, fetchImpl?: Parameters<typeof fetchImageAsDataUrl>[1] extends infer O ? (O extends { fetchImpl?: infer F } ? F : never) : never) =>
    fetchImageAsDataUrl(src, { baseUrl: base, fetchImpl }).then(() => 'ok', (error: ImageDownloadError) => error.code);
  assert.equal(await code('data:text/html;base64,aGVsbG8='), 'INVALID_DATA_URL');
  assert.equal(await code('javascript:alert(1)'), 'UNSUPPORTED_URL');
  assert.equal(await code('blob:https://app.example.com/1'), 'UNSUPPORTED_URL');
  assert.equal(await code('http://other.example.com/a.png', respond('x')), 'UNSUPPORTED_URL');
  assert.equal(await code('https://cdn.example.com/a.png', async () => { throw new TypeError('CORS'); }), 'NETWORK');
  assert.equal(await code('https://cdn.example.com/a.png', respond('x', { status: 404 })), 'HTTP');
  assert.equal(await code('https://cdn.example.com/a.png', respond('<html>', { type: 'text/html' })), 'NOT_IMAGE');
  assert.equal(await code('https://cdn.example.com/a.svg', respond('<svg/>', { type: 'image/svg+xml' })), 'NOT_IMAGE');
});

test('fetchImageAsDataUrl enforces the 4 MB limit by header and by size', async () => {
  assert.equal(EDIT_IMAGE_MAX_BYTES, 4 * 1024 * 1024);
  const big = new Uint8Array(EDIT_IMAGE_MAX_BYTES + 1);
  const code = (fetchImpl: () => Promise<Response>) =>
    fetchImageAsDataUrl('https://cdn.example.com/a.png', { baseUrl: base, fetchImpl }).then(() => 'ok', (error: ImageDownloadError) => error.code);
  assert.equal(await code(respond(big)), 'TOO_LARGE');
  assert.equal(await code(async () => new Response('x', { headers: { 'content-type': 'image/png', 'content-length': String(big.length) } })), 'TOO_LARGE');
  const exact = new Uint8Array(EDIT_IMAGE_MAX_BYTES);
  assert.match(await fetchImageAsDataUrl('https://cdn.example.com/a.png', { baseUrl: base, fetchImpl: respond(exact) }), /^data:image\/png;base64,/);
});
