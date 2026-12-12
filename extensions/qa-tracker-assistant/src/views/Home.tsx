import {useEffect, useRef, useState} from 'react';
import type React from 'react';
import {DisconnectOutlined, FolderOpenOutlined, LoginOutlined, UnorderedListOutlined} from '@ant-design/icons';
import {FontSizeControl} from '../components/FontSizeControl';
import {Notice, type NoticeData} from '../components/Notice';
import {PROFILES, type Profile} from '../core';
import {useFocusOnChange} from '../hooks';
import {t} from '../strings';
import type {TabContext} from '../tab-context';
import {resolveUatLink} from '../uat-link';

type Props = {
  tab: TabContext;
  /** Entorno al que ya hay una conexión de QA Tracker abierta, si existe. */
  connectedProfile?: Profile;
  notice: NoticeData | null;
  onCloseNotice: () => void;
  onOpenUat: (url: string) => Promise<void>;
  onConnect: (profile: Profile, acknowledged: boolean) => Promise<void>;
  onChooseRun: () => void;
  onDisconnect: () => void;
  version: string;
};

export function Home({tab, connectedProfile, notice, onCloseNotice, onOpenUat, onConnect, onChooseRun, onDisconnect, version}: Props) {
  const heading = useFocusOnChange<HTMLHeadingElement>('home');
  return (
    <main className="screen">
      <div className="screen-header">
        <h1 className="screen-title" ref={heading} tabIndex={-1}>
          {t('home.title')}
        </h1>
        <FontSizeControl />
      </div>
      {notice && <Notice {...notice} onClose={onCloseNotice} />}
      <UatCard tab={tab} onOpenUat={onOpenUat} />
      <ExplorerCard tab={tab} connectedProfile={connectedProfile} onConnect={onConnect} onChooseRun={onChooseRun} onDisconnect={onDisconnect} />
      <footer className="app-footer">{version ? t('app.footer', {version}) : t('app.name')}</footer>
    </main>
  );
}

function UatCard({tab, onOpenUat}: {tab: TabContext; onOpenUat: (url: string) => Promise<void>}) {
  const [url, setUrl] = useState('');
  const [opening, setOpening] = useState(false);
  const busy = useRef(false);
  const alive = useRef(true);
  useEffect(() => () => void (alive.current = false), []);

  const trimmed = url.trim();
  const valid = !!resolveUatLink(url, PROFILES);
  const invalid = !!trimmed && !valid;

  async function open(link: string) {
    if (busy.current) return;
    busy.current = true;
    setOpening(true);
    try {
      await onOpenUat(link);
    } finally {
      busy.current = false;
      if (alive.current) setOpening(false);
    }
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (valid) void open(trimmed);
  }

  return (
    <section className="card" aria-labelledby="uat-card-title" aria-busy={opening}>
      <h2 id="uat-card-title">{t('home.uat.title')}</h2>
      <p className="card-help">{t('home.uat.description')}</p>
      {tab.kind === 'uat' && (
        <div className="highlight">
          <p>{t('home.uat.tabDetected')}</p>
          <button type="button" className="btn btn-primary" disabled={opening} onClick={() => void open(tab.url)}>
            <FolderOpenOutlined aria-hidden="true" />
            {opening ? t('home.uat.opening') : t('home.uat.openThisTab')}
          </button>
        </div>
      )}
      <form onSubmit={submit} noValidate>
        <label className="field-label" htmlFor="uat-link">
          {t('home.uat.linkLabel')}
        </label>
        <input
          id="uat-link"
          className="input"
          type="text"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          placeholder={t('home.uat.linkPlaceholder')}
          value={url}
          disabled={opening}
          aria-invalid={invalid}
          aria-describedby={invalid ? 'uat-link-error' : undefined}
          onChange={event => setUrl(event.target.value)}
        />
        {invalid && (
          <p id="uat-link-error" className="field-error">
            {t('home.uat.invalidLink')}
          </p>
        )}
        <button type="submit" className="btn btn-primary btn-block" disabled={!valid || opening}>
          <FolderOpenOutlined aria-hidden="true" />
          {opening ? t('home.uat.opening') : t('home.uat.open')}
        </button>
      </form>
    </section>
  );
}

type ExplorerCardProps = {
  tab: TabContext;
  connectedProfile?: Profile;
  onConnect: (profile: Profile, acknowledged: boolean) => Promise<void>;
  onChooseRun: () => void;
  onDisconnect: () => void;
};

function ExplorerCard({tab, connectedProfile, onConnect, onChooseRun, onDisconnect}: ExplorerCardProps) {
  const [acknowledged, setAcknowledged] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const alive = useRef(true);
  useEffect(() => () => void (alive.current = false), []);

  const detected = tab.kind === 'app' ? tab.profile : undefined;
  useEffect(() => setAcknowledged(false), [detected?.id]);

  async function connect() {
    if (!detected || connecting) return;
    setConnecting(true);
    try {
      await onConnect(detected, acknowledged);
    } finally {
      if (alive.current) setConnecting(false);
    }
  }

  return (
    <section className="card" aria-labelledby="explorer-card-title" aria-busy={connecting}>
      <h2 id="explorer-card-title">{t('home.explorer.title')}</h2>
      <p className="card-help">{t('home.explorer.description')}</p>
      {connectedProfile ? (
        <>
          <p className="status-line">{t('home.explorer.connected', {label: connectedProfile.label})}</p>
          <div className="button-row">
            <button type="button" className="btn btn-primary" onClick={onChooseRun}>
              <UnorderedListOutlined aria-hidden="true" />
              {t('home.explorer.chooseRun')}
            </button>
            <button type="button" className="btn btn-secondary" onClick={onDisconnect}>
              <DisconnectOutlined aria-hidden="true" />
              {t('home.explorer.disconnect')}
            </button>
          </div>
        </>
      ) : (
        <>
          {detected ? (
            <>
              <p className="status-line">{t('home.explorer.detected', {label: detected.label})}</p>
              {detected.production && (
                <label className="check-row">
                  <input type="checkbox" checked={acknowledged} disabled={connecting} onChange={event => setAcknowledged(event.target.checked)} />
                  <span>{t('home.explorer.ack')}</span>
                </label>
              )}
            </>
          ) : (
            <ul className="steps">
              <li>{t('home.explorer.step1')}</li>
              <li>{t('home.explorer.step2')}</li>
            </ul>
          )}
          <button
            type="button"
            className="btn btn-primary btn-block"
            disabled={!detected || connecting || (!!detected?.production && !acknowledged)}
            onClick={() => void connect()}
          >
            <LoginOutlined aria-hidden="true" />
            {connecting ? t('home.explorer.connecting') : t('home.explorer.connect')}
          </button>
        </>
      )}
    </section>
  );
}
