import { SVG_NAMESPACE } from "./dom";

export const ICON_BOX_PIXELS = 24;
const VIEW_BOX = `0 0 ${ICON_BOX_PIXELS} ${ICON_BOX_PIXELS}`;
/** Holes in an outline, such as the truck's wheels, are cut by winding rather than drawn. */
export const ICON_FILL_RULE = "evenodd";

/**
 * Drawn for this game in a 24 by 24 box, from straight edges only, the way
 * its models are built from flat faces. Filled with the text color, so one
 * icon suits every panel and every sign.
 */
const OUTLINES = {
  /** The supplier's truck as it stands at the ramp: cab to the west, cylinders on the bed. */
  truck:
    "M2 15.2V11l2.2-3.5H9v7.7zM4 11.3l1.3-2.3h2.4v2.3z" +
    "M10 13.2h12.5v2H10zM11.6 12.6V7.5l.9-1.2V5.2h1.6v1.1l.9 1.2v5.1zM17 12.6V7.5l.9-1.2V5.2h1.6v1.1l.9 1.2v5.1z" +
    "M3.1 18.2l1.2-2.08h2.4l1.2 2.08-1.2 2.08H4.3zM15.6 18.2l1.2-2.08h2.4l1.2 2.08-1.2 2.08h-2.4z",
  bell: "M12 2.5l1.5 1.2v.9l3 2.4v5l2.5 3.5V17H5v-1.5L7.5 12V7l3-2.4v-.9zM9.8 18.3h4.4l-1.1 2.2h-2.2z",
  play: "M7.5 4.5v15l12.5-7.5z",
  again:
    "M12 7.5h5.5l2 2v7l-2 2h-9l-2-2V12h2.2v3.6l.7.7h7.2l.7-.7v-5.2l-.7-.7H12V12L7.5 8.6 12 5z",
  back: "M10 5l-7 7 7 7v-4.5h10v-5H10z",
  forward: "M14 5l7 7-7 7v-4.5H4v-5h10z",
  deliver: "M3 9.5h9V6l7 6-7 6v-3.5H3z",
  collect: "M21 9.5h-9V6l-7 6 7 6v-3.5h9z",
  /** Points the way from a badge on the edge of the screen; drawn pointing east. */
  pointer: "M4 4l17 8-17 8 4.5-8z",
} as const;

export type IconName = keyof typeof OUTLINES;

/** The same outline for a canvas, which paints the signs that stand in the scene. */
export function iconOutline(name: IconName): Path2D {
  return new Path2D(OUTLINES[name]);
}

export function icon(name: IconName, className = ""): SVGSVGElement {
  const drawing = document.createElementNS(SVG_NAMESPACE, "svg");
  drawing.setAttribute("viewBox", VIEW_BOX);
  drawing.setAttribute("class", `logi-icon ${className}`.trim());
  drawing.setAttribute("aria-hidden", "true");
  const outline = document.createElementNS(SVG_NAMESPACE, "path");
  outline.setAttribute("d", OUTLINES[name]);
  outline.setAttribute("fill-rule", ICON_FILL_RULE);
  drawing.append(outline);
  return drawing;
}
