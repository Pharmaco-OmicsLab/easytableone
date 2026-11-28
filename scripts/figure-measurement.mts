export interface TextBox {
  x: number;
  y: number;
  width: number;
  height: number;
  label: string | null;
}

export interface Point { x: number; y: number }
export interface Segment { edge: string; start: Point; end: Point }
export interface EdgeLabel extends TextBox { edge: string }
export interface FigureBox { name: string; x: number; y: number; width: number; height: number }
export interface ArrowTip { edge: string; target: string; point: Point }

/** Extract the route geometry from the generated SVG, without requiring a renderer. */
export function extractFigureGeometry(svg: string) {
  const document = new DOMParser().parseFromString(svg, "image/svg+xml");
  const segments: Segment[] = [];
  const arrows: ArrowTip[] = [];
  for (const line of Array.from(document.querySelectorAll("polyline[data-edge-path]"))) {
    const edge = line.getAttribute("data-edge-path")!;
    const points = line.getAttribute("points")!.trim().split(/\s+/).map((pair) => {
      const [x, y] = pair.split(",").map(Number);
      return { x, y };
    });
    for (let index = 1; index < points.length; index++) segments.push({ edge, start: points[index - 1], end: points[index] });
    if (line.hasAttribute("marker-end")) arrows.push({ edge, target: line.getAttribute("data-edge-target")!, point: points[points.length - 1] });
  }
  const labels = Array.from(document.querySelectorAll("g[data-edge-label]")).map((group) => {
    const rect = group.querySelector("rect")!;
    return {
      edge: group.getAttribute("data-edge-label")!, label: group.textContent,
      x: Number(rect.getAttribute("x")), y: Number(rect.getAttribute("y")),
      width: Number(rect.getAttribute("width")), height: Number(rect.getAttribute("height")),
    };
  });
  const boxes = Array.from(document.querySelectorAll("g[data-box]")).map((group) => {
    const rect = group.querySelector("rect")!;
    return {
      name: group.getAttribute("data-box")!, x: Number(rect.getAttribute("x")), y: Number(rect.getAttribute("y")),
      width: Number(rect.getAttribute("width")), height: Number(rect.getAttribute("height")),
    };
  });
  return { segments, labels, boxes, arrows };
}

function orientation(segment: Segment): "horizontal" | "vertical" | "invalid" {
  if (segment.start.y === segment.end.y && segment.start.x !== segment.end.x) return "horizontal";
  if (segment.start.x === segment.end.x && segment.start.y !== segment.end.y) return "vertical";
  return "invalid";
}

function range(a: number, b: number): [number, number] {
  return [Math.min(a, b), Math.max(a, b)];
}

function intervalGap(a: [number, number], b: [number, number]): number {
  return Math.max(0, a[0] - b[1], b[0] - a[1]);
}

function distanceToLabel(segment: Segment, label: EdgeLabel): number {
  const xGap = intervalGap(range(segment.start.x, segment.end.x), [label.x, label.x + label.width]);
  const yGap = intervalGap(range(segment.start.y, segment.end.y), [label.y, label.y + label.height]);
  return Math.hypot(xGap, yGap);
}

