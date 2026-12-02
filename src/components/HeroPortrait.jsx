import React, { useEffect, useRef } from 'react';
import { Mosaic } from 'image-to-mosaic';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const smoothstep = (value) => value * value * (3 - 2 * value);

const tileNoise = (index, salt) => {
  let value = Math.imul(index + 1, 374761393) + salt;
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  value ^= value >>> 16;
  return (value >>> 0) / 4294967295;
};

export default function HeroPortrait({ alt }) {
  const frameRef = useRef(null);
  const imageRef = useRef(null);
  const mosaicRef = useRef(null);

  useEffect(() => {
    const frame = frameRef.current;
    const image = imageRef.current;
    const target = mosaicRef.current;
    if (!frame || !image || !target) return undefined;

    const pointer = { x: 0, y: 0, targetX: 0, targetY: 0, hovered: false, touching: false };
    let instance = null;
    let tileStates = [];
    let frameId = 0;
    let previousTime = 0;
    let mounted = true;
    let errorReported = false;
    let tileObserver = null;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function requestRender() {
      if (!frameId && tileStates.length) frameId = window.requestAnimationFrame(render);
    }

    function render(time) {
      frameId = 0;
      if (!mounted || !tileStates.length) return;
      const delta = previousTime ? Math.min(time - previousTime, 40) : 16;
      previousTime = time;
      const pointerEase = reduceMotion ? 1 : 1 - Math.exp(-delta / 42);
      pointer.x += (pointer.targetX - pointer.x) * pointerEase;
      pointer.y += (pointer.targetY - pointer.y) * pointerEase;

      const bounds = frame.getBoundingClientRect();
      const reachBase = clamp(Math.min(bounds.width, bounds.height) * 0.34, 96, 165);
      const settleEase = reduceMotion ? 1 : 1 - Math.exp(-delta / (pointer.hovered ? 54 : 150));
      let unsettled = Math.hypot(pointer.targetX - pointer.x, pointer.targetY - pointer.y) > 0.2;

      for (const tile of tileStates) {
        let targetX = 0;
        let targetY = 0;
        let targetRotation = 0;

        if (pointer.hovered) {
          const dx = tile.centerX - pointer.x;
          const dy = tile.centerY - pointer.y;
          const distance = Math.hypot(dx * 0.92, dy * 1.06);
          const reach = reachBase + tile.reachOffset;
          const influence = smoothstep(clamp((reach - distance) / reach, 0, 1));
          const angle = Math.atan2(dy, dx) + tile.angleBias;
          const displacement = 38 * influence * tile.strength;
          targetX = Math.cos(angle) * displacement;
          targetY = Math.sin(angle) * displacement;
          targetRotation = tile.rotation * influence;
        }

        tile.x += (targetX - tile.x) * settleEase;
        tile.y += (targetY - tile.y) * settleEase;
        tile.rotationNow += (targetRotation - tile.rotationNow) * settleEase;
        if (Math.abs(targetX - tile.x) > 0.05
          || Math.abs(targetY - tile.y) > 0.05
          || Math.abs(targetRotation - tile.rotationNow) > 0.03) {
          unsettled = true;
        }

        if (Math.abs(tile.x) < 0.05
          && Math.abs(tile.y) < 0.05
          && Math.abs(tile.rotationNow) < 0.03
          && Math.abs(targetX) < 0.05
          && Math.abs(targetY) < 0.05
          && Math.abs(targetRotation) < 0.03) {
          tile.x = 0;
          tile.y = 0;
          tile.rotationNow = 0;
          tile.element.style.removeProperty('transform');
        } else {
          tile.element.style.transform = `translate3d(${tile.x.toFixed(2)}px, ${tile.y.toFixed(2)}px, 0) rotate(${tile.rotationNow.toFixed(2)}deg)`;
        }
      }

      if (unsettled) requestRender();
      else previousTime = 0;
    }

    const refreshTiles = () => {
      if (!mounted || !instance) return;
      const elements = [...target.querySelectorAll('.mosaic-tile')];
      if (!elements.length || (tileStates.length === elements.length
        && tileStates.every((tile, index) => tile.element === elements[index]))) return;
      tileStates = elements.map((element, index) => {
        const reachNoise = tileNoise(index, 13);
        const angleNoise = tileNoise(index, 37);
        const strengthNoise = tileNoise(index, 71);
        const rotationNoise = tileNoise(index, 109);
        element.style.transition = 'none';
        element.style.transform = 'none';
        element.style.pointerEvents = 'none';
        return {
          element,
          centerX: Number.parseFloat(element.style.left) + Number.parseFloat(element.style.width) / 2,
          centerY: Number.parseFloat(element.style.top) + Number.parseFloat(element.style.height) / 2,
          reachOffset: (reachNoise - 0.5) * 48,
          angleBias: (angleNoise - 0.5) * 0.7,
          strength: 0.7 + strengthNoise * 0.6,
          rotation: (rotationNoise - 0.5) * 8,
          x: 0,
          y: 0,
          rotationNow: 0,
        };
      });
      frame.classList.add('has-mosaic');
      previousTime = 0;
      requestRender();
    };

    const reportError = (error) => {
      if (errorReported) return;
      errorReported = true;
      console.error('Unable to render the interactive hero mosaic.', error);
    };

    const pointerMove = (event) => {
      if (event.pointerType === 'touch' && !pointer.touching) return;
      if (event.pointerType !== 'mouse' && event.pointerType !== 'touch') return;
      const bounds = frame.getBoundingClientRect();
      const nextX = event.clientX - bounds.left;
      const nextY = event.clientY - bounds.top;
      pointer.targetX = nextX;
      pointer.targetY = nextY;
      pointer.hovered = true;
      requestRender();
    };

    const pointerDown = (event) => {
      if (event.pointerType !== 'touch') return;
      pointer.touching = true;
      pointerMove(event);
    };

    const pointerUp = (event) => {
      if (event.pointerType !== 'touch') return;
      pointer.touching = false;
      pointer.hovered = false;
      requestRender();
    };

    const pointerLeave = (event) => {
      if (event.pointerType !== 'mouse') return;
      pointer.hovered = false;
      requestRender();
    };

    const handleResize = () => {
      if (!pointer.hovered) return;
      pointer.hovered = false;
      requestRender();
    };

    const coarsePointer = window.matchMedia('(pointer: coarse)').matches;
    instance = new Mosaic({
      target,
      image: image.currentSrc || image.src,
      pattern: 'grid',
      density: coarsePointer || frame.getBoundingClientRect().width < 420 ? 75 : 100,
      maxTiles: 2500,
      gap: 0,
      borderRadius: '0px',
      animation: { type: 'none' },
      hover: { effect: 'none' },
      onReady: refreshTiles,
      onError: reportError,
    });

    tileObserver = new MutationObserver(refreshTiles);
    tileObserver.observe(target, { childList: true });

    instance.render().catch((error) => {
      reportError(error);
      if (!mounted) return;
      instance.destroy();
      frame.classList.remove('has-mosaic');
    });

    frame.addEventListener('pointerenter', pointerMove, { passive: true });
    frame.addEventListener('pointermove', pointerMove, { passive: true });
    frame.addEventListener('pointerdown', pointerDown, { passive: true });
    frame.addEventListener('pointerup', pointerUp, { passive: true });
    frame.addEventListener('pointercancel', pointerUp, { passive: true });
    frame.addEventListener('pointerleave', pointerLeave, { passive: true });
    window.addEventListener('resize', handleResize, { passive: true });

    return () => {
      mounted = false;
      if (frameId) window.cancelAnimationFrame(frameId);
      frame.removeEventListener('pointerenter', pointerMove);
      frame.removeEventListener('pointermove', pointerMove);
      frame.removeEventListener('pointerdown', pointerDown);
      frame.removeEventListener('pointerup', pointerUp);
      frame.removeEventListener('pointercancel', pointerUp);
      frame.removeEventListener('pointerleave', pointerLeave);
      window.removeEventListener('resize', handleResize);
      tileObserver?.disconnect();
      frame.classList.remove('has-mosaic');
      instance?.destroy();
    };
  }, []);

  return <div className="hero-portrait" ref={frameRef}>
    <img ref={imageRef} src="/assets/minahany.png" alt={alt} className="hero-portrait-image" />
    <div ref={mosaicRef} className="hero-portrait-mosaic" aria-hidden="true" />
  </div>;
}
