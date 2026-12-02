import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react';

const ProjectsScene = lazy(() => import('./ProjectsScene'));

const MOBILE_GALLERY_QUERY = '(max-width: 760px), (hover: none) and (pointer: coarse)';

function canUseWebGL() {
  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!context) return false;
    context.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

function CarouselControls({ projects, activeIndex, setActiveIndex, copy, mobile = false }) {
  const previous = () => setActiveIndex((activeIndex - 1 + projects.length) % projects.length);
  const next = () => setActiveIndex((activeIndex + 1) % projects.length);

  return (
    <div className={`project-carousel-controls${mobile ? ' is-mobile' : ''}`}>
      <button
        className="project-carousel-arrow project-carousel-arrow--previous"
        type="button"
        aria-label={copy.previousProject}
        onClick={previous}
      >
        <ArrowLeft aria-hidden="true" />
      </button>
      <div className="project-carousel-pagination" aria-label={copy.projectPagination} dir="ltr">
        {projects.map((project, index) => (
          <button
            className={`project-carousel-dot${index === activeIndex ? ' is-active' : ''}`}
            type="button"
            key={project.name}
            aria-label={copy.showProject.replace('{name}', project.name)}
            aria-current={index === activeIndex ? 'true' : undefined}
            onClick={() => setActiveIndex(index)}
          />
        ))}
      </div>
      <button
        className="project-carousel-arrow project-carousel-arrow--next"
        type="button"
        aria-label={copy.nextProject}
        onClick={next}
      >
        <ArrowRight aria-hidden="true" />
      </button>
    </div>
  );
}

function useSwipeHandlers(setActiveIndex, projectCount) {
  const dragStart = useRef(null);

  const onPointerDown = useCallback((event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (event.target instanceof Element && event.target.closest('button, a')) return;
    dragStart.current = { x: event.clientX, y: event.clientY };
  }, []);

  const onPointerUp = useCallback((event) => {
    if (!dragStart.current) return;
    const deltaX = event.clientX - dragStart.current.x;
    const deltaY = event.clientY - dragStart.current.y;
    dragStart.current = null;
    if (Math.abs(deltaX) < 48 || Math.abs(deltaX) < Math.abs(deltaY) * 1.15) return;
    setActiveIndex((index) => (index + (deltaX < 0 ? 1 : -1) + projectCount) % projectCount);
  }, [projectCount, setActiveIndex]);

  const clearDrag = useCallback(() => {
    dragStart.current = null;
  }, []);

  return {
    onPointerDown,
    onPointerUp,
    onPointerCancel: clearDrag,
    onLostPointerCapture: clearDrag,
  };
}

function MobileProjectCarousel({ projects, activeIndex, setActiveIndex, copy, onOpen, webglFallback }) {
  const project = projects[activeIndex];
  const swipeHandlers = useSwipeHandlers(setActiveIndex, projects.length);
  const [imageStatuses, setImageStatuses] = useState({});
  const imageStatus = imageStatuses[project.image] || 'loading';
  const imageFailed = imageStatus === 'error';

  return (
    <div
      className={`project-mobile-carousel${webglFallback ? ' project-no-webgl' : ''}`}
      {...swipeHandlers}
    >
      <div
        className={`project-mobile-preview${imageStatus === 'loaded' ? ' is-loaded' : imageFailed ? ' has-error' : ' is-loading'}`}
        aria-busy={imageStatus === 'loading'}
      >
        {imageStatus !== 'loaded' && (
          <div className={`project-preview-loading${imageFailed ? ' is-error' : ''}`} role="status" aria-live="polite">
            {!imageFailed && <span className="project-loading-orbit" aria-hidden="true"><span /></span>}
            <span>{imageFailed ? copy.previewUnavailable : copy.loading}</span>
          </div>
        )}
        <img
          src={project.image}
          alt={`${project.name} project preview`}
          loading="lazy"
          decoding="async"
          onLoad={() => setImageStatuses((current) => ({ ...current, [project.image]: 'loaded' }))}
          onError={() => setImageStatuses((current) => ({ ...current, [project.image]: 'error' }))}
          aria-hidden={imageFailed}
        />
      </div>
      <article className="project-mobile-card">
        <h3 dir="ltr">{project.name}</h3>
        <p>{project.summary}</p>
        <ul className="project-card-tech" aria-label={copy.technologies}>
          {project.stack.map((technology) => <li key={technology} dir="ltr">{technology}</li>)}
        </ul>
        <button
          className="project-card-open"
          type="button"
          onClick={(event) => onOpen(project, event.currentTarget, false)}
        >
          {copy.explore}
          <ArrowUpRight aria-hidden="true" />
        </button>
      </article>
      <CarouselControls
        projects={projects}
        activeIndex={activeIndex}
        setActiveIndex={setActiveIndex}
        copy={copy}
        mobile
      />
    </div>
  );
}

