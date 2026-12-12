import {useCallback, useEffect, useMemo, useState} from 'react';
import {ReloadOutlined, SearchOutlined} from '@ant-design/icons';
import {ContextBar} from '../components/ContextBar';
import {Notice} from '../components/Notice';
import {Spinner} from '../components/Spinner';
import type {Api, Profile, Run} from '../core';
import {explainError, isSessionExpired} from '../errors';
import {normalizeSearch, runPhase, runSummaryLine} from '../format';
import {t} from '../strings';
import type {TabContext} from '../tab-context';

type Props = {
  api: Api;
  profile: Profile;
  tab: TabContext;
  onHome: () => void;
  onOpenRun: (runId: string) => void;
  onSessionExpired: () => void;
};

type Scope = 'project' | 'all';

const updatedTime = (run: Run) => Date.parse(run.updatedAt || '') || 0;
const newestFirst = (a: Run, b: Run) => updatedTime(b) - updatedTime(a);

export function RunPicker({api, profile, tab, onHome, onOpenRun, onSessionExpired}: Props) {
  const [runs, setRuns] = useState<Run[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<Scope>('project');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setRuns(await api.listRuns());
    } catch (failure) {
      if (isSessionExpired(failure, 'runs')) {
        onSessionExpired();
        return;
      }
      setError(explainError(failure, 'runs'));
    } finally {
      setLoading(false);
    }
  }, [api, onSessionExpired]);

  useEffect(() => {
    void load();
  }, [load]);

  const projectKey = tab.kind === 'app' && tab.profile.id === profile.id ? tab.projectKey : undefined;
  const projectRuns = useMemo(
    () => (runs && projectKey ? runs.filter(run => normalizeSearch(run.project?.key) === normalizeSearch(projectKey)) : []),
    [runs, projectKey],
  );
  const hasScopeChoice = projectRuns.length > 0;
  const effectiveScope: Scope = hasScopeChoice ? scope : 'all';

  const visible = useMemo(() => {
    const base = effectiveScope === 'project' ? projectRuns : runs ?? [];
    const needle = normalizeSearch(query);
    if (!needle) return base;
    return base.filter(run => normalizeSearch([run.title, run.project?.name, run.project?.key].join(' ')).includes(needle));
  }, [effectiveScope, projectRuns, runs, query]);

  const groups = useMemo(() => {
    const sorted = [...visible].sort(newestFirst);
    const inProgress = sorted.filter(run => ['active', 'paused'].includes(runPhase(run)));
    const idle = sorted.filter(run => runPhase(run) === 'idle');
    const finished = sorted.filter(run => runPhase(run) === 'completed');
    return {open: [...inProgress, ...idle], finished};
  }, [visible]);

  const nothingLoaded = !loading && !error && runs !== null && runs.length === 0;
  const noMatches = !loading && runs !== null && runs.length > 0 && visible.length === 0;

  return (
    <div className="screen-with-bar">
      <ContextBar
        backLabel={t('common.home')}
        onBack={onHome}
        title={t('picker.title')}
        subtitle={t('picker.connectedTo', {label: profile.label})}
        focusKey="picker"
      />
      <main className="screen" aria-busy={loading}>
        {error && <Notice type="error" text={error} actionLabel={t('picker.refresh')} onAction={() => void load()} />}
        <div className="toolbar">
          <label className="field-label" htmlFor="run-search">
            {t('picker.search')}
          </label>
          <div className="search-field">
            <SearchOutlined aria-hidden="true" />
            <input id="run-search" className="input" type="search" autoComplete="off" value={query} onChange={event => setQuery(event.target.value)} />
          </div>
          {hasScopeChoice && (
            <div className="segmented" role="group" aria-label={t('picker.scope')}>
              <button type="button" className={scope === 'project' ? 'is-selected' : ''} aria-pressed={scope === 'project'} onClick={() => setScope('project')}>
                {t('picker.scopeProject', {n: projectRuns.length})}
              </button>
              <button type="button" className={scope === 'all' ? 'is-selected' : ''} aria-pressed={scope === 'all'} onClick={() => setScope('all')}>
                {t('picker.scopeAll', {n: runs?.length ?? 0})}
              </button>
            </div>
          )}
          <button type="button" className="btn btn-secondary" disabled={loading} onClick={() => void load()}>
            <ReloadOutlined aria-hidden="true" />
            {t('picker.refresh')}
          </button>
        </div>
        {loading && <Spinner label={t('picker.loading')} />}
        {nothingLoaded && <p className="empty-state">{t('picker.empty')}</p>}
        {noMatches && <p className="empty-state">{t('picker.noResults', {query: query.trim()})}</p>}
        {!loading && groups.open.length > 0 && <RunList runs={groups.open} onOpenRun={onOpenRun} />}
        {!loading && groups.finished.length > 0 && (
          <details className="finished-runs">
            <summary>{t('picker.finished', {n: groups.finished.length})}</summary>
            <RunList runs={groups.finished} onOpenRun={onOpenRun} />
          </details>
        )}
      </main>
    </div>
  );
}

function RunList({runs, onOpenRun}: {runs: Run[]; onOpenRun: (runId: string) => void}) {
  return (
    <ul className="run-list" aria-label={t('picker.listLabel')}>
      {runs.map(run => (
        <li key={run.documentId}>
          <button type="button" className="run-item" onClick={() => onOpenRun(run.documentId)}>
            <span className="run-title">{run.title}</span>
            <span className="run-meta">{runSummaryLine(run)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
