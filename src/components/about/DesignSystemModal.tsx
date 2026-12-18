import React, { useEffect, useState } from 'react';
import { Modal } from 'antd';
import { DesignSystemFields } from './DesignSystemFields';
import {
  designSystemFromDraft, draftFromDesignSystem, hasDesignSystemErrors, validateDesignSystemDraft,
  type DesignSystem, type DesignSystemDraft,
} from '../../services/designSystem';

type Props = {
  open: boolean;
  /** Librería guardada en el proyecto; `null`/`undefined` = sin librería. */
  designSystem?: DesignSystem | null;
  onClose: () => void;
  /** Guarda la librería elegida (`null` = sin librería). Si lanza, el modal sigue abierto. */
  onSave: (designSystem: DesignSystem | null) => Promise<void>;
};

/** Edición solo de la librería de diseño, para quien no puede editar el proyecto entero (Designer). */
export function DesignSystemModal({ open, designSystem, onClose, onSave }: Props) {
  const [draft, setDraft] = useState<DesignSystemDraft>(() => draftFromDesignSystem(designSystem));
  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) { setDraft(draftFromDesignSystem(designSystem)); setShowErrors(false); }
  }, [open, designSystem]);

  const errors = validateDesignSystemDraft(draft);
  const handleSave = async () => {
    if (hasDesignSystemErrors(errors)) { setShowErrors(true); return; }
    setSaving(true);
    try { await onSave(designSystemFromDraft(draft)); } catch { /* el aviso lo muestra quien guarda; el modal sigue abierto */ } finally { setSaving(false); }
  };

  return <Modal title="Librería de diseño del proyecto" open={open} centered destroyOnHidden
    okText="Guardar" cancelText="Cancelar" confirmLoading={saving} cancelButtonProps={{ disabled: saving }}
    maskClosable={!saving} keyboard={!saving} closable={!saving}
    onOk={() => void handleSave()} onCancel={onClose}>
    <p className="mb-4 text-qa-secondary">Los wireframes y bocetos nuevos usarán esta librería como referencia.</p>
    <DesignSystemFields value={draft} onChange={setDraft} disabled={saving} errors={showErrors ? errors : undefined} />
  </Modal>;
}

export default DesignSystemModal;
