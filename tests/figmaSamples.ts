// Pantallas FICTICIAS de ejemplo: de aquí sale `figma-plugin/ejemplo-bocetos.json` y sirven de datos a las pruebas.
import type { SketchScreen } from '../src/services/sketchWireframeService';

export const EXAMPLE_PROJECT = 'Proyecto de ejemplo';

export const exampleScreens: SketchScreen[] = [
  {
    id: 'ejemplo-acceso', title: 'Acceso', module: 'Autenticación', purpose: 'Entrar con correo y contraseña',
    blocks: [
      { type: 'heading', text: 'Iniciar sesión' },
      { type: 'field', label: 'Correo', kind: 'text', required: true },
      { type: 'field', label: 'Contraseña', kind: 'text', required: true },
      { type: 'field', label: 'Recordarme en este equipo', kind: 'checkbox' },
      { type: 'buttons', items: [{ label: 'Entrar', primary: true }, { label: 'Cancelar' }] },
      { type: 'alert', text: 'Correo o contraseña incorrectos. Inténtalo de nuevo.' },
      { type: 'note', text: 'Al entrar aceptas los términos del servicio.' },
    ],
  },
  {
    id: 'ejemplo-listado', title: 'Casos de prueba', module: 'Casos', purpose: 'Buscar y revisar los casos del proyecto',
    nav: { items: ['Inicio', 'Casos de prueba', 'Ejecuciones', 'Reportes'], active: 1 },
    blocks: [
      { type: 'heading', text: 'Casos de prueba' },
      { type: 'tabs', items: ['Todos', 'Activos', 'Archivados'], active: 0 },
      { type: 'search', placeholder: 'Buscar casos' },
      { type: 'table', columns: ['Nombre', 'Módulo', 'Estado', 'Responsable'], rows: 4 },
      { type: 'buttons', items: [{ label: 'Nuevo caso', primary: true }, { label: 'Exportar' }] },
    ],
  },
  {
    id: 'ejemplo-formulario', title: 'Nueva ejecución', module: 'Ejecuciones', purpose: 'Registrar una ejecución de pruebas',
    blocks: [
      { type: 'heading', text: 'Nueva ejecución' },
      { type: 'text', lines: 3 },
      { type: 'field', label: 'Nombre', kind: 'text', required: true },
      { type: 'field', label: 'Responsable', kind: 'text' },
      { type: 'field', label: 'Módulo', kind: 'select' },
      { type: 'field', label: 'Fecha', kind: 'date' },
      { type: 'field', label: 'Descripción', kind: 'textarea' },
      { type: 'field', label: 'Evidencia', kind: 'file' },
      { type: 'field', label: 'Es regresión', kind: 'radio' },
      { type: 'list', items: ['Preparar el entorno', 'Ejecutar los casos', 'Revisar los resultados'] },
      { type: 'cards', items: ['Plan de pruebas', 'Matriz de casos', 'Informe final'] },
      { type: 'note', text: 'Los cambios se guardan al pulsar «Guardar».' },
    ],
  },
];
