import React, { useId } from 'react';
import { Input, Select } from 'antd';
import { useTranslation } from 'react-i18next';
import { DesignLibraryIcon } from './DesignLibraryIcon';
import {
  DESIGN_SYSTEM_LIMITS, DESIGN_SYSTEM_OPTIONS, changeDraftLibrary,
  type DesignSystemDraft, type DesignSystemDraftLibrary, type DesignSystemErrors,
} from '../../services/designSystem';

type Props = {
  value: DesignSystemDraft;
  onChange: (next: DesignSystemDraft) => void;
  disabled?: boolean;
  /** Errores por campo; el padre decide cuándo mostrarlos. */
  errors?: DesignSystemErrors;
  /** Id fijo del selector de librería (para llevar el foco desde fuera). */
  selectId?: string;
};

// En antd 6 no existe .ant-select-selector: el alto del Select sale de la variable --ant-select-height (y centra el texto).
const labelClass = 'mb-1 block text-sm font-medium text-qa-text';
// index.css fuerza el borde gris en todo .ant-input con !important: aquí se restituye el color de error.
const errorBorder = '!border-qa-danger';
const errorClass = 'mt-1 block text-sm text-qa-danger';

/** Icono + nombre alineados. «Sin librería» lleva un hueco del ancho del icono para que los nombres queden en columna. */
function LibraryLabel({ library, label }: { library: DesignSystemDraftLibrary; label: string }) {
  return <span className="flex min-w-0 items-center gap-2">
    {library === 'none' ? <span aria-hidden className="inline-block size-4 shrink-0" /> : <DesignLibraryIcon library={library} />}
    <span className="min-w-0 truncate">{label}</span>
  </span>;
}

/** Campos de la librería de diseño (librería, nombre si es «Otra» y versión). Controlado: no envía nada por sí mismo. */
export function DesignSystemFields({ value, onChange, disabled = false, errors = {}, selectId: fixedSelectId }: Props) {
  const { t } = useTranslation();
  const id = useId();
  const selectId = fixedSelectId ?? `${id}-library`;
  const customId = `${id}-custom`;
  const versionId = `${id}-version`;
  const customErrorId = `${id}-custom-error`;
  const versionErrorId = `${id}-version-error`;
  const selected = value.library !== 'none';
  const custom = value.library === 'custom';

  return <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
    <div className="min-w-0">
      <label htmlFor={selectId} className={labelClass}>{t('project.about.design_system.library')}</label>
      <Select<DesignSystemDraftLibrary> id={selectId} size="large" className="w-full ![--ant-select-height:44px]"
        value={value.library} disabled={disabled} options={DESIGN_SYSTEM_OPTIONS.map(({ value: option, label }) => ({ value: option, label }))}
        optionRender={option => <LibraryLabel library={option.data.value as DesignSystemDraftLibrary} label={String(option.data.label)} />}
        labelRender={({ value: option, label }) => <LibraryLabel library={option as DesignSystemDraftLibrary} label={String(label)} />}
        onChange={library => onChange(changeDraftLibrary(value, library))} />
    </div>
    {custom && <div className="min-w-0">
      <label htmlFor={customId} className={labelClass}>{t('project.about.design_system.library_name')}</label>
      <Input id={customId} size="large" className={`!min-h-11 ${errors.customLibrary ? errorBorder : ''}`.trim()} value={value.customLibrary} disabled={disabled} maxLength={DESIGN_SYSTEM_LIMITS.customLibrary + 20}
        status={errors.customLibrary ? 'error' : undefined} aria-invalid={errors.customLibrary ? true : undefined} aria-describedby={errors.customLibrary ? customErrorId : undefined}
        onChange={event => onChange({ ...value, customLibrary: event.target.value })} />
      {errors.customLibrary && <span id={customErrorId} role="alert" className={errorClass}>{errors.customLibrary}</span>}
    </div>}
    {selected && <div className="min-w-0">
      <label htmlFor={versionId} className={labelClass}>{t('project.about.design_system.version_optional')}</label>
      <Input id={versionId} size="large" className={`!min-h-11 ${errors.version ? errorBorder : ''}`.trim()} value={value.version} disabled={disabled} placeholder={t('project.about.design_system.version_placeholder')} maxLength={DESIGN_SYSTEM_LIMITS.version + 20}
        status={errors.version ? 'error' : undefined} aria-invalid={errors.version ? true : undefined} aria-describedby={errors.version ? versionErrorId : undefined}
        onChange={event => onChange({ ...value, version: event.target.value })} />
      {errors.version && <span id={versionErrorId} role="alert" className={errorClass}>{errors.version}</span>}
    </div>}
  </div>;
}
