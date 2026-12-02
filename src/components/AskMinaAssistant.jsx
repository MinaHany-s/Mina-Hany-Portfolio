import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Sparkles, X } from 'lucide-react';

const AskMinaAssistantPanel = lazy(() => import('./AskMinaAssistantPanel.jsx'));
const RobotHead = lazy(() => import('robot-heads').then((mod) => ({ default: mod.RobotHead })));

export default function AskMinaAssistant({ copy, language }) {
  const [open, setOpen] = useState(false);
  const [hasOpened, setHasOpened] = useState(false);
  const [engaged, setEngaged] = useState(false);
  const [showRobot, setShowRobot] = useState(false);
  const launcherRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    const enable = () => {
      if (!cancelled) setShowRobot(true);
    };
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(enable, { timeout: 1200 });
      return () => {
        cancelled = true;
        window.cancelIdleCallback(id);
      };
    }
    const timer = window.setTimeout(enable, 400);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  const openAssistant = () => {
    setHasOpened(true);
    setOpen(true);
  };

  const closeAssistant = () => {
    setOpen(false);
    requestAnimationFrame(() => launcherRef.current?.focus());
  };

  return <>
    {!open && <button
      className="ask-mina-launcher"
      type="button"
      ref={launcherRef}
      onClick={openAssistant}
      onPointerEnter={() => setEngaged(true)}
      onPointerLeave={() => setEngaged(false)}
      onFocus={() => setEngaged(true)}
      onBlur={() => setEngaged(false)}
      aria-label={copy.open}
      aria-haspopup="dialog"
      aria-expanded={open}
    >
      {showRobot ? (
        <Suspense fallback={<Sparkles size={20} aria-hidden="true" />}>
          <RobotHead
            shape="square"
            state="idle"
            size={42}
            color="#3a3d44"
            trimColor="#c4c9d2"
            screenColor="#176BFF"
            speed={0.75}
            paused={!engaged}
            interactive={false}
            aria-hidden="true"
          />
        </Suspense>
      ) : (
        <Sparkles size={20} aria-hidden="true" />
      )}
    </button>}
    {hasOpened && <Suspense fallback={open && <div className="ask-mina-panel-loading" role="status" aria-live="polite">
      <div className="ask-mina-panel-loading-heading">
        <span>{copy.name}</span>
        <button type="button" onClick={closeAssistant} aria-label={copy.close}><X size={18} /></button>
      </div>
      <span>{copy.loading}</span>
    </div>}>
      <AskMinaAssistantPanel
        copy={copy}
        language={language}
        open={open}
        onClose={closeAssistant}
      />
    </Suspense>}
  </>;
}
