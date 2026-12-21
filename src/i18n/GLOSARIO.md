# Glosario y reglas de traducción

## Reglas

- Claves en inglés, planas, con prefijo de zona: `execution.evidence.title`.
- Un archivo por zona y por idioma en `src/i18n/locales/<idioma>/<zona>.json` (`common`, `execution`, `planning`, `reports`, `admin`, `workspace`, `settings`, `apiErrors`, `project`, `misc` para lo que no encaja en otra zona). No se comparte archivo entre zonas y una clave no puede repetirse entre archivos (la prueba `tests/i18n-keys.test.ts` lo comprueba). Para añadir una zona: crear `es/<zona>.json` y `en/<zona>.json` con `{}`; se cargan solos.
- Los valores guardados en la base (estados, resultados, prioridades, tipos) NO se cambian nunca: solo su etiqueta visible. Usar y ampliar `src/i18n/labels.ts`.
- Los datos que escribe el equipo no se traducen.
- No se traducen: nombres de planes (Starter, Growth, Enterprise), de roles (Owner, QA Lead, Manager, Developer, Designer, Viewer), de productos (Jira, Playwright, Postman, k6, Figma, Stitch, Gemini, WhatsApp) ni «Bugito».
- Plurales con `_one` / `_other` (i18next).
- Fechas y números con `src/i18n/format.ts` (`formatDate`, `formatDateTime`, `formatNumber`, `formatCurrency`); textos fuera de componentes con `tr(...)`. Las constantes de módulo con texto deben pasar a funciones que llamen a `tr` al usarse.
- Español con tuteo y sin cambiar el texto actual: copiar el texto existente tal cual a la clave `es`.
- Inglés claro, estilo de interfaz: sentence case y frases cortas.

## Términos

| Español | Inglés |
|---|---|
| Funcionalidad | Functionality / Functionalities |
| Caso de prueba | Test case |
| Ejecución (de pruebas) | Test run |
| Planificación y ejecución de pruebas | Test Planning and Execution |
| Estrategia QA | QA Strategy |
| Ciclo de regresión / Control de Regresión | Regression cycle / Regression Control |
| Smoke | Smoke |
| Aprobado / Fallido / Bloqueado / No ejecutado | Passed / Failed / Blocked / Not executed |
| Automatizada / Candidata / Obsoleta / No automatizado | Automated / Candidate / Obsolete / Not automated |
| Evidencia | Evidence |
| Minuta | Meeting notes |
| Boceto | Sketch |
| Wireframe | Wireframe |
| Propuesta | Proposal |
| Unidad de entrega | Delivery unit |
| Fase de cobro | Billing phase |
| Observación | Observation |
| Bug | Bug |
| Severidad | Severity |
| Riesgo / Impacto / Probabilidad | Risk / Impact / Likelihood |
| Módulo | Module |
| Sprint | Sprint |
| Equipo de trabajo | Team |
| Organización | Organization |
| Proyecto archivado | Archived project |
| Uso del plan | Plan usage |
| Consulta de IA | AI request |
| Exportación | Export |
| UAT pública | Public UAT |
| Sesión exploratoria | Exploratory session |
| Lienzo / Canvas | Canvas |
| Calendario | Calendar |
| Superadmin | Superadmin |
| Cuenta de prueba | Test account |
| Entorno | Environment |

## Textos en las pruebas (Node)

En Node no existe `import.meta.glob`, así que el i18n no carga recursos y `tr()` / `t()` devuelven la clave. Ayudas en `tests/support/`:

- `useLocale.ts`: módulo principal. Importarlo carga los JSON de `es` y `en` en el i18n global y deja el idioma en español; `setTestLanguage('en')` lo cambia. Úsalo cuando la prueba importa código fuente directamente (tsx). `spanishI18n.ts` es un reexport fino (`default` = i18n) por compatibilidad.
- `bundleLocale.ts`: `prepareBundledLocale(i18n, 'es' | 'en')` para pruebas que empaquetan con esbuild. El paquete trae su propia copia de i18n: expórtala (`export { default as i18n } from './src/i18n/i18n'`) y pásala aquí.
- `i18nFiles.ts`: lectura de los JSON desde disco (`localeFiles`, `mergedLocale`) para comprobar claves o valores `es`; lo usan los dos anteriores.
