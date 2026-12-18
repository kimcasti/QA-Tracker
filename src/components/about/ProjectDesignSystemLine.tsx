import React from 'react';
import { Button } from 'antd';
import { designSystemLabel, sameDesignSystem, type DesignSystem } from '../../services/designSystem';

/** Nombre que se muestra de la librería de una versión (o «sin librería» si no tiene). */
export const versionLibraryName = (value: DesignSystem | null | undefined) => (value ? designSystemLabel(value) : 'sin librería');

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
  return <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm" {...(tour ? { 'data-tour': tour } : {})}>
    <span className="min-w-0 text-qa-secondary [overflow-wrap:anywhere]">
      {designSystem
        ? <>Librería del proyecto: <strong className="font-semibold text-qa-text">{designSystemLabel(designSystem)}</strong></>
        : <>Librería del proyecto: <strong className="font-semibold text-qa-text">Sin librería definida</strong></>}
    </span>
    {onChange && <Button type="link" size="small" className="!min-h-11 !px-0" onClick={onChange}>Cambiar en Contexto</Button>}
  </div>;
}
