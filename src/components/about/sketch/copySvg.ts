/** Copia texto al portapapeles. Nunca lanza: devuelve false si no hay API o `writeText` rechaza. */
export async function copySvgText(text: string, clipboard?: Pick<Clipboard, 'writeText'>): Promise<boolean> {
  try {
    const target = clipboard ?? (typeof navigator !== 'undefined' ? navigator.clipboard : undefined);
    if (!target || typeof target.writeText !== 'function') return false;
    await target.writeText(text);
    return true;
  } catch {
    return false;
  }
}
