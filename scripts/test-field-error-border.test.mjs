// Offline regression: el borde de error/advertencia de Ant Design no debe quedar tapado por index.css.
// Usa el CSS REAL compilado (dist/assets/index-*.css, tras `npm run build`) y el antdTheme real.
// Sin servidor, base de datos ni red: toda petición que no sea la página se aborta.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium } from '@playwright/test';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
const scratch = process.env.QA_SECURITY_SCRATCH;
assert.ok(scratch && !resolve(scratch).startsWith(resolve('.')), 'External QA_SECURITY_SCRATCH required');
await mkdir(scratch, { recursive: true });

// CSS compilado de la app. QA_BORDER_CSS permite comparar con otro CSS (p. ej. el anterior al cambio).
let cssPath = process.env.QA_BORDER_CSS;
if (!cssPath) {
  const assets = resolve('dist/assets');
  const file = (await readdir(assets).catch(() => [])).find(f => /^index-.*\.css$/.test(f));
  assert.ok(file, 'Falta dist/assets/index-*.css: ejecuta `npm run build` antes');
  cssPath = join(assets, file);
}
const appCss = await readFile(cssPath, 'utf8');
const label = process.env.QA_BORDER_LABEL || 'actual';

const result = await build({ stdin: { contents: `
import React from 'react'; import {createRoot} from 'react-dom/client'; import {flushSync} from 'react-dom';
import {ConfigProvider,Input,Select,DatePicker,InputNumber,Form,Card,Button,theme} from 'antd';
import {antdTheme} from './src/theme/antdTheme'; import {applyQaCssVariables} from './src/theme/palette';
applyQaCssVariables();
const {RangePicker}=DatePicker;
const mergedTheme={...antdTheme,algorithm:theme.defaultAlgorithm};
const controls=(st,disabled)=>({
 input:<Input status={st} disabled={disabled}/>,
 prefix:<Input prefix="@" status={st} disabled={disabled}/>,
 suffix:<Input suffix="#" status={st} disabled={disabled}/>,
 allowClear:<Input allowClear defaultValue="texto" status={st} disabled={disabled}/>,
 addon:<Input addonBefore="https://" status={st} disabled={disabled}/>,
 password:<Input.Password status={st} disabled={disabled}/>,
 search:<Input.Search status={st} disabled={disabled}/>,
 searchEnter:<Input.Search enterButton="Buscar" status={st} disabled={disabled}/>,
 textarea:<Input.TextArea status={st} disabled={disabled}/>,
 textareaClear:<Input.TextArea allowClear showCount status={st} disabled={disabled}/>,
 select:<Select style={{width:220}} status={st} disabled={disabled}/>,
 selectMulti:<Select mode="multiple" style={{width:220}} status={st} disabled={disabled}/>,
 date:<DatePicker status={st} disabled={disabled}/>,
 range:<RangePicker status={st} disabled={disabled}/>,
 number:<InputNumber status={st} disabled={disabled}/>,
 numberPrefix:<InputNumber prefix="$" status={st} disabled={disabled}/>,
});
const root=createRoot(document.getElementById('root')); let key=0;
const render=el=>flushSync(()=>root.render(<ConfigProvider theme={mergedTheme}>{el}</ConfigProvider>));
window.mountMatrix=(st,disabled)=>render(<div key={++key} style={{padding:16,display:'grid',gap:8,width:360}}>
 {Object.entries(controls(st,disabled)).map(([k,v])=><div key={k} data-k={k}>{v}</div>)}
 <div data-k="card"><Card size="small">Tarjeta</Card></div>
 <div data-k="button"><Button disabled={disabled}>Botón</Button></div>
</div>);
window.mountGallery=()=>render(<div key={++key} style={{padding:16,display:'grid',gridTemplateColumns:'110px repeat(3,300px)',gap:'6px 12px',alignItems:'center',background:'#fff'}}>
 <b/><b>Error</b><b>Advertencia</b><b>Normal</b>
 {Object.keys(controls()).map(k=><React.Fragment key={k}><span style={{fontSize:12}}>{k}</span>
  {['error','warning',undefined].map(s=><div key={String(s)} data-g={k+'-'+s}>{controls(s,false)[k]}</div>)}</React.Fragment>)}
</div>);
let formApi;
const Demo=()=>{const [f]=Form.useForm(); formApi=f; return <Form form={f} layout="vertical" style={{width:360,padding:16}}>
 <Form.Item name="nombre" label="Nombre" rules={[{required:true,message:'Obligatorio'}]}><Input/></Form.Item>
 <Form.Item name="clave" label="Clave" rules={[{required:true,message:'Obligatorio'}]}><Input.Password/></Form.Item>
 <Form.Item name="notas" label="Notas" rules={[{required:true,message:'Obligatorio'}]}><Input.TextArea/></Form.Item>
 <Form.Item name="tipo" label="Tipo" rules={[{required:true,message:'Obligatorio'}]}><Select options={[{value:'a',label:'A'}]}/></Form.Item>
 <Form.Item name="fecha" label="Fecha" rules={[{required:true,message:'Obligatorio'}]}><DatePicker/></Form.Item>
 <Form.Item name="cantidad" label="Cantidad" rules={[{required:true,message:'Obligatorio'}]}><InputNumber/></Form.Item>
</Form>;};
window.mountForm=()=>render(<Demo key={++key}/>);
window.validate=()=>formApi.validateFields().then(()=>true,()=>false);
window.fillForm=async()=>{formApi.setFieldsValue({nombre:'x',clave:'y',notas:'z',tipo:'a',fecha:(await import('dayjs')).default(),cantidad:3});return formApi.validateFields().then(()=>true,()=>false);};
`, resolveDir: process.cwd(), loader: 'tsx' },
alias: { '@rc-component/motion': resolve('node_modules/@rc-component/motion/es/index.js') },
bundle: true, write: false, platform: 'browser', format: 'iife', jsx: 'automatic', logLevel: 'silent' });
const script = result.outputFiles[0].text;

