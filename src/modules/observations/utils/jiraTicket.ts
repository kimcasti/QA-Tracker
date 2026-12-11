/** Plantilla del ticket de Jira para QA (descarga aparte de la guía PDF). Sin React. */
import { slugifyFileName } from './integrationGuidePdf';

export interface JiraTicketValues {
  projectName?: string;
  appName: string;
  qaUrl: string;
  apiUrl: string;
  generatedAt: Date;
}

const RULE = '='.repeat(50);

/**
 * El ticket solo existe en español: este texto no se traduce.
 * No incluye la clave `qao_…`; la clave va únicamente en el PDF.
 */
const JIRA_TICKET_TEMPLATE = `TICKET DE JIRA · Integración del widget «Enviar comentario» de QA Tracker
Proyecto en QA Tracker: {project}
Generado el {fecha}

CÓMO USAR ESTE ARCHIVO (para QA)
1. Crea en Jira una incidencia de tipo Historia (o Tarea) en el proyecto del equipo de desarrollo.
2. Copia el TÍTULO y la DESCRIPCIÓN de abajo en los campos correspondientes y sustituye lo que está entre [corchetes].
3. Adjunta al ticket la guía en PDF («Descargar guía (PDF)» en Observaciones → Conectar aplicación). Su página 2 lleva la clave y la etiqueta de script de este proyecto.
4. Si tu equipo usa subtareas, créalas con la lista del final de la descripción.
5. Cuando el equipo de desarrollo te envíe sus dominios, pide a quien administra QA Tracker que los habilite (variable OBSERVATION_WIDGET_ORIGINS de la API).

${RULE}
TÍTULO
${RULE}
Integrar el widget «Enviar comentario» de QA Tracker en {appName}

${RULE}
ETIQUETAS SUGERIDAS
${RULE}
qa-tracker, integracion

${RULE}
DESCRIPCIÓN
${RULE}
## Contexto
Como equipo de QA, queremos que las personas que usan {appName} puedan dejar comentarios sobre la pantalla que están viendo, para recibirlos en el módulo Observaciones de QA Tracker y darles seguimiento.

La integración consiste en cargar en la aplicación el script observaciones.js de QA Tracker. No requiere cambios de backend ni de base de datos. Los pasos detallados están en la guía adjunta («Guía de integración del widget Enviar comentario», PDF).

## Datos de conexión
- URL de QA Tracker: {qaUrl}
- URL de la API: {apiUrl}
- Nombre de la aplicación (data-app): {appName}
- Clave de la aplicación y etiqueta de script: página 2 de la guía adjunta.
- Entornos donde debe estar activo: [pruebas / UAT / producción]

## Qué necesita QA del equipo de desarrollo
- La lista de orígenes (dominios) de cada entorno donde se usará el widget, con el formato https://app.ejemplo.com (sin ruta ni comodines), para autorizarlos en QA Tracker.

## Criterios de aceptación
1. El botón «Enviar comentario» aparece en todas las pantallas de los entornos indicados y en ningún otro.
2. Al enviar un comentario de prueba, la petición responde 201 y la observación aparece en QA Tracker con estado Pendiente.
3. La observación muestra el nombre de la aplicación, la pantalla de origen y, si hay sesión iniciada, el nombre y el correo de la persona sin que tenga que escribirlos.
4. No hay errores de CSP ni avisos [qa-observaciones] en la consola del navegador.
5. La clave y las URL se leen de la configuración del despliegue, no están escritas a mano en varios sitios del código.

## Subtareas
1. Enviar a QA la lista de orígenes de cada entorno y esperar la confirmación de que están autorizados.
2. Añadir el script (etiqueta o carga desde el código) y las variables de configuración por entorno.
3. Identificar al usuario con setReporter al iniciar y al cerrar sesión.
4. Actualizar la Content-Security-Policy, si la aplicación la usa.
5. Verificar con QA en cada entorno y completar la lista de verificación de la sección 9 de la guía.
`;

function formatDate(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
}

export function buildJiraTicketText(values: JiraTicketValues): string {
  const project = values.projectName?.trim() || values.appName;
  const replacements: Record<string, string> = {
    project,
    appName: values.appName,
    qaUrl: values.qaUrl,
    apiUrl: values.apiUrl,
    fecha: formatDate(values.generatedAt),
  };
  // Un solo paso: los valores sustituidos no se vuelven a interpretar como marcadores.
  return JIRA_TICKET_TEMPLATE.replace(/\{(project|appName|qaUrl|apiUrl|fecha)\}/g, (_, name: string) => replacements[name]).replace(
    /\r?\n/g,
    '\r\n',
  );
}

export function jiraTicketFileName(projectName?: string): string {
  return `Ticket-Jira-widget-${slugifyFileName(projectName) || 'QA-Tracker'}.txt`;
}