export default function ProjectsGallery({ projects, copy, onOpen, reduceMotion }) {
  const stageRef = useRef(null);
  const overlayRefs = useRef({});
  const groupRefs = useRef({});
  const [activeIndex, setActiveIndex] = useState(0);
  const [shouldLoadScene, setShouldLoadScene] = useState(false);
  const [sceneVisible, setSceneVisible] = useState(false);
  const [isMobile, setIsMobile] = useState(() => (
    typeof window !== 'undefined' && window.matchMedia(MOBILE_GALLERY_QUERY).matches
  ));
  const [webglChecked, setWebglChecked] = useState(false);
  const [webglSupported, setWebglSupported] = useState(false);
  const swipeHandlers = useSwipeHandlers(setActiveIndex, projects.length);

  const handleSceneReady = useCallback(() => {}, []);

  useEffect(() => {
    const mediaQuery = window.matchMedia(MOBILE_GALLERY_QUERY);
    const update = () => setIsMobile(mediaQuery.matches);
    mediaQuery.addEventListener('change', update);
    update();
    return () => mediaQuery.removeEventListener('change', update);
  }, []);

  const useScene = !isMobile && (!webglChecked || webglSupported);

  useEffect(() => {
    if (isMobile || !stageRef.current) return undefined;
    if (!('IntersectionObserver' in window)) {
      const ok = canUseWebGL();
      setWebglChecked(true);
      setWebglSupported(ok);
      if (ok) {
        setSceneVisible(true);
        setShouldLoadScene(true);
      }
      return undefined;
    }
    const observer = new IntersectionObserver(([entry]) => {
      setSceneVisible(entry.isIntersecting);
      if (entry.isIntersecting) {
        if (!webglChecked) {
          const ok = canUseWebGL();
          setWebglChecked(true);
          setWebglSupported(ok);
          if (ok) setShouldLoadScene(true);
        } else if (webglSupported) {
          setShouldLoadScene(true);
        }
      }
    }, { rootMargin: '240px 0px' });
    observer.observe(stageRef.current);
    return () => observer.disconnect();
  }, [isMobile, webglChecked, webglSupported]);

  const setProjectIndex = useCallback((indexOrUpdater) => {
    setActiveIndex(indexOrUpdater);
  }, []);

  if (!useScene) {
    return (
      <MobileProjectCarousel
        projects={projects}
        activeIndex={activeIndex}
        setActiveIndex={setProjectIndex}
        copy={copy}
        onOpen={onOpen}
        webglFallback
      />
    );
  }

  return (
    <div
      className="project-gallery-stage"
      ref={stageRef}
      {...swipeHandlers}
    >
      {shouldLoadScene && (
        <Suspense fallback={<div className="project-gallery-loading" role="status" aria-live="polite">
          <div className="project-loading-content">
            <span className="project-loading-orbit" aria-hidden="true"><span /></span>
            <span>{copy.loading}</span>
          </div>
        </div>}>
          <ProjectsScene
            projects={projects}
            activeIndex={activeIndex}
            groupRefs={groupRefs}
            overlayRefs={overlayRefs}
            isVisible={sceneVisible}
            reduceMotion={reduceMotion}
            onOpen={onOpen}
            onReady={handleSceneReady}
          />
        </Suspense>
      )}
      <div className="project-gallery-overlays" aria-hidden="false">
        {projects.map((project, index) => (
          <article
            className={`project-card-overlay${index === activeIndex ? ' is-active' : ' is-side'}`}
            key={project.name}
            ref={(element) => { overlayRefs.current[project.id] = element; }}
            aria-hidden={index !== activeIndex}
          >
            <h3 dir="ltr">{project.name}</h3>
            <p>{project.summary}</p>
            <ul className="project-card-tech" aria-label={copy.technologies}>
              {project.stack.map((technology) => <li key={technology} dir="ltr">{technology}</li>)}
            </ul>
            <button
              className="project-card-open"
              type="button"
              tabIndex={index === activeIndex ? 0 : -1}
              onClick={(event) => onOpen(project, event.currentTarget, false)}
            >
              {copy.explore}
              <ArrowUpRight aria-hidden="true" />
            </button>
          </article>
        ))}
      </div>
      <CarouselControls
        projects={projects}
        activeIndex={activeIndex}
        setActiveIndex={setProjectIndex}
        copy={copy}
      />
    </div>
  );
}
