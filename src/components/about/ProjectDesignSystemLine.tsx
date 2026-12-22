import React from 'react';
import { Button } from 'antd';
import { useTranslation } from 'react-i18next';
import { tr } from '../../i18n/format';
import { DesignLibraryIcon } from './DesignLibraryIcon';
import { designSystemLabel, sameDesignSystem, type DesignSystem } from '../../services/designSystem';

/** Nombre que se muestra de la librería de una versión (o «sin librería» si no tiene). */
export const versionLibraryName = (value: DesignSystem | null | undefined) => (value ? designSystemLabel(value) : tr('project.about.design_system.none_lower'));

/** `true` si la librería con la que se generó la versión difiere de la del proyecto. */
export const designSystemMismatch = (version: DesignSystem | null | undefined, project: DesignSystem | null | undefined) =>
  !sameDesignSystem(version, project);

type Props = {
  /** Librería definida en el contexto del proyecto; `null`/`undefined` = sin librería. */
  designSystem?: DesignSystem | null;
  /** Solo si la persona puede editar el proyecto: lleva a la pestaña «Contexto». */
  onChange?: () => void;
  tour?: string;
};

/** Línea informativa: la librería ya no se elige al generar, se define en el contexto del proyecto. */
export function ProjectDesignSystemLine({ designSystem, onChange, tour }: Props) {
  const { t } = useTranslation();
  return <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm" {...(tour ? { 'data-tour': tour } : {})}>
    <span className="min-w-0 text-qa-secondary [overflow-wrap:anywhere]">
      {designSystem
        ? <>{t('project.about.design_system.project_library')} <span className="inline-flex max-w-full items-center gap-1.5 align-middle"><DesignLibraryIcon library={designSystem.library} /><strong className="font-semibold text-qa-text">{designSystemLabel(designSystem)}</strong></span></>
        : <>{t('project.about.design_system.project_library')} <strong className="font-semibold text-qa-text">{t('project.about.design_system.none_defined')}</strong></>}
    </span>
    {onChange && <Button type="link" size="small" className="!min-h-11 !px-0" onClick={onChange}>{t('project.about.design_system.change_in_context')}</Button>}
  </div>;
}
