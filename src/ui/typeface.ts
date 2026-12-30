import typefaceUrl from "@/assets/fonts/shift-display.woff2";

export const TYPEFACE_NAME = "Shift Display";

/** The stylesheet names the same families. */
export const TYPEFACE_STACK = `'${TYPEFACE_NAME}', system-ui, sans-serif`;

/** The file is a variable font: one face covers every weight between these. */
const WEIGHTS = "200 800";

/**
 * Resolves once the typeface can be drawn with: a canvas sign painted before
 * that keeps the stand-in's letters. A failed load resolves too.
 */
export async function loadTypeface(): Promise<void> {
  const face = new FontFace(TYPEFACE_NAME, `url(${typefaceUrl})`, { weight: WEIGHTS });
  await face.load().then(
    (loaded) => document.fonts.add(loaded),
    () => undefined
  );
}
