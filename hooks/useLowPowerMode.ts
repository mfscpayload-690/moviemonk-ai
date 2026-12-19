import { useSyncExternalStore } from 'react';

const capabilities = typeof window !== 'undefined' && window.matchMedia
  ? window.matchMedia('(max-width: 767px), (pointer: coarse), (prefers-reduced-motion: reduce), (prefers-reduced-transparency: reduce)')
  : null;

function subscribe(onChange: () => void) {
  capabilities?.addEventListener('change', onChange);
  return () => capabilities?.removeEventListener('change', onChange);
}

export function useLowPowerMode() {
  return useSyncExternalStore(subscribe, () => capabilities?.matches ?? false, () => false);
}
