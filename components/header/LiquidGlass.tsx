import { useEffect, useId, useRef, useState } from 'react';

const SCALE = 10;
const FILTER_MARGIN = 6;

function displacementMap(width: number, height: number, radius: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return null;

  const image = context.createImageData(width, height);
  const bezel = Math.min(12, height / 4);
  const halfWidth = width / 2;
  const halfHeight = height / 2;
  const corner = Math.min(radius, halfWidth, halfHeight);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = x + 0.5 - halfWidth;
      const dy = y + 0.5 - halfHeight;
      const qx = Math.abs(dx) - halfWidth + corner;
      const qy = Math.abs(dy) - halfHeight + corner;
      const outsideX = Math.max(qx, 0);
      const outsideY = Math.max(qy, 0);
      const length = Math.hypot(outsideX, outsideY);
      const depth = corner - length - Math.min(Math.max(qx, qy), 0);
      const index = (y * width + x) * 4;
      image.data[index] = 128;
      image.data[index + 1] = 128;
      image.data[index + 2] = 128;
      image.data[index + 3] = 255;
      if (depth <= 0 || depth >= bezel) continue;

      // The curved bevel bends the image along the rounded rectangle's normal.
      const strength = 112 * Math.sin(Math.PI * depth / bezel);
      const nx = length ? outsideX / length : Number(qx > qy);
      const ny = length ? outsideY / length : Number(qy >= qx);
      image.data[index] = 128 - Math.sign(dx) * nx * strength;
      image.data[index + 1] = 128 - Math.sign(dy) * ny * strength;
    }
  }

  context.putImageData(image, 0, 0);
  return canvas.toDataURL();
}

export default function LiquidGlass() {
  const id = `mm-glass-${useId()}`;
  const surface = useRef<HTMLSpanElement>(null);
  const [map, setMap] = useState<{ url: string; width: number; height: number } | null>(null);

  useEffect(() => {
    const layer = surface.current;
    if (!layer || !/\b(?:Headless)?Chrom(?:e|ium)\//.test(navigator.userAgent) ||
        !CSS.supports('backdrop-filter', 'url("#glass-probe")')) return;

    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const transparency = matchMedia('(prefers-reduced-transparency: reduce)');
    let timer: number | undefined;
    let previousSize = '';

    const update = () => {
      if (motion.matches || transparency.matches) {
        previousSize = '';
        setMap(null);
        return;
      }
      const { width: measuredWidth, height: measuredHeight } = layer.getBoundingClientRect();
      const width = Math.round(measuredWidth);
      const height = Math.round(measuredHeight);
      const radius = parseFloat(getComputedStyle(layer).borderTopLeftRadius) || 0;
      if (!width || !height) return;
      const size = `${width}:${height}:${radius}`;
      if (size === previousSize) return;
      previousSize = size;
      const url = displacementMap(width, height, radius);
      if (url) setMap({ url, width, height });
    };

    const schedule = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(update, 80);
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(layer);
    motion.addEventListener('change', update);
    transparency.addEventListener('change', update);
    update();

    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
      motion.removeEventListener('change', update);
      transparency.removeEventListener('change', update);
    };
  }, []);

  return (
    <>
      {map && (
        <svg className="liquid-glass-definitions" width="0" height="0" aria-hidden="true">
          <defs>
            <filter id={id} filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB"
              x={-FILTER_MARGIN} y={-FILTER_MARGIN}
              width={map.width + 2 * FILTER_MARGIN} height={map.height + 2 * FILTER_MARGIN}>
              <feImage href={map.url} x="0" y="0" width={map.width} height={map.height}
                preserveAspectRatio="none" result="bezel" />
              <feDisplacementMap in="SourceGraphic" in2="bezel" scale={SCALE} xChannelSelector="R" yChannelSelector="G" />
            </filter>
          </defs>
        </svg>
      )}
      <span ref={surface} aria-hidden="true" className="liquid-glass-optics"
        style={map ? { backdropFilter: `url("#${id}") blur(2px) saturate(170%) brightness(1.06)` } : undefined} />
      <span aria-hidden="true" className="liquid-glass-tint" />
      <span aria-hidden="true" className="liquid-glass-rim" />
    </>
  );
}
