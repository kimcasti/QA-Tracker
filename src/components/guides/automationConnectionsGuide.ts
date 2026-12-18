import type { ProductGuide } from './guides';

/** Guía de «Conexiones de automatización». */
export const automationConnectionsGuide: ProductGuide = {
  id: 'conexiones-automatizacion',
  version: 1,
  pose: 'ninja',
  title: 'Conexiones de automatización',
  label: 'Guía de Conexiones de automatización',
  steps: [
    {
      id: 'que-es',
      title: 'Qué es una conexión',
      body: 'QA Tracker no ejecuta pruebas por sí mismo: recibe resultados de tu carpeta de pruebas Playwright. Una conexión autoriza a ese script a publicar resultados en un proyecto durante 90 días.',
    },
    {
      id: 'terminal',
      title: '1. Empieza en tu terminal',
      body: 'En la carpeta de pruebas ejecuta «npm run qa:connect». La terminal muestra un código de 16 caracteres y un enlace; la solicitud vence en 10 minutos.',
    },
    {
      id: 'autorizar',
      title: '2. Autoriza aquí',
      body: 'Abre el enlace o escribe el código en «Código mostrado en tu terminal». Elige el proyecto que recibirá los resultados, marca «Inicié esta conexión y el código coincide con mi terminal.» y pulsa «Autorizar conexión».',
      items: ['La conexión queda ligada al proyecto elegido, aunque después cambies de proyecto en QA Tracker.'],
    },
    {
      id: 'terminal-2',
      title: '3. Vuelve a la terminal',
      body: 'La terminal confirma la conexión y guarda la credencial fuera de tu repositorio. QA Tracker nunca te muestra la credencial.',
    },
    {
      id: 'activas',
      title: 'Mis conexiones activas',
      body: 'Ahí ves cada conexión con su nombre, el proyecto («nombre · clave») y «Vence:» con su fecha. Con «Revocar» la cancelas cuando quieras; el script necesitará una nueva autorización.',
    },
    {
      id: 'despues',
      title: 'Qué pasa después',
      body: 'Para usar «Ejecutar automatizados» en una ejecución de pruebas, primero deja el ejecutor activo: en la carpeta conectada ejecuta «npm run qa:runner» y no cierres la terminal. Sin ejecutor verás «No hay ejecutores conectados». Los resultados se publican en esa ejecución, junto a los casos manuales, y el vínculo con cada caso se hace por su Referencia.',
      items: ['Sin ejecutor también puedes importar un archivo JSON de resultados: en la ejecución, «Gestionar» > «Importar automatización».'],
    },
  ],
};
