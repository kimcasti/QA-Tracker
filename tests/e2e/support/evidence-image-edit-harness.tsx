import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import i18n from '../../../src/i18n/i18n';
import { Button, Modal } from 'antd';
import EvidenceRichEditor from '../../../src/components/EvidenceRichEditor';
import '../../../src/index.css';

// Mounts the shared evidence editor inside an Ant Design Modal, like the execution screens do.
type Win = Window & {
  __initialHtml?: string;
  __html?: string;
  __changes?: string[];
  __modalClosed?: number;
  __saves?: number;
};
const win = window as Win;
const params = new URLSearchParams(location.search);
void i18n.changeLanguage(params.get('lang') === 'en' ? 'en' : 'es');
win.__changes = [];
win.__modalClosed = 0;
win.__saves = 0;

function Harness() {
  const [value, setValue] = useState(win.__initialHtml || '');
  const [open, setOpen] = useState(true);
  const disabled = params.has('disabled');
  const editor = (
    <EvidenceRichEditor
      value={value}
      disabled={disabled}
      enableImageEditing={!params.has('noprop')}
      onChange={html => {
        win.__html = html;
        win.__changes!.push(html);
        setValue(html);
      }}
    />
  );
  if (params.has('plain')) return editor;
  return (
    <>
      <Button onClick={() => setOpen(true)}>Abrir evidencia</Button>
      <Modal
        title="Evidencia de ejecución"
        open={open}
        onCancel={() => { win.__modalClosed!++; setOpen(false); }}
        onOk={() => { win.__saves!++; }}
        okText="Guardar evidencia"
        width={760}
      >
        <input aria-label="Campo previo" />
        {editor}
      </Modal>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<Harness />);
