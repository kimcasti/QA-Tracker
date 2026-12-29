import { tr } from '../../../i18n/format';
import { foldImportedText } from '../../../utils/functionalityImportColumns';

type CatalogImportItem = { id: ''; projectId: string; name: string; description: '' };

type CatalogImportIO = {
  list: () => Promise<Array<{ name: string; projectId: string }>>;
  save: (item: CatalogImportItem) => Promise<unknown>;
};

/** Crea los módulos o roles que falten. Sirve para cualquiera de los dos catálogos. */
export async function syncImportedCatalog(
  projectId: string | undefined,
  requestedNames: string[],
  io: CatalogImportIO,
): Promise<{ names: Map<string, string>; createdNames: string[] }> {
  const requested = new Map<string, string>();
  for (const name of requestedNames) {
    const key = foldImportedText(name);
    if (key && !requested.has(key)) requested.set(key, name.trim());
  }
  const names = new Map<string, string>();
  const createdNames: string[] = [];
  if (requested.size === 0) return { names, createdNames };
  const fail = () => new Error(tr('planning.fn.import.catalogs.createFailed'));
  if (!projectId?.trim()) throw fail();

  const listNames = async () => {
    const byKey = new Map<string, string>();
    for (const item of await io.list()) {
      if (item.projectId !== projectId) continue;
      const key = foldImportedText(item.name);
      if (!byKey.has(key)) byKey.set(key, item.name);
    }
    return byKey;
  };

  // Se vuelve a consultar: otra persona pudo crearlo mientras se decidía.
  const current = await listNames();
  for (const [key, name] of requested) {
    if (current.has(key)) continue;
    await io.save({ id: '', projectId, name, description: '' });
    createdNames.push(name);
  }

  const verified = await listNames();
  for (const key of requested.keys()) {
    const name = verified.get(key);
    if (name === undefined) throw fail();
    names.set(key, name);
  }
  return { names, createdNames };
}
