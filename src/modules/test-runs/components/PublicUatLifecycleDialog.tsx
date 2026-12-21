import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Button, Form, Input, Modal, Spin, message } from 'antd';
import { toApiError } from '../../../config/http';
import { canReopenPublicUatSession, isPublicUatSessionExpired } from '../utils/publicUatSessionLifecycle';
import { usePublicUatManagementAccess, usePublicUatSessionActions } from '../hooks/usePublicUatSession';
import dayjs from 'dayjs';
import type { PublicUatSessionSummary } from '../../../types';
import { getPublicUatSessionStatus } from '../services/publicUatSessionsService';

export type PublicUatLifecycleTarget = { id: string; title: string; mode: 'reopen' | 'expiration' };
export function PublicUatLifecycleDialog({ target, onClose, projectId }: {
  target: PublicUatLifecycleTarget;
  onClose: () => void;
  projectId?: string;
}) {
  const { t } = useTranslation();
  const { reopen: reopenSession, isReopening, changeExpiration, isChangingExpiration } = usePublicUatSessionActions(projectId);
  const mayManage = usePublicUatManagementAccess(projectId);
  const pending = isReopening || isChangingExpiration;
  const submitting = useRef(false);
  const [session, setSession] = useState<PublicUatSessionSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [expiresAt, setExpiresAt] = useState('');
  const [error, setError] = useState('');
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [refreshVersion, setRefreshVersion] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setSession(null);
    setError('');
    getPublicUatSessionStatus(target.id).then(current => {
      if (!cancelled) {
        setSession(current);
        setNeedsRefresh(false);
        setExpiresAt(current?.expiresAt && dayjs(current.expiresAt).isAfter(dayjs())
          ? dayjs(current.expiresAt).format('YYYY-MM-DDTHH:mm') : '');
      }
    }).catch(failure => {
      if (!cancelled) {
        setError(t('execution.lifecycleDialog.refreshHint', { message: toApiError(failure).message }));
        setNeedsRefresh(true);
      }
    }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [target.id, refreshVersion]);
  const reopen = target.mode === 'reopen';
  const eligible = Boolean(session && (reopen ? canReopenPublicUatSession(session) : session.status !== 'draft'));
  const submit = async () => {
    if (loading || !session || !mayManage || !eligible || needsRefresh || submitting.current) return;
    const required = !reopen || session.status === 'expired' || isPublicUatSessionExpired(session);
    if ((required && !expiresAt) || (expiresAt && (!dayjs(expiresAt).isValid() || !dayjs(expiresAt).isAfter(dayjs())))) {
      setError(t('execution.lifecycleDialog.futureDate'));
      return;
    }
    submitting.current = true;
    setError('');
    try {
      const instant = expiresAt ? dayjs(expiresAt).toISOString() : undefined;
      if (reopen) await reopenSession({ testRunDocumentId: target.id, expiresAt: instant });
      else await changeExpiration({ testRunDocumentId: target.id, expiresAt: instant! });
      message.success(reopen ? t('execution.lifecycleDialog.reopened') : t('execution.lifecycleDialog.expirationUpdated'));
      onClose();
    } catch (failure) {
      // A transport failure can follow a committed write; require reconciliation.
      setNeedsRefresh(true);
      setError(t('execution.lifecycleDialog.refreshHint', { message: toApiError(failure).message }));
    } finally {
      submitting.current = false;
    }
  };
  return <Modal open title={reopen ? t('execution.lifecycleDialog.reopenTitle') : t('execution.lifecycleDialog.expirationTitle')}
    onCancel={() => { if (!submitting.current) onClose(); }} onOk={() => void submit()} confirmLoading={pending}
    cancelButtonProps={{ disabled: pending }} closable={!pending} mask={{ closable: false }}
    okText={reopen ? t('execution.lifecycleDialog.reopenTitle') : t('execution.lifecycleDialog.saveExpiration')}
    cancelText={t('execution.lifecycleDialog.cancel')} okButtonProps={{ disabled: loading || !eligible || !mayManage || needsRefresh }}>
    <p className="mb-3 break-words font-semibold">{target.title}</p>
    <Alert type="info" showIcon title={reopen
      ? t('execution.lifecycleDialog.reopenInfo')
      : t('execution.lifecycleDialog.expirationInfo')} />
    {loading ? <Spin className="my-4" /> : <Form layout="vertical" className="mt-4">
      <Form.Item label={t('execution.lifecycleDialog.expiryLabel')} htmlFor="uat-lifecycle-expiry" extra={t('execution.lifecycleDialog.expiryExtra')}>
        <Input id="uat-lifecycle-expiry" type="datetime-local" value={expiresAt} disabled={pending || needsRefresh}
          onChange={event => setExpiresAt(event.target.value)} />
      </Form.Item>
    </Form>}
    {!loading && !eligible && <Alert type="warning" showIcon title={reopen
      ? t('execution.lifecycleDialog.cannotReopen') : t('execution.lifecycleDialog.noActiveSession')} />}
    {error && <Alert className="mt-3" type="error" showIcon title={error} />}
    {needsRefresh && <Button className="mt-3" loading={loading} disabled={pending} onClick={() => setRefreshVersion(value => value + 1)}>{t('execution.lifecycleDialog.refreshStatus')}</Button>}
  </Modal>;
}
