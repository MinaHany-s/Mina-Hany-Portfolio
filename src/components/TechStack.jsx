import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import usePrefersReducedMotion from '../hooks/usePrefersReducedMotion.js';
import { techStack } from '../data/techStack.js';
import TechStackFallback from './TechStackFallback.jsx';

const TechStackScene = lazy(() => import('./TechStackScene.jsx'));

class SceneErrorBoundary extends React.Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.error('The Tech Stack 3D scene failed; keeping its lightweight fallback visible.', error);
    this.props.onFailure();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

const MOBILE_STACK_QUERY = '(max-width: 620px)';

function useMobileStackLayout() {
  const [isMobile, setIsMobile] = useState(() => (
    typeof window !== 'undefined' && window.matchMedia(MOBILE_STACK_QUERY).matches
  ));

  useEffect(() => {
    const mediaQuery = window.matchMedia(MOBILE_STACK_QUERY);
    const updateLayout = () => setIsMobile(mediaQuery.matches);
    mediaQuery.addEventListener('change', updateLayout);
    updateLayout();
    return () => mediaQuery.removeEventListener('change', updateLayout);
  }, []);

  return isMobile;
}

function useSceneVisibility(sectionRef, disabled) {
  const [hasEntered, setHasEntered] = useState(false);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return undefined;
    if (disabled) {
      setHasEntered(false);
      setInView(false);
      return undefined;
    }
    if (!('IntersectionObserver' in window)) {
      setHasEntered(true);
      setInView(true);
      return undefined;
    }

    const observer = new IntersectionObserver(([entry]) => {
      setInView(entry.isIntersecting);
      if (entry.isIntersecting) setHasEntered(true);
    }, { rootMargin: '200px 0px' });
    observer.observe(section);
    return () => observer.disconnect();
  }, [disabled, sectionRef]);

  return { hasEntered, inView };
}

export default function TechStack({ copy }) {
  const sectionRef = useRef(null);
  const pointerRef = useRef({ x: 0, y: 0, active: false });
  const isMobile = useMobileStackLayout();
  const { hasEntered, inView } = useSceneVisibility(sectionRef, isMobile);
  const reduceMotion = usePrefersReducedMotion();
  const [sceneReady, setSceneReady] = useState(false);
  const [sceneFailed, setSceneFailed] = useState(false);

  const handlePointerMove = useCallback((event) => {
    if (event.pointerType !== 'mouse') return;
    const bounds = event.currentTarget.getBoundingClientRect();
    pointerRef.current.x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1;
    pointerRef.current.y = 1 - ((event.clientY - bounds.top) / bounds.height) * 2;
    pointerRef.current.active = true;
  }, []);
  const handlePointerLeave = useCallback(() => {
    pointerRef.current.active = false;
    pointerRef.current.x = 0;
    pointerRef.current.y = 0;
  }, []);
  const markSceneReady = useCallback(() => setSceneReady(true), []);
  const markSceneFailed = useCallback(() => setSceneFailed(true), []);

  return <section id="stack" className="stack-section" ref={sectionRef}>
    <header className="tech-stack-intro" data-reveal>
      <h2>{copy.title}</h2>
      <p>{copy.subtitle}</p>
    </header>
    {isMobile ? <ul className="tech-stack-mobile-grid" aria-label={copy.title}>
      {techStack.map((skill, index) => <React.Fragment key={skill.name}>
        <li className="tech-stack-mobile-card">
          <span
            className="tech-stack-mobile-icon"
            style={{ '--brand-color': skill.icon?.hex ? `#${skill.icon.hex}` : '#c4c9d0' }}
            aria-hidden="true"
          >
            {skill.icon ? (
              <svg viewBox="0 0 24 24" focusable="false">
                <path d={skill.icon.path} />
              </svg>
            ) : (
              <span>{skill.textIcon}</span>
            )}
          </span>
          <span className="tech-stack-mobile-name">{skill.name}</span>
        </li>
        {index === Math.floor(techStack.length / 2) && <li className="tech-stack-mobile-mark" aria-hidden="true">
          <img src="/assets/mina-hany-mark.svg" alt="" width="44" height="44" decoding="async" />
        </li>}
      </React.Fragment>)}
    </ul> : <div
      className={`tech-orbit-stage${sceneReady ? ' is-scene-ready' : ''}`}
      role="group"
      aria-label={copy.title}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      <TechStackFallback skills={techStack} />
      {hasEntered && !sceneFailed && !sceneReady && <div
        className="tech-orbit-loading"
        role="status"
        aria-live="polite"
      >
        <span className="tech-orbit-loading-ring" aria-hidden="true" />
        <span className="tech-orbit-loading-ring is-inner" aria-hidden="true" />
        <span className="tech-orbit-loading-core" aria-hidden="true" />
        <span className="tech-orbit-loading-label">{copy.loading}</span>
      </div>}
      {hasEntered && <SceneErrorBoundary onFailure={markSceneFailed}>
        <Suspense fallback={null}>
          <TechStackScene
            skills={techStack}
            pointerRef={pointerRef}
            inView={inView}
            reduceMotion={reduceMotion}
            onReady={markSceneReady}
            onFailure={markSceneFailed}
          />
        </Suspense>
      </SceneErrorBoundary>}
    </div>}
    {!isMobile && <ul className="tech-stack-accessible-list" aria-label={copy.title}>
      {techStack.map((skill) => <li key={skill.name}>{skill.name}</li>)}
      <li>Git &amp; GitHub</li>
    </ul>}
  </section>;
}