// Los colores esperados se leen del tema real (antdTheme.ts -> palette.ts) sin cargar TS en Node.
const themeSrc = await readFile('src/theme/antdTheme.ts', 'utf8');
const paletteSrc = await readFile('src/theme/palette.ts', 'utf8');
const tokenRef = name => themeSrc.match(new RegExp(name + ':\\s*qaPalette\\.([\\w.]+)'))?.[1];
const paletteValue = path => {
  const leaf = path.split('.').pop();
  return paletteSrc.match(new RegExp(leaf + ":\\s*'(#[0-9a-fA-F]{6})'"))?.[1];
};
const toRgb = hex => `rgb(${[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
const ERROR = toRgb(paletteValue(tokenRef('colorError')));
const WARNING = toRgb(paletteValue(tokenRef('colorWarning')));
const GRAY = toRgb(paletteValue(tokenRef('colorBorder')));
assert.equal(ERROR, 'rgb(226, 90, 95)'); assert.equal(WARNING, 'rgb(243, 163, 34)'); assert.equal(GRAY, 'rgb(217, 229, 239)');

// Elemento que realmente pinta el borde en Ant Design 6.3 (comprobado en el DOM).
const PAINTER = {
  input: '.ant-input', prefix: '.ant-input-affix-wrapper', suffix: '.ant-input-affix-wrapper', allowClear: '.ant-input-affix-wrapper',
  addon: '.ant-input-group .ant-input', password: '.ant-input-affix-wrapper', search: '.ant-input-search .ant-input', searchEnter: '.ant-input-search .ant-input',
  textarea: 'textarea.ant-input', textareaClear: '.ant-input-affix-wrapper', select: '.ant-select', selectMulti: '.ant-select',
  date: '.ant-picker', range: '.ant-picker', number: '.ant-input-number', numberPrefix: '.ant-input-number', card: '.ant-card', button: '.ant-btn',
};
const isReddish = c => { const [r, g, b] = c.match(/\d+/g).map(Number); return r > g + 40 && r > b + 40; };
const isAmberish = c => { const [r, g, b] = c.match(/\d+/g).map(Number); return r > b + 60 && r > g - 10; };

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1000, height: 1100 } });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.route('**/*', route => route.request().isNavigationRequest()
  ? route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><style>' + appCss + '</style><div id="root"></div>' })
  : route.abort());
// El CSS de la app va primero en <head>; Ant Design inyecta sus estilos después, en ejecución (como en la app real).
await page.goto('https://field-border.invalid/');
await page.addScriptTag({ content: script });
await page.addStyleTag({ content: '*,*::before,*::after{transition:none!important;animation:none!important}' });

const color = async sel => page.evaluate(s => getComputedStyle(document.querySelector(s)).borderTopColor, sel);
const measure = async (k, state) => {
  const wrap = `[data-k="${k}"] `;
  const sel = wrap + PAINTER[k];
  await page.mouse.move(0, 0);
  await page.evaluate(() => document.activeElement?.blur());
  if (state === 'hover') await page.hover(sel);
  if (state === 'focus') await page.focus(wrap + (k === 'button' ? 'button' : k.startsWith('textarea') ? 'textarea' : 'input'));
  const c = await color(sel);
  await page.mouse.move(0, 0);
  await page.keyboard.press('Escape'); // cierra el panel de Select/DatePicker
  await page.evaluate(() => document.activeElement?.blur());
  return c;
};

const dump = {};
const keys = Object.keys(PAINTER);
for (const [status, disabled] of [[undefined, false], ['error', false], ['warning', false], [undefined, true]]) {
  await page.evaluate(([s, d]) => window.mountMatrix(s, d), [status, disabled]);
  const tag = disabled ? 'disabled' : String(status);
  for (const k of keys) {
    for (const state of (disabled ? ['normal', 'hover'] : ['normal', 'hover', 'focus'])) {
      if (state === 'focus' && k === 'card') continue;
      dump[`${k}|${tag}|${state}`] = await measure(k, state);
    }
  }
}
await writeFile(join(scratch, `borde-dump-${label}.json`), JSON.stringify(dump, null, 1));

// 1) error y advertencia: color de Ant Design en normal, hover y foco; nunca el gris del borde por defecto.
const fields = keys.filter(k => k !== 'card' && k !== 'button');
const failures = [];
const check = (name, ok) => { if (!ok) failures.push(name + ' -> ' + dump[name]); };
for (const k of fields) {
  check(`${k}|error|normal`, dump[`${k}|error|normal`] === ERROR);
  check(`${k}|error|hover`, dump[`${k}|error|hover`] !== GRAY && isReddish(dump[`${k}|error|hover`]));
  check(`${k}|error|focus`, dump[`${k}|error|focus`] === ERROR);
  check(`${k}|warning|normal`, dump[`${k}|warning|normal`] === WARNING);
  check(`${k}|warning|hover`, dump[`${k}|warning|hover`] !== GRAY && isAmberish(dump[`${k}|warning|hover`]));
  check(`${k}|warning|focus`, dump[`${k}|warning|focus`] === WARNING);
}
// 2) Estado normal: sigue gris (la regla no se ha debilitado para el resto de campos).
for (const k of [...fields, 'card', 'button']) check(`${k}|undefined|normal`, dump[`${k}|undefined|normal`] === GRAY);
assert.deepEqual(failures, [], 'Bordes de estado incorrectos:\n' + failures.join('\n'));

// 3) Capturas.
await page.evaluate(() => window.mountGallery());
await page.mouse.move(0, 0);
await page.screenshot({ path: join(scratch, 'borde-error-controles.png'), fullPage: true });

// 4) Form.Item obligatorio: rojo al fallar la validación y gris al corregir.
const formBorders = () => page.evaluate(() => {
  const pick = { nombre: '.ant-input', clave: '.ant-input-affix-wrapper', notas: 'textarea', tipo: '.ant-select', fecha: '.ant-picker', cantidad: '.ant-input-number' };
  return Object.fromEntries(Object.entries(pick).map(([n, s]) => [n, getComputedStyle(document.querySelector(`#root .ant-form-item:has(#nombre)`)
    ? document.querySelector(`.ant-form-item:has([id="${n}"]) ${s}`) : document.body).borderTopColor]));
});
await page.evaluate(() => window.mountForm());
assert.equal(await page.evaluate(() => window.validate()), false);
await page.waitForSelector('.ant-form-item-explain-error');
const invalid = await formBorders();
await page.mouse.move(0, 0);
await page.screenshot({ path: join(scratch, 'borde-error-form-item.png'), fullPage: true });
for (const [n, c] of Object.entries(invalid)) assert.equal(c, ERROR, `Form.Item ${n} inválido debe ser rojo`);
assert.equal(await page.evaluate(() => window.fillForm()), true);
await page.waitForFunction(() => !document.querySelector('.ant-form-item-explain-error'));
const valid = await formBorders();
for (const [n, c] of Object.entries(valid)) assert.equal(c, GRAY, `Form.Item ${n} corregido debe volver al gris`);

assert.deepEqual(errors, [], 'Errores de página');
await browser.close();
console.log(`test-field-error-border OK (${label}, ${Object.keys(dump).length} medidas, css ${cssPath})`);
