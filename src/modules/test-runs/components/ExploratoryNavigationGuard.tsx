import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { Modal } from 'antd';
import { useBlocker } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

type NavigationAction = () => void;
interface ExploratoryNavigationContextValue {
  setDirty: (dirty: boolean) => void;
  guardAction: (action: NavigationAction) => void;
}
const immediateAction = (action: NavigationAction) => action();
const NavigationContext = createContext<ExploratoryNavigationContextValue>({
  setDirty: () => undefined,
  guardAction: immediateAction,
});

/** Standalone views keep their local/back/reload guards; the app provider also guards SPA routes. */
export const useExploratoryNavigationGuard = () => useContext(NavigationContext);

/** Must be mounted within the application's data router. No drafts or evidence enter storage. */
export function ExploratoryNavigationGuardProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const dirtyRef = useRef(false);
  const [pendingAction, setPendingAction] = useState<NavigationAction | null>(null);
  const setDirty = useCallback((value: boolean) => { dirtyRef.current = value; }, []);
  const blocker = useBlocker(useCallback(({ currentLocation, nextLocation }) =>
    dirtyRef.current && (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search), []));
  const guardAction = useCallback((action: NavigationAction) => {
    if (!dirtyRef.current) action();
    else setPendingAction(current => current || action);
  }, []);
  const value = useMemo(() => ({ setDirty, guardAction }), [setDirty, guardAction]);
  const cancel = () => {
    setPendingAction(null);
    if (blocker.state === 'blocked') blocker.reset();
  };
  const proceed = () => {
    setDirty(false);
    if (pendingAction) {
      const action = pendingAction;
      setPendingAction(null);
      if (blocker.state === 'blocked') blocker.reset();
      action();
    } else if (blocker.state === 'blocked') blocker.proceed();
  };
  return <NavigationContext.Provider value={value}>
    {children}
    <Modal
      title={t('execution.navGuard.title')}
      open={Boolean(pendingAction) || blocker.state === 'blocked'}
      okText={t('execution.navGuard.ok')}
      okButtonProps={{ className: 'en-confirm-primary' }}
      cancelText={t('execution.navGuard.cancel')}
      onOk={proceed}
      onCancel={cancel}
      destroyOnHidden
    >
      <p>{t('execution.navGuard.body')}</p>
    </Modal>
  </NavigationContext.Provider>;
}
