import fileSaver from 'file-saver';
import {
  FUNCTIONALITY_DEVELOPMENT_STATUSES,
  ImpactLevel,
  Priority,
  ProbabilityLevel,
  TestStatus,
} from '../types';
import { tr } from '../i18n/format';
import i18n from '../i18n/i18n';
import { labelImpact, labelPriority, labelProbability, labelTestStatus } from '../i18n/labels';
import {
  FUNCTIONALITY_IMPORT_COLUMNS,
  importColumnHeader,
  type FunctionalityImportColumn,
  type FunctionalityImportColumnId,
} from './functionalityImportColumns';

/** Nombres configurados en el proyecto, para listarlos en las instrucciones. */
export type FunctionalityImportContext = {
  modules: string[];
  sprints: string[];
  roles: string[];
};

export type FunctionalityImportTemplateSheet = {
  name: string;
  rows: string[][];
  widths: number[];
};

const yes = () => tr('planning.common.yes');
const no = () => tr('planning.common.no');

function acceptedValues(id: FunctionalityImportColumnId): string {
  const labels: Partial<Record<FunctionalityImportColumnId, () => string[]>> = {
    isCore: () => [yes(), no()],
    isRegression: () => [yes(), no()],
    isSmoke: () => [yes(), no()],
    priority: () => Object.values(Priority).map(value => labelPriority(value, i18n.t)),
    impactLevel: () => Object.values(ImpactLevel).map(value => labelImpact(value)),
    probabilityLevel: () => Object.values(ProbabilityLevel).map(value => labelProbability(value)),
    status: () => FUNCTIONALITY_DEVELOPMENT_STATUSES.map(value => labelTestStatus(value, i18n.t)),
  };
  const values = labels[id]?.().join(', ') ?? '';
  return tr(`planning.fn.import.column.${id}.accept`, { values, interpolation: { escapeValue: false } });
}

/** Texto de ayuda de una columna, en el idioma activo. */
export function describeImportColumn(column: FunctionalityImportColumn) {
  return {
    header: importColumnHeader(column),
    accept: acceptedValues(column.id),
    empty: tr(`planning.fn.import.column.${column.id}.empty`),
  };
}

const headerRow = () => FUNCTIONALITY_IMPORT_COLUMNS.filter(column => column.inTemplate);

function columnExample(column: FunctionalityImportColumn, context: FunctionalityImportContext) {
  const configured: Partial<Record<FunctionalityImportColumnId, string>> = {
    module: context.modules[0],
    sprint: context.sprints[0],
    roles: context.roles.slice(0, 2).join(', '),
  };
  return configured[column.id] || exampleRows()[0][column.id] || '';
}

function exampleRows(): Array<Partial<Record<FunctionalityImportColumnId, string>>> {
  const example = (key: string) => tr(`planning.fn.import.example.${key}`);
  return [
    {
      id: 'ACCE-01',
      module: example('module1'),
      name: example('name1'),
      roles: example('roles1'),
      isCore: yes(),
      isRegression: yes(),
      isSmoke: yes(),
      priority: labelPriority(Priority.CRITICAL, i18n.t),
      impactLevel: labelImpact(ImpactLevel.HIGH),
      probabilityLevel: labelProbability(ProbabilityLevel.MEDIUM),
      status: labelTestStatus(TestStatus.COMPLETED, i18n.t),
      sprint: 'Sprint 1',
      deliveryDate: '2026-03-15',
      lastFunctionalChangeAt: '2026-03-20',
      jiraIssueKey: 'DEMO-101',
      jiraTaskUrl: 'https://example.com/browse/DEMO-101',
      jiraIssueType: example('issueType'),
    },
    {
      id: 'ACCE-02',
      module: example('module1'),
      name: example('name2'),
      roles: example('roles2'),
      isCore: no(),
      isRegression: yes(),
      isSmoke: no(),
      priority: labelPriority(Priority.MEDIUM, i18n.t),
      impactLevel: labelImpact(ImpactLevel.MEDIUM),
      probabilityLevel: labelProbability(ProbabilityLevel.LOW),
      status: labelTestStatus(TestStatus.IN_PROGRESS, i18n.t),
      sprint: 'Sprint 1',
      deliveryDate: '30/03/2026',
    },
    {
      module: example('module2'),
      name: example('name3'),
      priority: labelPriority(Priority.LOW, i18n.t),
      status: labelTestStatus(TestStatus.BACKLOG, i18n.t),
    },
  ];
}

function instructionRows(context: FunctionalityImportContext): string[][] {
  const text = (key: string) => tr(`planning.fn.import.template.${key}`);
  const catalogs: Partial<Record<FunctionalityImportColumnId, [string[], string]>> = {
    module: [context.modules, 'noModules'],
    sprint: [context.sprints, 'noSprints'],
    roles: [context.roles, 'noRoles'],
  };
  const columns = FUNCTIONALITY_IMPORT_COLUMNS.map(column => {
    const { header, accept, empty } = describeImportColumn(column);
    const catalog = catalogs[column.id];
    let detail = accept;
    if (catalog) {
      const [names, emptyKey] = catalog;
      detail += ` ${names.length > 0 ? `${text('inProject')} ${names.join(', ')}` : text(emptyKey)}`;
    }
    return [
      header,
      column.required ? yes() : no(),
      detail,
      empty,
      column.inTemplate ? columnExample(column, context) : '',
    ];
  });

  return [
    [text('rulesTitle')],
    ...['ruleHeaders', 'ruleRows', 'ruleOrder', 'ruleFirstSheet', 'ruleIgnored'].map(key => [text(key)]),
    [],
    ['column', 'required', 'accept', 'empty', 'example'].map(key => text(`table.${key}`)),
    ...columns,
  ];
}

export function buildFunctionalityImportTemplate(
  context: FunctionalityImportContext,
): { fileName: string; sheets: FunctionalityImportTemplateSheet[] } {
  const columns = headerRow();
  const headers = columns.map(column => importColumnHeader(column));
  const widths = columns.map(column =>
    column.id === 'name' || column.id === 'jiraTaskUrl' ? 40 : 20,
  );
  const examples = exampleRows().map(row => columns.map(column => row[column.id] ?? ''));

  return {
    fileName: tr('planning.fn.import.template.fileName'),
    sheets: [
      // Solo cabeceras: la importación lee esta hoja y cualquier ejemplo se importaría.
      { name: tr('planning.fn.export.sheet'), rows: [headers], widths },
      {
        name: tr('planning.fn.import.template.instructionsSheet'),
        rows: instructionRows(context),
        widths: [28, 14, 70, 45, 36],
      },
      { name: tr('planning.fn.import.template.exampleSheet'), rows: [headers, ...examples], widths },
    ],
  };
}

export async function downloadFunctionalityImportTemplate(context: FunctionalityImportContext) {
  const XLSX = await import('xlsx');
  const template = buildFunctionalityImportTemplate(context);
  const workbook = XLSX.utils.book_new();
  for (const sheet of template.sheets) {
    const worksheet = XLSX.utils.aoa_to_sheet(sheet.rows);
    worksheet['!cols'] = sheet.widths.map(wch => ({ wch }));
    XLSX.utils.book_append_sheet(workbook, worksheet, sheet.name);
  }

  try {
    XLSX.writeFile(workbook, template.fileName);
  } catch (writeErr) {
    console.error('XLSX.writeFile error:', writeErr);
    const buffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
    fileSaver.saveAs(
      new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
      template.fileName,
    );
  }
}
