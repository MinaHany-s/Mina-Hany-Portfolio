import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';

const PIXEL_SIZE = 14;
const ANIMATION_DURATION = 820;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const smoothstep = (value) => value * value * (3 - 2 * value);

export default function PixelRevealImage({
  photo,
  alt,
  label,
  openLabel,
  toggleLabel,
  onOpen,
}) {
  const [pixelated, setPixelated] = useState(true);
  const imageRef = useRef(null);
  const canvasRef = useRef(null);
  const animateRef = useRef(null);
  const targetProgressRef = useRef(0);

  useEffect(() => {
    const image = imageRef.current;
    const canvas = canvasRef.current;
    const frame = canvas?.parentElement;
    const context = canvas?.getContext('2d', { willReadFrequently: true });
    if (!image || !canvas || !frame) return undefined;
    if (!context) {
      console.error('Unable to render the ICPC photo pixel reveal effect.');
      return undefined;
    }

    let animationFrame = 0;
    let progress = 0;
    let startProgress = 0;
    let startTime = 0;
    let duration = 0;
    let basePixels = null;
    let framePixels = null;
    let revealOrder = null;

    const drawProgress = (value) => {
      if (!basePixels || !framePixels || !revealOrder) return;
      framePixels.data.set(basePixels.data);

      for (let index = 0; index < revealOrder.length; index += 1) {
        const delay = revealOrder[index] * 0.62;
        const cellProgress = clamp((value - delay) / (1 - delay), 0, 1);
        const alpha = Math.round(basePixels.data[index * 4 + 3] * (1 - smoothstep(cellProgress)));
        framePixels.data[index * 4 + 3] = alpha;
      }

      context.putImageData(framePixels, 0, 0);
    };

    const animateTo = (target) => {
      targetProgressRef.current = target;
      if (!basePixels) return;
      if (animationFrame) cancelAnimationFrame(animationFrame);
      startProgress = progress;
      duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 0
        : ANIMATION_DURATION * Math.abs(target - startProgress);

      if (!duration) {
        progress = target;
        drawProgress(progress);
        return;
      }

      startTime = 0;
      const animate = (time) => {
        if (!startTime) startTime = time;
        const amount = clamp((time - startTime) / duration, 0, 1);
        progress = startProgress + (target - startProgress) * smoothstep(amount);
        drawProgress(progress);
        if (amount < 1) animationFrame = requestAnimationFrame(animate);
        else animationFrame = 0;
      };
      animationFrame = requestAnimationFrame(animate);
    };

    let initialized = false;
    let lastColumns = 0;
    let lastRows = 0;
    const resize = () => {
      if (!image.complete || !image.naturalWidth) return;
      const bounds = frame.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;

      const columns = Math.max(1, Math.ceil(bounds.width / PIXEL_SIZE));
      const rows = Math.max(1, Math.ceil(bounds.height / PIXEL_SIZE));
      if (columns === lastColumns && rows === lastRows && basePixels) return;
      lastColumns = columns;
      lastRows = rows;
      canvas.width = columns;
      canvas.height = rows;
      context.imageSmoothingEnabled = true;

      const scale = Math.max(columns / image.naturalWidth, rows / image.naturalHeight);
      const width = image.naturalWidth * scale;
      const height = image.naturalHeight * scale;
      context.drawImage(image, (columns - width) / 2, (rows - height) / 2, width, height);

      basePixels = context.getImageData(0, 0, columns, rows);
      framePixels = context.createImageData(columns, rows);
      revealOrder = Float32Array.from(
        { length: columns * rows },
        () => Math.random(),
      );
      drawProgress(progress);

      if (!initialized) {
        initialized = true;
        if (targetProgressRef.current !== progress) animateTo(targetProgressRef.current);
      }
    };

    const observer = 'ResizeObserver' in window ? new ResizeObserver(resize) : null;
    if (observer) observer.observe(frame);
    else window.addEventListener('resize', resize);
    image.addEventListener('load', resize);
    if (image.complete) resize();
    animateRef.current = animateTo;

    return () => {
      if (animationFrame) cancelAnimationFrame(animationFrame);
      observer?.disconnect();
      window.removeEventListener('resize', resize);
      image.removeEventListener('load', resize);
      animateRef.current = null;
    };
  }, []);

  useEffect(() => {
    const target = pixelated ? 0 : 1;
    targetProgressRef.current = target;
    animateRef.current?.(target);
  }, [pixelated]);

  return (
    <div className="competitive-photo-media">
      <button
        className="competitive-photo-reveal"
        type="button"
        aria-label={`${toggleLabel}: ${label}`}
        aria-pressed={pixelated}
        onClick={() => setPixelated((current) => !current)}
      >
        <img
          ref={imageRef}
          src={photo.src}
          srcSet={photo.thumbSrc ? `${photo.thumbSrc} ${photo.thumbWidth}w, ${photo.src} ${photo.width}w` : undefined}
          sizes={photo.thumbSrc ? '(max-width: 700px) 46vw, (max-width: 960px) 45vw, 24vw' : undefined}
          width={photo.width}
          height={photo.height}
          loading="lazy"
          decoding="async"
          alt={alt}
        />
        <canvas ref={canvasRef} className="competitive-photo-mosaic" aria-hidden="true" />
      </button>
      <button
        className="competitive-photo-open"
        type="button"
        aria-label={`${openLabel}: ${label}`}
        onClick={onOpen}
      >
        <span className="competitive-photo-zoom" aria-hidden="true">
          <ArrowUpRight size={17} aria-hidden="true" />
        </span>
      </button>
    </div>
  );
}
