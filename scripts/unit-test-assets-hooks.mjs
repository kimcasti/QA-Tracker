// Los componentes importan imágenes (Vite devuelve su URL). En Node las resolvemos a una cadena
// con la ruta del archivo para que las pruebas de renderizado puedan importar esos componentes.
export async function load(url, context, nextLoad) {
  if (/\.(webp|png|jpe?g|gif|svg)$/i.test(new URL(url).pathname)) {
    return { format: 'module', shortCircuit: true, source: `export default ${JSON.stringify(new URL(url).pathname)};` };
  }
  return nextLoad(url, context);
}
