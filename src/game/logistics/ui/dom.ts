/** A tag with a class and its content, in one expression. */
export function element<Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag,
  className: string,
  ...content: Array<string | Node>
): HTMLElementTagNameMap[Tag] {
  const created = document.createElement(tag);
  created.className = className;
  created.append(...content);
  return created;
}

/** Writes only when the text differs, so an unchanged readout costs no layout. */
export function setText(target: HTMLElement, text: string): void {
  if (target.textContent !== text) {
    target.textContent = text;
  }
}

export const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

/** A picture made of flat faces, drawn in a box of the given width and height. */
export function drawing(
  width: number,
  height: number,
  className: string,
  ...faces: SVGElement[]
): SVGSVGElement {
  const created = document.createElementNS(SVG_NAMESPACE, "svg");
  created.setAttribute("viewBox", `0 0 ${width} ${height}`);
  created.setAttribute("class", className);
  created.setAttribute("aria-hidden", "true");
  created.append(...faces);
  return created;
}

/** One face: filled with its own color, or left to the stylesheet when it only carries a class. */
export function face(points: string, paint: { fill: string } | { className: string }): SVGPolygonElement {
  const created = document.createElementNS(SVG_NAMESPACE, "polygon");
  created.setAttribute("points", points);
  if ("fill" in paint) {
    created.setAttribute("fill", paint.fill);
  } else {
    created.setAttribute("class", paint.className);
  }
  return created;
}
