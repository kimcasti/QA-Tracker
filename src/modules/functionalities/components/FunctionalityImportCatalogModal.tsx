import { Button, ConfigProvider, Modal, Select } from 'antd';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  ImportCatalogDecision,
  ImportCatalogDecisions,
  ImportCatalogEntry,
} from '../../../utils/functionalityImportCatalogs';

type CatalogKind = 'modules' | 'roles';

type Props = {
  open: boolean;
  modules: ImportCatalogEntry[];
  roles: ImportCatalogEntry[];
  existingModules: string[];
  existingRoles: string[];
  onConfirm: (decisions: ImportCatalogDecisions) => void;
  onCancel: () => void;
};

const CREATE: ImportCatalogDecision = { action: 'create' };
const LINK_PREFIX = 'link:';

const toValue = (decision: ImportCatalogDecision) =>
  decision.action === 'link' ? `${LINK_PREFIX}${decision.target}` : decision.action;

const toDecision = (value: string): ImportCatalogDecision =>
  value.startsWith(LINK_PREFIX)
    ? { action: 'link', target: value.slice(LINK_PREFIX.length) }
    : { action: value === 'skip' ? 'skip' : 'create' };

const emptyChoices = (): Record<CatalogKind, Record<string, ImportCatalogDecision>> => ({
  modules: {},
  roles: {},
});

export function FunctionalityImportCatalogModal({
  open,
  modules,
  roles,
  existingModules,
  existingRoles,
  onConfirm,
  onCancel,
}: Props) {
  const { t } = useTranslation();
  // Solo se guarda lo que el usuario cambia; el resto es «crear».
  const [choices, setChoices] = useState(emptyChoices);

  // Se compara el contenido, no la referencia: así un padre con arreglos nuevos no reinicia nada.
  const entriesSignature = JSON.stringify([modules, roles].map(list => list.map(entry => entry.key)));
  useEffect(() => {
    setChoices(emptyChoices());
  }, [open, entriesSignature]);

  const sections = [
    { kind: 'modules' as const, entries: modules, existing: existingModules },
    { kind: 'roles' as const, entries: roles, existing: existingRoles },
  ].filter(section => section.entries.length > 0);

  const decisionsFor = (kind: CatalogKind, entries: ImportCatalogEntry[]) =>
    new Map(entries.map(entry => [entry.key, choices[kind][entry.key] ?? CREATE]));

  const countCreated = (kind: CatalogKind, entries: ImportCatalogEntry[]) =>
    [...decisionsFor(kind, entries).values()].filter(decision => decision.action === 'create').length;

  const createdModules = countCreated('modules', modules);
  const createdRoles = countCreated('roles', roles);
  const createdItems = [
    createdModules > 0
      ? t('planning.fn.import.catalogs.summary.modules', { count: createdModules })
      : '',
    createdRoles > 0 ? t('planning.fn.import.catalogs.summary.roles', { count: createdRoles }) : '',
  ]
    .filter(Boolean)
    .join(t('planning.fn.missing.and'));
  const summary = createdItems
    ? t('planning.fn.import.catalogs.summary.create', {
        count: createdModules + createdRoles,
        items: createdItems,
        interpolation: { escapeValue: false },
      })
    : t('planning.fn.import.catalogs.summary.none');

  const titleKind = modules.length > 0 ? (roles.length > 0 ? 'both' : 'modules') : 'roles';

  return (
    // Controles de 44 px: es el mínimo táctil.
    <ConfigProvider theme={{ token: { controlHeight: 44 } }}>
      <Modal
        open={open}
        // El margen deja sitio al botón de cerrar de 44 px en pantallas estrechas.
        title={<span className="block pr-10">{t(`planning.fn.import.catalogs.title.${titleKind}`)}</span>}
        width="min(720px, calc(100vw - 32px))"
        mask={{ closable: false }}
        onCancel={onCancel}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button onClick={onCancel}>{t('planning.cases.cancel')}</Button>
            <Button
              type="primary"
              onClick={() =>
                onConfirm({
                  modules: decisionsFor('modules', modules),
                  roles: decisionsFor('roles', roles),
                })
              }
            >
              {t('planning.fn.import.catalogs.continue')}
            </Button>
          </div>
        }
      >
        <div className="flex min-w-0 flex-col gap-4">
          <p className="m-0 text-qa-text">{t('planning.fn.import.catalogs.intro')}</p>

          <div className="flex max-h-[50vh] min-w-0 flex-col gap-4 overflow-x-hidden overflow-y-auto">
            {sections.map(section => (
              <section key={section.kind} className="min-w-0">
                <h3 className="m-0 mb-2 text-sm font-semibold text-qa-text">
                  {t(`planning.fn.import.catalogs.section.${section.kind}`)}
                </h3>
                <ul className="m-0 list-none divide-y divide-qa-border rounded-lg border border-qa-border p-0">
                  {section.entries.map(entry => {
                    const values = { name: entry.name, interpolation: { escapeValue: false } };
                    const linkable = [...new Set(section.existing)];
                    return (
                      <li
                        key={entry.key}
                        className="flex min-w-0 flex-col gap-2 px-3 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                      >
                        <div className="min-w-0 break-words">
                          <strong className="block text-qa-text">{entry.name}</strong>
                          <span className="block text-xs text-qa-secondary">
                            {t('planning.fn.import.catalogs.rows', { count: entry.rows })}
                          </span>
                        </div>
                        <Select
                          className="w-full min-w-0 sm:w-80 sm:shrink-0"
                          aria-label={t(
                            `planning.fn.import.catalogs.${section.kind}.selectLabel`,
                            values,
                          )}
                          showSearch={{ optionFilterProp: 'label' }}
                          value={toValue(choices[section.kind][entry.key] ?? CREATE)}
                          onChange={(value: string) =>
                            setChoices(current => ({
                              ...current,
                              [section.kind]: {
                                ...current[section.kind],
                                [entry.key]: toDecision(value),
                              },
                            }))
                          }
                          options={[
                            {
                              value: 'create',
                              label: t(`planning.fn.import.catalogs.${section.kind}.create`, values),
                            },
                            {
                              value: 'skip',
                              label: t(`planning.fn.import.catalogs.${section.kind}.skip`),
                            },
                            ...(linkable.length > 0
                              ? [
                                  {
                                    label: t(`planning.fn.import.catalogs.${section.kind}.link`),
                                    options: linkable.map(name => ({
                                      value: `${LINK_PREFIX}${name}`,
                                      label: name,
                                    })),
                                  },
                                ]
                              : []),
                          ]}
                        />
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>

          <p role="status" className="m-0 text-sm font-semibold text-qa-text">
            {summary}
          </p>
        </div>
      </Modal>
    </ConfigProvider>
  );
}
