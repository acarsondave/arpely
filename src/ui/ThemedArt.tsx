import type { CSSProperties } from 'react';
import { useTheme } from '../app/theme';
import { DARK, artSrc, useArtState } from './art';

/** A still from src/ui/art in the current theme (`<file>-light.webp` / `<file>-dark.webp`). One file per
    visit: a hidden <img> still downloads, so the theme picks the source instead of CSS hiding one.
    It waits on a quiet placeholder and arrives whole (arrival.css); `inGroup` parts arrive with the picture that
    carries data-art-group (HeadstockArt). `width`/`height`: the file's pixels, to hold its shape; CSS still sizes it. */
export function ThemedArt({ file, className = '', style, inGroup = false, width, height }: { file: string; className?: string; style?: CSSProperties; inGroup?: boolean; width?: number; height?: number }) {
  const theme = useTheme();
  const { ref, is, onLoad, onError } = useArtState(file);
  const art = [
    <picture key="still">
      {theme === 'system' && <source srcSet={artSrc(file, true)} media={DARK} />}
      <img ref={ref} data-art={is} src={artSrc(file, theme === 'dark')} alt="" width={width} height={height} decoding="async" onLoad={onLoad} onError={onError} className={className} style={style} />
    </picture>,
    // Two layers: .skel pulses its own opacity, so the show/hide fade lives on the wrapper.
    <span key="placeholder" className="art-skel absolute inset-0" aria-hidden><span className="skel block size-full rounded-2xl" /></span>,
  ];
  return inGroup ? art : <span data-art-group className="relative block w-fit">{art}</span>;
}
