import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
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

function useSceneVisibility(sectionRef) {
  const [hasEntered, setHasEntered] = useState(false);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section || !('IntersectionObserver' in window)) return undefined;

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      import('./TechStackScene.jsx').catch((error) => {
        console.error('The Tech Stack 3D scene could not be preloaded.', error);
      });
    }, { rootMargin: '400px 0px' });
    observer.observe(section);
    return () => observer.disconnect();
  }, [sectionRef]);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return undefined;
    if (!('IntersectionObserver' in window)) {
      setHasEntered(true);
      setInView(true);
      return undefined;
    }

    const observer = new IntersectionObserver(([entry]) => {
      setInView(entry.isIntersecting);
      if (entry.isIntersecting) setHasEntered(true);
    }, { rootMargin: '180px 0px' });
    observer.observe(section);
    return () => observer.disconnect();
  }, [sectionRef]);

  return { hasEntered, inView };
}

export default function TechStack({ copy }) {
  const sectionRef = useRef(null);
  const pointerRef = useRef({ x: 0, y: 0, active: false });
  const { hasEntered, inView } = useSceneVisibility(sectionRef);
  const reduceMotion = useReducedMotion();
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
    <div
      className={`tech-orbit-stage${sceneReady ? ' is-scene-ready' : ''}`}
      role="group"
      aria-label={copy.title}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      <TechStackFallback skills={techStack} />
      {hasEntered && !sceneFailed && <div
        className={`tech-orbit-loading${sceneReady ? ' is-done' : ''}`}
        role="status"
        aria-live="polite"
        aria-hidden={sceneReady}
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
    </div>
    <ul className="tech-stack-accessible-list" aria-label={copy.title}>
      {techStack.map((skill) => <li key={skill.name}>{skill.name}</li>)}
      <li>Git &amp; GitHub</li>
    </ul>
  </section>;
}
