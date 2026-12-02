import React, { lazy, Suspense, useRef, useState } from 'react';
import { RobotHead } from 'robot-heads';
import { X } from 'lucide-react';

const AskMinaAssistantPanel = lazy(() => import('./AskMinaAssistantPanel.jsx'));

export default function AskMinaAssistant({ copy, language }) {
  const [open, setOpen] = useState(false);
  const [hasOpened, setHasOpened] = useState(false);
  const launcherRef = useRef(null);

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
      aria-label={copy.open}
      aria-haspopup="dialog"
      aria-expanded={open}
    >
      <RobotHead
        shape="square"
        state="idle"
        size={42}
        color="#3a3d44"
        trimColor="#c4c9d2"
        screenColor="#176BFF"
        speed={0.75}
        interactive={false}
        aria-hidden="true"
      />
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
