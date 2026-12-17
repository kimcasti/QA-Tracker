import React, { useEffect, useId, useState } from 'react';
import { Collapse, Input, Select, Tag, Typography } from 'antd';
import {
  DESIGN_SYSTEM_LIMITS, DESIGN_SYSTEM_OPTIONS, changeDraftLibrary, designSystemDraftSummary,
  type DesignSystemDraft, type DesignSystemDraftLibrary, type DesignSystemErrors,
} from '../../services/designSystem';

type Props = {
  value: DesignSystemDraft;
  onChange: (next: DesignSystemDraft) => void;
  disabled?: boolean;
  /** Errores por campo; el padre solo los pasa cuando ya se intentó generar. */
  errors?: DesignSystemErrors;
};

export const DESIGN_SYSTEM_HELP = 'La librería seleccionada servirá como referencia para generar wireframes alineados con sus componentes y patrones de diseño.';

// En antd 6 no existe .ant-select-selector: el alto del Select sale de la variable --ant-select-height (y centra el texto).
const labelClass = 'mb-1 block text-sm font-medium text-qa-text';
// index.css fuerza el borde gris en todo .ant-input con !important: aquí se restituye el color de error.
const errorBorder = '!border-qa-danger';
const errorClass = 'mt-1 block text-sm text-qa-danger';

/** Sección opcional y plegada «Sistema de diseño». Controlada: no envía nada por sí misma. */
export function DesignSystemFields({ value, onChange, disabled = false, errors = {} }: Props) {
  const id = useId();
  const selectId = `${id}-library`;
  const customId = `${id}-custom`;
  const versionId = `${id}-version`;
  const customErrorId = `${id}-custom-error`;
  const versionErrorId = `${id}-version-error`;
  const hasErrors = Boolean(errors.customLibrary || errors.version);
  const [open, setOpen] = useState(hasErrors);
  // Un error al intentar generar abre el desplegable para que se vea.
  useEffect(() => { if (hasErrors) setOpen(true); }, [hasErrors]);
  const selected = value.library !== 'none';
  const custom = value.library === 'custom';

  const body = <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
    <div className="min-w-0">
      <label htmlFor={selectId} className={labelClass}>Librería de diseño</label>
      <Select<DesignSystemDraftLibrary> id={selectId} size="large" className="w-full ![--ant-select-height:44px]"
        value={value.library} disabled={disabled} options={DESIGN_SYSTEM_OPTIONS.map(({ value: option, label }) => ({ value: option, label }))}
        onChange={library => onChange(changeDraftLibrary(value, library))} />
    </div>
    {custom && <div className="min-w-0">
      <label htmlFor={customId} className={labelClass}>Nombre de la librería</label>
      <Input id={customId} size="large" className={`!min-h-11 ${errors.customLibrary ? errorBorder : ''}`.trim()} value={value.customLibrary} disabled={disabled} maxLength={DESIGN_SYSTEM_LIMITS.customLibrary + 20}
        status={errors.customLibrary ? 'error' : undefined} aria-invalid={errors.customLibrary ? true : undefined} aria-describedby={errors.customLibrary ? customErrorId : undefined}
        onChange={event => onChange({ ...value, customLibrary: event.target.value })} />
      {errors.customLibrary && <span id={customErrorId} role="alert" className={errorClass}>{errors.customLibrary}</span>}
    </div>}
    {selected && <div className="min-w-0">
      <label htmlFor={versionId} className={labelClass}>Versión (opcional)</label>
      <Input id={versionId} size="large" className={`!min-h-11 ${errors.version ? errorBorder : ''}`.trim()} value={value.version} disabled={disabled} placeholder="Ej.: 5.24.0, 6.x, 3.0" maxLength={DESIGN_SYSTEM_LIMITS.version + 20}
        status={errors.version ? 'error' : undefined} aria-invalid={errors.version ? true : undefined} aria-describedby={errors.version ? versionErrorId : undefined}
        onChange={event => onChange({ ...value, version: event.target.value })} />
      {errors.version && <span id={versionErrorId} role="alert" className={errorClass}>{errors.version}</span>}
    </div>}
    <Typography.Paragraph className="!mb-0 text-qa-secondary sm:col-span-2">{DESIGN_SYSTEM_HELP}</Typography.Paragraph>
  </div>;

  return <Collapse size="small" className="!mb-4" styles={{ header: { minHeight: 44, alignItems: 'center' } }} activeKey={open || hasErrors ? ['design-system'] : []} onChange={keys => { if (!hasErrors) setOpen(keys.length > 0); }}
    items={[{
      key: 'design-system',
      label: <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-medium">Sistema de diseño</span>
        <Tag className="!m-0">Opcional</Tag>
        <span className="min-w-0 [overflow-wrap:anywhere] text-sm text-qa-secondary">{designSystemDraftSummary(value)}</span>
      </span>,
      children: body,
    }]} />;
}
