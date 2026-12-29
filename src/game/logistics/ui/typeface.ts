import typefaceUrl from "@/assets/fonts/shift-display.woff2";

export const TYPEFACE_NAME = "Shift Display";

/** The game's typeface and what stands in for it until it has loaded; the stylesheet names the same families. */
export const TYPEFACE_STACK = `'${TYPEFACE_NAME}', system-ui, sans-serif`;

/** The file is a variable font: one face covers every weight between these. */
const WEIGHTS = "200 800";

/**
 * Resolves once the typeface can be drawn with. The signs in the scene are
 * painted on canvases and repainted only when what they say changes, so one
 * painted before this would keep the stand-in's letters. A typeface that
 * fails to load is not worth stopping the game for: the stand-in reads too.
 */
export async function loadTypeface(): Promise<void> {
  const face = new FontFace(TYPEFACE_NAME, `url(${typefaceUrl})`, { weight: WEIGHTS });
  await face.load().then(
    (loaded) => document.fonts.add(loaded),
    () => undefined
  );
}
