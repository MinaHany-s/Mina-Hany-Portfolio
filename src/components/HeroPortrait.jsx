import React, { useEffect, useRef } from 'react';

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
  const canvasRef = useRef(null);

  useEffect(() => {
    const frame = frameRef.current;
    const image = imageRef.current;
    const canvas = canvasRef.current;
    if (!frame || !image || !canvas) return undefined;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (motionQuery.matches) return undefined;

    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const pointer = { x: 0, y: 0, targetX: 0, targetY: 0, hovered: false, touching: false };
    let tileStates = [];
    let sourceCanvas = null;
    let frameId = 0;
    let previousTime = 0;
    let mounted = true;
    let frameWidth = 0;
    let frameHeight = 0;
    let frameLeft = 0;
    let frameTop = 0;
    let dpr = 1;
    let mosaicActive = false;

    const activateMosaic = () => {
      if (!mosaicActive) {
        mosaicActive = true;
        frame.classList.add('has-mosaic');
      }
    };

    const deactivateMosaic = () => {
      if (mosaicActive) {
        mosaicActive = false;
        frame.classList.remove('has-mosaic');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    };

    const buildTiles = () => {
      if (!mounted || !image.complete || !image.naturalWidth) return;
      const fRect = frame.getBoundingClientRect();
      const iRect = image.getBoundingClientRect();
      if (!fRect.width || !fRect.height || !iRect.width || !iRect.height) return;

      frameLeft = fRect.left;
      frameTop = fRect.top;
      frameWidth = fRect.width;
      frameHeight = fRect.height;

      const coarsePointer = window.matchMedia('(pointer: coarse)').matches;
      dpr = Math.min(window.devicePixelRatio || 1, coarsePointer ? 1.5 : 1.75);
      const cw = Math.max(1, Math.round(frameWidth * dpr));
      const ch = Math.max(1, Math.round(frameHeight * dpr));
      canvas.width = cw;
      canvas.height = ch;

      // Render scaled portrait once into an offscreen canvas matching exact display geometry
      if (!sourceCanvas) sourceCanvas = document.createElement('canvas');
      sourceCanvas.width = cw;
      sourceCanvas.height = ch;
      const sctx = sourceCanvas.getContext('2d');
      if (!sctx) return;

      const offsetX = iRect.left - fRect.left;
      const offsetY = iRect.top - fRect.top;
      const imgRatio = image.naturalWidth / image.naturalHeight;
      const boxRatio = iRect.width / iRect.height;
      let drawW = iRect.width;
      let drawH = iRect.height;
      if (imgRatio > boxRatio) {
        drawH = iRect.width / imgRatio;
      } else {
        drawW = iRect.height * imgRatio;
      }
      const drawX = offsetX + (iRect.width - drawW) / 2;
      const drawY = offsetY + (iRect.height - drawH) / 2;

      sctx.clearRect(0, 0, cw, ch);
      sctx.drawImage(image, drawX * dpr, drawY * dpr, drawW * dpr, drawH * dpr);

      const cols = coarsePointer || frameWidth < 420 ? 22 : 34;
      const rows = Math.max(1, Math.round(cols * (drawH / drawW)));
      const tileW = drawW / cols;
      const tileH = drawH / rows;
      const nextTiles = [];

      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const index = r * cols + c;
          const x = drawX + c * tileW;
          const y = drawY + r * tileH;
          const sx = x * dpr;
          const sy = y * dpr;
          const sw = tileW * dpr;
          const sh = tileH * dpr;
          nextTiles.push({
            centerX: x + tileW / 2,
            centerY: y + tileH / 2,
            cx: (x + tileW / 2) * dpr,
            cy: (y + tileH / 2) * dpr,
            sx,
            sy,
            sw,
            sh,
            dx: sx,
            dy: sy,
            dw: sw + 0.6,
            dh: sh + 0.6,
            reachOffset: (tileNoise(index, 13) - 0.5) * 48,
            angleBias: (tileNoise(index, 37) - 0.5) * 0.7,
            strength: 0.7 + tileNoise(index, 71) * 0.6,
            rotation: (tileNoise(index, 109) - 0.5) * 8,
            x: 0,
            y: 0,
            rotationNow: 0,
          });
        }
      }
      tileStates = nextTiles;
    };

    const ensureReady = () => {
      if (!tileStates.length) buildTiles();
      return tileStates.length > 0;
    };

    const requestRender = () => {
      if (!frameId && ensureReady()) {
        activateMosaic();
        frameId = window.requestAnimationFrame(render);
      }
    };

    function render(time) {
      frameId = 0;
      if (!mounted || !tileStates.length || !sourceCanvas) return;
      const delta = previousTime ? Math.min(time - previousTime, 40) : 16;
      previousTime = time;
      const pointerEase = 1 - Math.exp(-delta / 42);
      pointer.x += (pointer.targetX - pointer.x) * pointerEase;
      pointer.y += (pointer.targetY - pointer.y) * pointerEase;

      const reachBase = clamp(Math.min(frameWidth, frameHeight) * 0.34, 96, 165);
      const settleEase = 1 - Math.exp(-delta / (pointer.hovered ? 54 : 150));
      let unsettled = Math.hypot(pointer.targetX - pointer.x, pointer.targetY - pointer.y) > 0.2;

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (let i = 0; i < tileStates.length; i += 1) {
        const tile = tileStates[i];
        let targetX = 0;
        let targetY = 0;
        let targetRotation = 0;

        if (pointer.hovered) {
          const dx = tile.centerX - pointer.x;
          const dy = tile.centerY - pointer.y;
          const distance = Math.hypot(dx * 0.92, dy * 1.06);
          const reach = reachBase + tile.reachOffset;
          if (distance < reach) {
            const influence = smoothstep(clamp((reach - distance) / reach, 0, 1));
            const angle = Math.atan2(dy, dx) + tile.angleBias;
            const displacement = 38 * influence * tile.strength;
            targetX = Math.cos(angle) * displacement;
            targetY = Math.sin(angle) * displacement;
            targetRotation = tile.rotation * influence;
          }
        }

        tile.x += (targetX - tile.x) * settleEase;
        tile.y += (targetY - tile.y) * settleEase;
        tile.rotationNow += (targetRotation - tile.rotationNow) * settleEase;

        const moving = Math.abs(targetX - tile.x) > 0.05
          || Math.abs(targetY - tile.y) > 0.05
          || Math.abs(targetRotation - tile.rotationNow) > 0.03;
        if (moving) unsettled = true;

        if (Math.abs(tile.x) < 0.05
          && Math.abs(tile.y) < 0.05
          && Math.abs(tile.rotationNow) < 0.03
          && !moving) {
          tile.x = 0;
          tile.y = 0;
          tile.rotationNow = 0;
          ctx.drawImage(sourceCanvas, tile.sx, tile.sy, tile.sw, tile.sh, tile.dx, tile.dy, tile.dw, tile.dh);
        } else {
          ctx.save();
          ctx.translate(tile.cx + tile.x * dpr, tile.cy + tile.y * dpr);
          ctx.rotate((tile.rotationNow * Math.PI) / 180);
          ctx.drawImage(sourceCanvas, tile.sx, tile.sy, tile.sw, tile.sh, -tile.dw / 2, -tile.dh / 2, tile.dw, tile.dh);
          ctx.restore();
        }
      }

      if (unsettled || pointer.hovered) {
        if (unsettled) requestRender();
        else previousTime = 0;
      } else {
        previousTime = 0;
        deactivateMosaic();
      }
    }

    const updateFrameBounds = () => {
      const fRect = frame.getBoundingClientRect();
      frameLeft = fRect.left;
      frameTop = fRect.top;
    };

    const pointerEnter = (event) => {
      if (event.pointerType !== 'mouse') return;
      updateFrameBounds();
      pointer.targetX = event.clientX - frameLeft;
      pointer.targetY = event.clientY - frameTop;
      pointer.x = pointer.targetX;
      pointer.y = pointer.targetY;
      pointer.hovered = true;
      requestRender();
    };

    const pointerMove = (event) => {
      if (event.pointerType === 'touch' && !pointer.touching) return;
      if (event.pointerType !== 'mouse' && event.pointerType !== 'touch') return;
      updateFrameBounds();
      pointer.targetX = event.clientX - frameLeft;
      pointer.targetY = event.clientY - frameTop;
      pointer.hovered = true;
      requestRender();
    };

    const pointerDown = (event) => {
      if (event.pointerType !== 'touch') return;
      updateFrameBounds();
      pointer.touching = true;
      pointer.targetX = event.clientX - frameLeft;
      pointer.targetY = event.clientY - frameTop;
      pointer.x = pointer.targetX;
      pointer.y = pointer.targetY;
      pointer.hovered = true;
      requestRender();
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
      tileStates = [];
      if (pointer.hovered) {
        pointer.hovered = false;
        deactivateMosaic();
      }
    };

    const resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    resizeObserver?.observe(frame);
    window.addEventListener('resize', handleResize, { passive: true });
    frame.addEventListener('pointerenter', pointerEnter, { passive: true });
    frame.addEventListener('pointermove', pointerMove, { passive: true });
    frame.addEventListener('pointerdown', pointerDown, { passive: true });
    frame.addEventListener('pointerup', pointerUp, { passive: true });
    frame.addEventListener('pointercancel', pointerUp, { passive: true });
    frame.addEventListener('pointerleave', pointerLeave, { passive: true });

    return () => {
      mounted = false;
      if (frameId) window.cancelAnimationFrame(frameId);
      resizeObserver?.disconnect();
      window.removeEventListener('resize', handleResize);
      frame.removeEventListener('pointerenter', pointerEnter);
      frame.removeEventListener('pointermove', pointerMove);
      frame.removeEventListener('pointerdown', pointerDown);
      frame.removeEventListener('pointerup', pointerUp);
      frame.removeEventListener('pointercancel', pointerUp);
      frame.removeEventListener('pointerleave', pointerLeave);
      frame.classList.remove('has-mosaic');
      sourceCanvas = null;
      tileStates = [];
    };
  }, []);

  return <div className="hero-portrait" ref={frameRef}>
    <img
      ref={imageRef}
      src="/assets/minahany-1040.webp"
      srcSet="/assets/minahany-640.webp 640w, /assets/minahany-1040.webp 1040w"
      sizes="(max-width: 600px) 360px, (max-width: 900px) 440px, 520px"
      width="1040"
      height="1058"
      fetchPriority="high"
      decoding="async"
      alt={alt}
      className="hero-portrait-image"
    />
    <canvas ref={canvasRef} className="hero-portrait-mosaic" aria-hidden="true" />
  </div>;
}
