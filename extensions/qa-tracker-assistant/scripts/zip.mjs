// Escritor ZIP mínimo (sin dependencias): cabeceras locales + directorio central + EOCD estándar, sin ZIP64.
// Entradas ordenadas, fecha fija (reproducible), deflate o, si no comprime, stored.
import {crc32,deflateRawSync} from 'node:zlib';

const DOS_TIME = 0;                 // 00:00:00
const DOS_DATE = (0 << 9) | (1 << 5) | 1; // 1980-01-01
const UTF8_FLAG = 0x0800;

/** @param {{name:string,data:Uint8Array}[]} files nombres con "/" y sin "./", "/" inicial ni "..". */
export function createZip(files) {
  const entries = [...files].sort((a, b) => Buffer.compare(Buffer.from(a.name, 'utf8'), Buffer.from(b.name, 'utf8')));
  const seen = new Set();
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const {name, data} of entries) {
    if (!name || name.includes('\\') || name.startsWith('/') || name.startsWith('./') || name.endsWith('/') ||
        name.split('/').some(part => part === '' || part === '.' || part === '..') || /^[A-Za-z]:/.test(name)) {
      throw new Error('Nombre de entrada no válido para el ZIP: ' + name);
    }
    if (seen.has(name)) throw new Error('Entrada duplicada en el ZIP: ' + name);
    seen.add(name);
    const raw = Buffer.from(data);
    if (raw.length > 0xfffffffe) throw new Error('Archivo demasiado grande para un ZIP sin ZIP64: ' + name);
    const deflated = deflateRawSync(raw, {level: 9});
    const useDeflate = deflated.length < raw.length;
    const body = useDeflate ? deflated : raw;
    const method = useDeflate ? 8 : 0;
    const nameBytes = Buffer.from(name, 'utf8');
    const crc = crc32(raw);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);          // versión necesaria
    local.writeUInt16LE(UTF8_FLAG, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(DOS_TIME, 10);
    local.writeUInt16LE(DOS_DATE, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    local.writeUInt16LE(0, 28);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);        // versión con la que se creó
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(UTF8_FLAG, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(DOS_TIME, 12);
    central.writeUInt16LE(DOS_DATE, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    // extra, comentario, disco, atributos internos y externos: 0
    central.writeUInt32LE(offset, 42);

    locals.push(local, nameBytes, body);
    centrals.push(central, nameBytes);
    offset += local.length + nameBytes.length + body.length;
  }
  if (entries.length > 0xfffe || offset > 0xfffffffe) throw new Error('El ZIP necesitaría ZIP64.');
  const centralBuffer = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuffer.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralBuffer, eocd]);
}
