// Genera icons/icon-{16,32,48,128}.png a partir del logo de la web (src/assets/logo.png).
//
// Uso (desde la carpeta client del repositorio):  node extensions/qa-tracker-assistant/scripts/make-icons.mjs
//
// El logo completo (emblema + texto + mucho margen blanco, 512 x 512) es ilegible a 16 o 32 px, así que se recorta al
// emblema (escudo con lupa y visto bueno) con un margen blanco pequeño y se reduce con el remuestreo del propio Chromium
// de Playwright (que ya es dependencia del proyecto): reducción por mitades, que da un resultado mucho más nítido que
// un único escalado. No hay dependencias nuevas ni red. Los PNG resultantes se versionan junto a la extensión.
import {chromium} from '@playwright/test';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';

const dir = fileURLToPath(new URL('..', import.meta.url));
const logoPath = join(dir, '../../src/assets/logo.png');
const outDir = join(dir, 'icons');
const SIZES = [16, 32, 48, 128];
// Recorte cuadrado del emblema dentro del logo de 512 x 512 (x, y, lado).
const CROP = {x: 166, y: 124, side: 176};

const browser = await chromium.launch({channel: 'chromium', headless: true});
try {
  const page = await browser.newPage();
  const logo = `data:image/png;base64,${(await readFile(logoPath)).toString('base64')}`;
  const icons = await page.evaluate(
    async ({logo, sizes, crop}) => {
      const image = new Image();
      image.src = logo;
      await image.decode();
      const make = (width, height) => {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d');
        context.imageSmoothingEnabled = true;
        context.imageSmoothingQuality = 'high';
        return [canvas, context];
      };
      // Punto de partida: el recorte a su tamaño original sobre blanco.
      let [current, context] = make(crop.side, crop.side);
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, crop.side, crop.side);
      context.drawImage(image, crop.x, crop.y, crop.side, crop.side, 0, 0, crop.side, crop.side);
      const result = {};
      for (const size of [...sizes].sort((a, b) => b - a)) {
        // Reducción por mitades hasta quedar cerca del tamaño pedido, y un último paso exacto.
        while (current.width / 2 > size) {
          const next = make(Math.round(current.width / 2), Math.round(current.width / 2));
          next[1].drawImage(current, 0, 0, next[0].width, next[0].height);
          current = next[0];
        }
        const [canvas, ctx] = make(size, size);
        ctx.drawImage(current, 0, 0, size, size);
        result[size] = canvas.toDataURL('image/png');
      }
      return result;
    },
    {logo, sizes: SIZES, crop: CROP},
  );
  await mkdir(outDir, {recursive: true});
  for (const size of SIZES) {
    const data = Buffer.from(icons[size].replace(/^data:image\/png;base64,/, ''), 'base64');
    await writeFile(join(outDir, `icon-${size}.png`), data);
    console.log(`icons/icon-${size}.png (${data.length} bytes)`);
  }
} finally {
  await browser.close();
}
