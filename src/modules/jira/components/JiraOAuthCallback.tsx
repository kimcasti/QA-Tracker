import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Card, Spin } from 'antd';
import { jiraOAuthService } from '../services/jiraOAuthService';

export default function JiraOAuthCallback() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const cache = useQueryClient();
  const started = useRef(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const params = new URLSearchParams(window.location.search);
    const data = { code: params.get('code') || undefined, state: params.get('state') || undefined, error: params.get('error') || undefined };
    // Remove the one-use code from browser history before any API call.
    window.history.replaceState(window.history.state, '', window.location.pathname);
    if (!data.state) { setError(t('settings.jira.callback.no_pending')); return; }
    void jiraOAuthService.complete(data).then(async () => {
      await cache.invalidateQueries({ queryKey: ['jira-oauth'] });
      navigate('/settings/integrations', { replace: true });
    }).catch(error => setError(error instanceof Error ? error.message : t('settings.jira.callback.failed')));
  }, [cache, navigate, t]);
  return <main className="min-h-screen bg-slate-50 px-4 py-10"><Card title={t('settings.jira.callback.title')} className="mx-auto max-w-xl">
    {error ? <Alert type="error" title={t('settings.jira.callback.failed_title')} description={error} action={<Button onClick={() => navigate('/settings/integrations', { replace: true })}>{t('common.back')}</Button>} /> : <Spin description={t('settings.jira.callback.checking')}><div className="h-24" /></Spin>}
  </Card></main>;
}