/** Validate dimensions, routes, label proximity, crossings and parallel segment separation. */
export function assessFigureGeometry(viewWidth: number, viewHeight: number, segments: Segment[], labels: EdgeLabel[], boxes: FigureBox[], arrows: ArrowTip[] = []) {
  const unitsPerMm = viewWidth / 170;
  const margin = 2 * unitsPerMm;
  const errors: string[] = [];
  const crossingPoints = new Set<string>();
  if (viewHeight / viewWidth * 17 > 22) errors.push("Figure exceeds 22 cm at 17 cm width");
  for (const label of labels) {
    if (label.x < margin || label.y < margin || label.x + label.width > viewWidth - margin || label.y + label.height > viewHeight - margin) {
      errors.push(`Label ${label.edge} is inside the 2 mm canvas margin`);
    }
    const own = segments.filter((segment) => segment.edge === label.edge);
    if (!own.length || Math.min(...own.map((segment) => distanceToLabel(segment, label))) > 4 * unitsPerMm) {
      errors.push(`Label ${label.edge} is more than 4 mm from its edge`);
    }
    const cx = label.x + label.width / 2;
    const cy = label.y + label.height / 2;
    const atMidpoint = own.some((segment) => {
      const direction = orientation(segment);
      const midpoint = direction === "horizontal" ? (segment.start.x + segment.end.x) / 2 : (segment.start.y + segment.end.y) / 2;
      const labelPosition = direction === "horizontal" ? cx : cy;
      return direction !== "invalid" && Math.abs(midpoint - labelPosition) <= 1 && distanceToLabel(segment, label) <= 4 * unitsPerMm;
    });
    if (!atMidpoint) errors.push(`Label ${label.edge} is not beside a segment midpoint`);
    for (const box of boxes) {
      if (label.x < box.x + box.width && label.x + label.width > box.x && label.y < box.y + box.height && label.y + label.height > box.y) {
        errors.push(`Label ${label.edge} overlaps ${box.name}`);
      }
    }
  }
  for (const arrow of arrows) {
    const target = boxes.find((box) => box.name === arrow.target);
    const { x, y } = arrow.point;
    // SVG markers are 6 units in stroke-width units; reserve 12 units around the tip.
    if (x - 12 < margin || y - 12 < margin || x + 12 > viewWidth - margin || y + 12 > viewHeight - margin) {
      errors.push(`Arrow ${arrow.edge} is inside the 2 mm canvas margin`);
    }
    const onBorder = target && ((x >= target.x && x <= target.x + target.width && (y === target.y || y === target.y + target.height)) || (y >= target.y && y <= target.y + target.height && (x === target.x || x === target.x + target.width)));
    if (!onBorder) errors.push(`Arrow ${arrow.edge} does not touch ${arrow.target}`);
  }
  for (const segment of segments) {
    const direction = orientation(segment);
    if (direction === "invalid") {
      errors.push(`Edge ${segment.edge} contains a non-orthogonal or empty segment`);
      continue;
    }
    for (const box of boxes) {
      const intersects = direction === "horizontal"
        ? segment.start.y > box.y && segment.start.y < box.y + box.height && Math.max(segment.start.x, segment.end.x) > box.x && Math.min(segment.start.x, segment.end.x) < box.x + box.width
        : segment.start.x > box.x && segment.start.x < box.x + box.width && Math.max(segment.start.y, segment.end.y) > box.y && Math.min(segment.start.y, segment.end.y) < box.y + box.height;
      if (intersects) errors.push(`Edge ${segment.edge} passes through ${box.name}`);
    }
  }
  for (let i = 0; i < segments.length; i++) {
    for (let j = i + 1; j < segments.length; j++) {
      const a = segments[i];
      const b = segments[j];
      const da = orientation(a);
      const db = orientation(b);
      if (da === "invalid" || db === "invalid") continue;
      if (da === db) {
        const horizontal = da === "horizontal";
        const aRange = horizontal ? range(a.start.x, a.end.x) : range(a.start.y, a.end.y);
        const bRange = horizontal ? range(b.start.x, b.end.x) : range(b.start.y, b.end.y);
        const separation = Math.abs(horizontal ? a.start.y - b.start.y : a.start.x - b.start.x);
        const projectedOverlap = Math.min(aRange[1], bRange[1]) - Math.max(aRange[0], bRange[0]);
        // Collinear segments within the same bus may meet or overlap intentionally.
        if (projectedOverlap > 0 && separation < 3 * unitsPerMm && !(a.edge === b.edge && separation === 0)) {
          errors.push(`Parallel segments ${a.edge} (${a.start.x},${a.start.y}–${a.end.x},${a.end.y}) and ${b.edge} (${b.start.x},${b.start.y}–${b.end.x},${b.end.y}) are less than 3 mm apart`);
        }
      } else if (a.edge !== b.edge) {
        const horizontal = da === "horizontal" ? a : b;
        const vertical = da === "vertical" ? a : b;
        const [x0, x1] = range(horizontal.start.x, horizontal.end.x);
        const [y0, y1] = range(vertical.start.y, vertical.end.y);
        const x = vertical.start.x;
        const y = horizontal.start.y;
        if (x >= x0 && x <= x1 && y >= y0 && y <= y1) {
          if (x === x0 || x === x1 || y === y0 || y === y1) errors.push(`Edges ${a.edge} and ${b.edge} meet without a clean crossing`);
          else crossingPoints.add(`${x},${y}`);
        }
      }
    }
  }
  if (crossingPoints.size > 2) errors.push(`Figure has ${crossingPoints.size} edge crossings: ${[...crossingPoints].join("; ")}`);
  return { errors, crossings: crossingPoints.size, widthCm: 17, heightCm: viewHeight / viewWidth * 17 };
}

export function assessFigureText(viewWidth: number, texts: TextBox[]) {
  const minPt = Math.min(...texts.map((box) => box.height * 481.9 / viewWidth));
  const overlaps: string[] = [];
  for (let i = 0; i < texts.length; i++) {
    for (let j = i + 1; j < texts.length; j++) {
      const a = texts[i];
      const b = texts[j];
      if (a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height) {
        overlaps.push(`${a.label} / ${b.label}`);
      }
    }
  }
  return { minPt, overlaps };
}
