import { isAxiosError } from 'axios';
import React, { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Trans, useTranslation } from 'react-i18next';
import { tr } from '../../i18n/format';
import { Alert, Button, Form, Input, Modal, Spin, message } from 'antd';
import { createExternalParticipant, removeExternalParticipant } from '../../modules/participant-directory/services/participantDirectoryService';
import { listDocuments, updateDocument } from '../../modules/shared/services/strapi';
import { Http, toApiError } from '../../config/http';
import { ProjectExternalContactsSection } from './ProjectExternalContactsSection';
import {
  canManageProjectExternalContacts,
  deleteProjectExternalContact,
  ExternalContactDeletionUnverifiedError,
  loadProjectExternalContacts,
  saveProjectExternalContact,
  selectProjectExternalContacts,
  type ExternalContact,
  type ExternalContactFields,
  type ExternalContactScope,
} from './projectExternalParticipants';

export function ProjectExternalContacts({ scope }: { scope: ExternalContactScope }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<ExternalContact | 'new' | null>(null);
  const [deleting, setDeleting] = useState<ExternalContact | null>(null);
  const [deleteError, setDeleteError] = useState('');
  const [deletionUnverified, setDeletionUnverified] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const savingRef = useRef(false);
  const [form] = Form.useForm<ExternalContactFields>();
  const load = () => loadProjectExternalContacts(scope.organizationDocumentId, scope.projectDocumentId, {
    // Core project responses sanitize organization without organization.find permission.
    // This authenticated endpoint already scopes projects to the caller's memberships.
    // Fetch fresh on every load/save; do not use the workspace's cached context.
    getProject: async documentId => {
      const response = await Http.get<{ projects: Array<{ documentId: string; organization?: { documentId?: string } }> }>('/api/me/project-contexts');
      const project = response.data.projects.find(item => item.documentId === documentId);
      if (!project) throw new Error(tr('project.about.contacts.errors.project_unavailable'));
      return project;
    },
    listContacts: params => listDocuments<ExternalContact>('/api/external-participants', params, { paginateAll: false }),
  });
  const contactsQuery = useQuery({
    queryKey: ['about-project-external-contacts', scope.organizationDocumentId, scope.projectDocumentId],
    queryFn: load,
    enabled: Boolean(scope.organizationDocumentId && scope.projectDocumentId),
    staleTime: 60_000,
  });
  const verifiedScope = contactsQuery.data?.organizationDocumentId === scope.organizationDocumentId;
  const contacts = verifiedScope ? selectProjectExternalContacts(contactsQuery.data?.contacts || [],
    scope.organizationDocumentId, scope.projectDocumentId) : [];
  const mayManage = canManageProjectExternalContacts(scope);
  const canManage = mayManage && verifiedScope && !contactsQuery.isError && !deletionUnverified;
  const openEditor = (contact: ExternalContact | 'new') => {
    if (!canManage) return;
    form.resetFields();
    form.setFieldsValue(contact === 'new' ? { name: '', email: '', role: '' } : contact);
    setEditing(contact);
  };
  const addContact = async () => {
    if (!mayManage || contactsQuery.isFetching) return;
    if (canManage) { openEditor('new'); return; }
    // Recover by repeating the full project/tenant verification and directory read.
    const result = await contactsQuery.refetch();
    if (result.isError || result.data?.organizationDocumentId !== scope.organizationDocumentId) return;
    form.resetFields();
    form.setFieldsValue({ name: '', email: '', role: '' });
    setEditing('new');
  };
  const save = async () => {
    if (!canManage || !editing || savingRef.current) return;
    try {
      const values = await form.validateFields();
      if (savingRef.current) return;
      savingRef.current = true;
      setIsSaving(true);
      await saveProjectExternalContact(scope, { ...values,
        documentId: editing === 'new' ? undefined : editing.documentId }, {
        load,
        create: createExternalParticipant,
        update: (documentId, fields) => updateDocument('/api/external-participants', documentId, fields),
      });
      setEditing(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['about-project-external-contacts', scope.organizationDocumentId, scope.projectDocumentId] }),
        queryClient.invalidateQueries({ queryKey: ['external-participants'] }),
        queryClient.invalidateQueries({ queryKey: ['participant-directory-members'] }),
      ]);
      message.success(t('project.about.contacts.saved'));
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'errorFields' in error) return;
      message.error(error instanceof Error ? toApiError(error).message : t('project.about.contacts.save_failed'));
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  };

  const remove = async () => {
    if (!canManage || !deleting || savingRef.current) return;
    savingRef.current = true;
    setIsSaving(true);
    setDeleteError('');
    try {
      const verified = await deleteProjectExternalContact(scope, deleting.documentId, { load, remove: removeExternalParticipant });
      queryClient.setQueryData(['about-project-external-contacts', scope.organizationDocumentId, scope.projectDocumentId], verified);
      setDeleting(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['external-participants'] }),
        queryClient.invalidateQueries({ queryKey: ['participant-directory-members'] }),
      ]);
      message.success(t('project.about.contacts.deleted'));
    } catch (error) {
      if (error instanceof ExternalContactDeletionUnverifiedError) {
        setDeleting(null);
        setDeletionUnverified(error.message);
        void queryClient.invalidateQueries({ queryKey: ['external-participants'] });
        void queryClient.invalidateQueries({ queryKey: ['participant-directory-members'] });
      } else {
        setDeleteError(error instanceof Error && !isAxiosError(error) ? error.message : t('project.about.contacts.delete_failed'));
      }
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  };
  const refreshAfterDelete = async () => {
    const result = await contactsQuery.refetch();
    if (!result.isError && result.data?.organizationDocumentId === scope.organizationDocumentId) setDeletionUnverified('');
  };

  if (!scope.organizationDocumentId || !scope.projectDocumentId) {
    return <Alert className="mt-5" type="info" title={t('project.about.contacts.save_project_first')} />;
  }
  const needsVerification = contactsQuery.isError || !verifiedScope;
  const status = deletionUnverified ? <Alert type="warning" showIcon title={deletionUnverified}
    description={<div className="mt-3"><Button loading={contactsQuery.isFetching}
      onClick={() => void refreshAfterDelete()}>{t('project.about.contacts.refresh')}</Button></div>} /> :
    contactsQuery.isPending ? <Spin aria-label={t('project.about.contacts.loading')} /> :
    needsVerification ? <Alert type="warning" showIcon title={t('project.about.contacts.verify_failed')}
      description={<>
        {t('project.about.contacts.verify_hint')}
        <div className="mt-3"><Button className="!min-h-11" aria-label={t('project.about.contacts.retry_verification')} loading={contactsQuery.isFetching}
          onClick={() => void contactsQuery.refetch()}>{t('project.about.contacts.retry_verification')}</Button></div>
      </>} /> : undefined;
  return <>
    <ProjectExternalContactsSection contacts={contacts} projectDocumentId={scope.projectDocumentId}
      canManage={canManage && !isSaving} canAdd={mayManage} addDisabled={Boolean(deletionUnverified) || isSaving} addLoading={contactsQuery.isFetching}
      status={status} onAdd={() => void addContact()} onEdit={openEditor}
      onDelete={contact => { if (canManage && !savingRef.current) { setDeleteError(''); setDeleting(contact); } }} />
    <Modal title={t('project.about.contacts.delete_title')} open={Boolean(deleting) && canManage}
      onCancel={() => { if (!savingRef.current) setDeleting(null); }}
      onOk={() => void remove()} okText={t('project.about.contacts.delete_ok')} cancelText={t('common.cancel')}
      okButtonProps={{ danger: true }} confirmLoading={isSaving} cancelButtonProps={{ disabled: isSaving }}
      closable={!isSaving} mask={{ closable: !isSaving }} keyboard={!isSaving} destroyOnHidden>
      <p><Trans i18nKey="project.about.contacts.delete_question" values={{ name: deleting?.name }} components={{ strong: <strong style={{ overflowWrap: 'anywhere' }} /> }} /></p>
      <p>{t('project.about.contacts.delete_consequence')}</p>
      {deleteError ? <Alert type="error" showIcon title={deleteError} /> : null}
    </Modal>
    <Modal title={editing === 'new' ? t('project.about.contacts.add_title') : t('project.about.contacts.edit_title')}
      open={Boolean(editing) && canManage} onCancel={() => { if (!isSaving) setEditing(null); }}
      onOk={() => void save()} okText={t('project.about.contacts.save_ok')} cancelText={t('common.cancel')}
      confirmLoading={isSaving} cancelButtonProps={{ disabled: isSaving }} closable={!isSaving}
      mask={{ closable: !isSaving }} keyboard={!isSaving} destroyOnHidden>
      <Alert type="info" showIcon className="mb-4" title={t('project.about.contacts.no_account_title')}
        description={t('project.about.contacts.no_account_body')} />
      <Form form={form} layout="vertical" disabled={isSaving}>
        <Form.Item name="name" label={t('project.about.contacts.name')} rules={[{ required: true, whitespace: true, message: t('project.about.contacts.name_required') }]}>
          <Input maxLength={200} autoComplete="off" />
        </Form.Item>
        <Form.Item name="email" label={t('project.about.contacts.email')} rules={[{ type: 'email', message: t('project.about.contacts.email_invalid') }]}>
          <Input maxLength={254} autoComplete="off" />
        </Form.Item>
        <Form.Item name="role" label={t('project.about.contacts.role')} extra={t('project.about.contacts.role_hint')}>
          <Input maxLength={200} placeholder={t('project.about.contacts.role_placeholder')} />
        </Form.Item>
      </Form>
    </Modal>
  </>;
}
