import { useEffect, useState } from 'react';

export const HEADING_FONT = 'Bangers, Impact, sans-serif';

/** Text painted into the 3D scene must wait for the web font, or it keeps the fallback. */
export function useFontReady() {
  const [ready, setReady] = useState(() => document.fonts.check('32px Bangers'));
  useEffect(() => {
    if (!ready) document.fonts.load('32px Bangers').then(() => setReady(true), () => {});
  }, [ready]);
  return ready;
}
