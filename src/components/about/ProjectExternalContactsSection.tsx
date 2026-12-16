import React from 'react';
import { Button, Empty, Tag, Tooltip, Typography } from 'antd';
import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons';
import { qaPalette, softSurface } from '../../theme/palette';
import { ProjectExternalContactsDisclosure } from './ProjectExternalContactsDisclosure';
import { getInitials } from './projectAccessText';
import type { ExternalContact } from './projectExternalParticipants';

export function ProjectExternalContactsSection({ contacts, projectDocumentId, canManage, canAdd = canManage, addLoading = false, addDisabled = false, status, onAdd, onEdit, onDelete }: {
  contacts: ExternalContact[];
  projectDocumentId: string;
  canManage: boolean;
  canAdd?: boolean;
  addLoading?: boolean;
  addDisabled?: boolean;
  status?: React.ReactNode;
  onAdd: () => void;
  onEdit: (contact: ExternalContact) => void;
  onDelete?: (contact: ExternalContact) => void;
}) {
  return (
    <section className="h-full min-w-0" aria-label="Participantes externos">
      <ProjectExternalContactsDisclosure title="Participantes externos" count={status ? '—' : contacts.length}
        action={canAdd ? <Button type="primary" icon={<PlusOutlined />} className="!min-h-11" aria-label="Agregar externo" disabled={addDisabled} loading={addLoading} onClick={onAdd}>Agregar externo</Button> : null}
        summary={<>
          <Typography.Paragraph className="!mb-0 border-b border-qa-border pb-4 text-qa-secondary">
            Contactos para minutas y UAT. Agregarlos no crea cuentas, no da acceso al proyecto ni envía invitaciones o correos.
          </Typography.Paragraph>
          {status ? <div className="mt-4">{status}</div> : null}
        </>}>
      {!status && contacts.length === 0 ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No hay contactos externos para este proyecto." /> : null}
      {!status && [
        { title: 'Del proyecto', items: contacts.filter(contact => contact.sourceProject?.documentId === projectDocumentId) },
        { title: 'Directorio de la organización', items: contacts.filter(contact => !contact.sourceProject) },
      ].map(group => group.items.length ? (
        <div key={group.title} className="mb-4 min-w-0">
          <Typography.Text className="mb-2 block font-bold text-qa-text">{group.title}</Typography.Text>
          <ul className="m-0 grid list-none gap-3 p-0">
            {group.items.map(contact => (
              <li key={contact.documentId} className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-qa-bg p-3 sm:p-4">
                <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-full font-semibold"
                  style={{ backgroundColor: softSurface(qaPalette.functionalityStatus.inProgress), color: qaPalette.primary }}>
                  {getInitials(contact.name)}
                </span>
                <div className="min-w-[10rem] flex-1 break-words">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <Typography.Text strong className="break-words">{contact.name}</Typography.Text>
                    <Tag color="gold" className="!m-0">Sin acceso</Tag>
                  </div>
                  {contact.email ? <div className="break-all text-sm text-qa-secondary">{contact.email}</div> : null}
                  {contact.role ? <div className="break-words text-sm text-qa-secondary">{contact.role}</div> : null}
                </div>
                {canManage && contact.sourceProject?.documentId === projectDocumentId ? (
                  <div className="ml-auto flex shrink-0 gap-1">
                    <Tooltip title="Editar contacto">
                      <Button type="text" className="!size-11" icon={<EditOutlined />}
                        aria-label={`Editar contacto ${contact.name}`} onClick={() => onEdit(contact)} />
                    </Tooltip>
                    {onDelete ? <Tooltip title="Eliminar contacto">
                      <Button type="text" danger className="!size-11" icon={<DeleteOutlined />}
                        aria-label={`Eliminar contacto ${contact.name}`} onClick={() => onDelete(contact)} />
                    </Tooltip> : null}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null)}
      {!status && contacts.some(contact => !contact.sourceProject) ? (
        <Typography.Text className="block text-xs text-qa-secondary">
          Los contactos del directorio son compartidos; no se trasladan ni modifican desde este proyecto.
        </Typography.Text>
      ) : null}
      </ProjectExternalContactsDisclosure>
    </section>
  );
}
