import { useCallback, useEffect, useRef, useState } from 'react';
import { currentLocale, tr } from '../i18n/format';

type RecognitionResult = { isFinal: boolean; [index: number]: { transcript: string } };
type RecognitionEvent = { resultIndex: number; results: ArrayLike<RecognitionResult> };
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
  onsoundstart: (() => void) | null;
  onspeechstart: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionConstructor = new () => Recognition;
function recognitionConstructor() {
  if (typeof window === 'undefined') return undefined;
  const browser = window as typeof window & {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return browser.SpeechRecognition || browser.webkitSpeechRecognition;
}

const NO_RESULT_TIMEOUT_MS = 15000;
function isEdge() {
  return typeof navigator !== 'undefined' && /\bEdg\//.test(navigator.userAgent);
}
function noResultMessage(heard: boolean, edge: boolean) {
  if (heard) {
    return edge
      ? tr('execution.voice.heardEdge')
      : tr('execution.voice.heard');
  }
  return edge
    ? tr('execution.voice.noTextEdge')
    : tr('execution.voice.noText');
}

// Browser recognition is shared: a new field invalidates the previous session.
let cancelActive: (() => void) | undefined;
const ERROR_KEYS: Record<string, string> = {
  'not-allowed': 'execution.voice.error.notAllowed',
  'service-not-allowed': 'execution.voice.error.serviceNotAllowed',
  'audio-capture': 'execution.voice.error.audioCapture',
  'no-speech': 'execution.voice.error.noSpeech',
  network: 'execution.voice.error.network',
  'language-not-supported': 'execution.voice.error.languageNotSupported',
};

export function useSpeechRecognition({ onFinal, canListen, disabled, sessionKey }: {
  onFinal: (text: string) => void;
  canListen: () => boolean;
  disabled?: boolean;
  sessionKey?: unknown;
}) {
  const [status, setStatus] = useState<'idle' | 'starting' | 'listening' | 'stopping'>('idle');
  const [interim, setInterim] = useState('');
  const [error, setError] = useState('');
  const current = useRef<Recognition | null>(null);
  const stopTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const noResultTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latest = useRef({ onFinal, canListen, disabled, sessionKey });
  latest.current = { onFinal, canListen, disabled, sessionKey };
  const cancel = useCallback(() => {
    clearTimeout(stopTimer.current);
    stopTimer.current = undefined;
    clearTimeout(noResultTimer.current);
    noResultTimer.current = undefined;
    const instance = current.current;
    current.current = null;
    if (cancelActive === cancel) cancelActive = undefined;
    if (instance) {
      instance.onresult = instance.onerror = instance.onend = instance.onstart = null;
      instance.onsoundstart = instance.onspeechstart = null;
      try { instance.abort(); } catch { /* Already ended. */ }
    }
    setStatus('idle');
    setInterim('');
  }, []);

  useEffect(() => cancel, [cancel, sessionKey]);
  useEffect(() => { if (disabled) cancel(); }, [disabled, cancel]);

  const start = () => {
    const Constructor = recognitionConstructor();
    if (!Constructor || latest.current.disabled || !latest.current.canListen()) return;
    cancelActive?.();
    setError('');
    setInterim('');
    const key = latest.current.sessionKey;
    const seen = new Set<number>();
    let instance: Recognition;
    try { instance = new Constructor(); } catch {
      setError(tr('execution.voice.error.constructor'));
      return;
    }
    current.current = instance;
    cancelActive = cancel;
    const valid = () => current.current === instance && !latest.current.disabled
      && latest.current.sessionKey === key && latest.current.canListen();
    instance.lang = currentLocale();
    instance.continuous = true;
    instance.interimResults = true;
    let heard = false;
    let gotResult = false;
    const armNoResultTimer = () => {
      clearTimeout(noResultTimer.current);
      if (gotResult) { noResultTimer.current = undefined; return; }
      noResultTimer.current = setTimeout(() => {
        noResultTimer.current = undefined;
        if (current.current !== instance) return;
        setError(noResultMessage(heard, isEdge()));
        cancel();
      }, NO_RESULT_TIMEOUT_MS);
    };
    const markHeard = () => { if (current.current === instance) heard = true; };
    instance.onsoundstart = markHeard;
    instance.onspeechstart = markHeard;
    instance.onstart = () => {
      if (current.current !== instance) return;
      if (valid()) {
        if (!stopTimer.current) {
          setStatus('listening');
          armNoResultTimer();
        }
      } else cancel();
    };
    instance.onresult = event => {
      if (current.current !== instance) return;
      if (!valid()) { cancel(); return; }
      gotResult = true;
      clearTimeout(noResultTimer.current);
      noResultTimer.current = undefined;
      const pending: string[] = [];
      for (let i = 0; i < event.results.length; i += 1) {
        const result = event.results[i];
        if (result.isFinal) {
          if (!seen.has(i)) {
            seen.add(i);
            const text = result[0]?.transcript.trim();
            if (text) latest.current.onFinal(text);
          }
        } else pending.push(result[0]?.transcript || '');
      }
      setInterim(pending.join(' '));
    };
    instance.onerror = event => {
      if (current.current !== instance) return;
      if (event.error !== 'aborted') {
        const base = tr(ERROR_KEYS[event.error] ?? 'execution.voice.error.generic');
        setError(event.error === 'network' && isEdge() ? base + tr('execution.voice.edgeHint') : base);
      }
      cancel();
    };
    instance.onend = () => { if (current.current === instance) cancel(); };
    setStatus('starting');
    try { instance.start(); } catch {
      setError(tr('execution.voice.error.start'));
      cancel();
      return;
    }
    // start() may have synchronously ended/cancelled the session (onstart/onerror).
    if (current.current === instance && !stopTimer.current) armNoResultTimer();
  };
  const stop = () => {
    if (!current.current || status === 'stopping') return;
    clearTimeout(noResultTimer.current);
    noResultTimer.current = undefined;
    setStatus('stopping');
    stopTimer.current = setTimeout(() => {
      setError(tr('execution.voice.error.stopTimeout'));
      cancel();
    }, 8000);
    try { current.current.stop(); } catch { cancel(); }
  };
  return { supported: Boolean(recognitionConstructor()), status, interim, error, start, stop, cancel };
}
