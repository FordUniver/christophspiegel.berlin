// The selected construction has k parts of size A and one of size B.
// Integer sizes keep the readout exact even while the plot uses screen coordinates.
const steps = 2000;
const maxOrder = 7;
const limit = { k: Infinity };
const round = x => Number(x.toFixed(3));
const clamp = x => Math.max(0, Math.min(1, x));
const gcd = (a, b) => b ? gcd(b, a % b) : a;

function fraction(a, b) {
  const d = gcd(a, b);
  const x = String(a / d), y = String(b / d);
  if (y === "1") return x;
  return `${x}/${y}`;
}

function choose(n, r) {
  if (r > n) return 0n;
  let c = 1n;
  for (let j = 1; j <= r; j++) c = c * BigInt(n - j + 1) / BigInt(j);
  return c;
}

function construction(k, A = 1, B = 0) {
  if (A === B) return construction(k + 1);
  const n = k * A + B;
  return { k, A, B, n, p: 1 - (k * A * A + B * B) / (n * n) };
}

// Position within the kth scallop. In terms of t = (k+1)β/v_G it is 2t - t².
function localPosition({ k, A, B, n }) {
  const t = (k + 1) * B / n;
  return t * (2 - t);
}

function position(r, point) {
  if (point === limit) return 1;
  return 1 - (r - 1) * (1 - point.p);
}

function selectPoint(r, u, focus, tolerance = 0) {
  if (!focus && u >= 1 - tolerance) return limit;
  const k = focus || Math.floor((r - 1) / (1 - u));
  const f = focus ? u : clamp((k + 1) * (1 - k * (1 - u) / (r - 1)));
  const snap = focus ? tolerance : Math.min(.25, tolerance * k * (k + 1) / (r - 1));
  if (f <= snap) return construction(k);
  if (f >= 1 - snap) return construction(k + 1);

  const t = 1 - Math.sqrt(1 - f);
  const ratio = k * t / (k + 1 - t);
  // Prefer the simplest β/α that lands within a fraction of a pixel.
  for (let A = 1; A <= steps; A++) {
    const B = Math.round(ratio * A);
    if (B > 0 && Math.abs(B / A - ratio) <= 1 / steps) return construction(k, A, B);
  }
  return construction(k, steps, 1);
}

// Scale the vertical coordinate by r! to avoid computing factorials in floating point.
function ordinate(r, point) {
  if (point === limit) return 1;
  const { k, A, B } = point;
  const q = B / A;
  let y = (k - r + 1 + r * q) / (k + q);
  for (let i = 0; i < r - 1; i++) y *= (k - i) / (k + q);
  return y;
}

// Zoom is an affine rescaling of both axes. Divide by the right endpoint
// before subtracting so even very small clique densities stay distinguishable.
function zoomOrdinate(r, k, q) {
  function relativeChange(x) {
    const t = (1 - x) / (k + 1);
    return Math.expm1(Math.log1p(-r * t) - r * Math.log1p(-t));
  }
  return 1 - relativeChange(q) / relativeChange(0);
}

function countFraction(r, { k, A, B, n }) {
  if (k === r - 1 && !B) return "0";
  const total = choose(k, r) * BigInt(A) ** BigInt(r)
    + choose(k, r - 1) * BigInt(A) ** BigInt(r - 1) * BigInt(B);
  const value = fraction(total, BigInt(n) ** BigInt(r));
  return value.length <= 10 ? value : null;
}

function edgeFraction({ k, A, B, n }) {
  const total = BigInt(n) ** 2n;
  return fraction(total - BigInt(k) * BigInt(A) ** 2n - BigInt(B) ** 2n, total);
}

const blue = "var(--accent)";
const orange = "var(--accent-warm)";
const muted = "var(--muted)";
const paper = "var(--paper)";
const ink = "var(--ink)";
const subscript = n => String(n).replace(/\d/g, d => "₀₁₂₃₄₅₆₇₈₉"[d]);
const text = (x, y, label, anchor = "middle", size = 13, color = ink) =>
  `<text x="${round(x)}" y="${round(y)}" text-anchor="${anchor}" font-size="${size}" fill="${color}">${label}</text>`;
const line = (x, y, u, v, color = "var(--rule)", dash = "none") =>
  `<path d="M${round(x)} ${round(y)}L${round(u)} ${round(v)}" stroke="${color}" stroke-dasharray="${dash}"/>`;
const circle = (x, y, radius, fill) =>
  `<circle cx="${round(x)}" cy="${round(y)}" r="${round(radius)}" fill="${fill}"/>`;
const rect = (x, y, w, h, fill) =>
  `<rect x="${round(x)}" y="${round(y)}" width="${round(w)}" height="${round(h)}" fill="${fill}"/>`;
const insetFrame = (x, y, w, h) =>
  `<rect x="${round(x)}" y="${round(y)}" width="${round(w)}" height="${round(h)}" fill="${paper}" stroke="${blue}" stroke-opacity=".58"/>`;

function curve(points, dashed = false) {
  return `<path d="M${points.join(" ")}" fill="none" stroke="${blue}" stroke-width="2.3" stroke-linejoin="round"${dashed ? ' stroke-dasharray="6 5"' : ""}/>`;
}

function chart(width, r) {
  const top = 12, height = Math.min(326, Math.max(256, width * .43));
  const bottom = top + height;
  const [step, decimals] = { 3: [.05, 2], 4: [.01, 2], 5: [.002, 3], 6: [.0003, 4], 7: [.00005, 5] }[r];
  // Leave room for the r stepper beside the slider, aligned with the vertical axis.
  const left = 88;
  const right = width - 14, span = right - left;
  const factorial = [1, 1, 2, 6, 24, 120, 720, 5040][r];
  const x = t => left + span * t;
  const y = v => bottom - height * v;
  const xy = (t, v) => `${round(x(t))} ${round(y(v))}`;
  const label = r === 3 ? "Triangle density" : `${r}-clique density`;
  const labelX = left - 40 - decimals * 6.5;
  let svg = `<g transform="translate(${labelX} ${top + height / 2}) rotate(-90)">${text(0, 0, label, "middle", 15)}</g>`;
  svg += text((left + right) / 2, bottom + 45, "Edge density", "middle", 15);
  for (let i = 0; i * step <= 1 / factorial; i++) {
    const row = y(i * step * factorial);
    svg += line(left, row, right, row);
    svg += text(left - 8, row + 4, (i * step).toFixed(decimals), "end", 12, muted);
  }

  // Break the solid line at the last individually marked Turán point.
  const solid = [], tail = [], corners = [];
  let k = r - 1;
  while (true) {
    const u = 1 - (r - 1) / k;
    const length = (r - 1) / (k * (k + 1));
    const pixels = span * length;
    const start = ordinate(r, construction(k));
    corners.push([k, u, start]);
    solid.push(xy(u, start));
    const rise = height * (ordinate(r, construction(k + 1)) - start);
    if (Math.hypot(pixels, rise) < 8) break;
    const samples = Math.ceil(3 * Math.sqrt(pixels));
    for (let j = 1; j < samples; j++) {
      const t = j / samples;
      solid.push(xy(u + length * t * (2 - t), ordinate(r, { k, A: k + 1 - t, B: k * t })));
    }
    k++;
  }
  tail.push(solid.at(-1));
  for (let i = 1; i < 96; i++) {
    const u = 1 - (r - 1) / k * (1 - i / 96) ** 2;
    const m = Math.floor((r - 1) / (1 - u));
    const t = 1 - Math.sqrt(clamp(1 - (m + 1) * (1 - m * (1 - u) / (r - 1))));
    tail.push(xy(u, ordinate(r, { k: m, A: m + 1 - t, B: m * t })));
  }
  tail.push(xy(1, 1));
  corners.push([Infinity, 1, 1]);
  let previous = -Infinity;
  for (const [j, t] of corners) {
    const tick = j === Infinity ? "1" : `${j - 1}/${j}`;
    const half = tick.length * 3.5;
    if (t < 1 && (x(t) - half < previous + 10 || x(t) + half > right - 18)) continue;
    svg += line(x(t), top, x(t), bottom, "var(--rule)", "3 4");
    svg += text(x(t), bottom + 20, tick, "middle", 13, muted);
    previous = x(t) + half;
  }
  svg += curve(solid) + curve(tail, true);
  for (const [, u, v] of corners) svg += circle(x(u), y(v), 3, blue);

  const compact = span < 390;
  const inset = {
    left: left + (compact ? 23 : 75), right: left + span * .44,
    top: top + 18, bottom: top + height * (compact ? .37 : .43)
  };
  const frame = {
    left, right: inset.right + 20,
    top: top + 4, bottom: inset.bottom + 26
  };
  function context(j) {
    const endpoint = i => ({
      x: x(1 - (r - 1) / i),
      y: y(i === Infinity ? 1 : ordinate(r, construction(i)))
    });
    const lo = endpoint(j), hi = endpoint(j + 1);
    // Use the two outward-facing corners, even as the interval moves past the inset.
    const a = lo.y >= frame.bottom ? frame.left : frame.right;
    const b = hi.x <= frame.right ? frame.bottom : frame.top;
    return `<g class="sc-guides" opacity=".48">`
      + line(a, frame.bottom, lo.x, lo.y, blue)
      + line(frame.right, b, hi.x, hi.y, blue)
      + "</g>";
  }
  const border = insetFrame(frame.left, frame.top, frame.right - frame.left, frame.bottom - frame.top);
  const parts = diagramLayout(span, height, r);
  function marker(point, active = point.k) {
    const cx = x(position(r, point)), cy = y(ordinate(r, point));
    return context(active)
      + line(left, cy, cx, cy, orange, "4 3") + line(cx, cy, cx, bottom, orange, "4 3")
      + circle(cx, cy, 7, paper) + circle(cx, cy, 5.3, orange)
      + border + magnify(r, point, active, inset, compact, factorial)
      + diagrams(point, right, bottom, parts);
  }
  return { svg, marker, inset, frame, left, span, width, height: bottom + 54 };
}

// The inset rescales both coordinates on one scallop, without changing its shape.
function magnify(r, point, k, box, compact, factorial) {
  const { left, right, top, bottom } = box;
  const x = u => left + (right - left) * u;
  const y = v => bottom - (bottom - top) * v;
  let svg = line(left, top, left, bottom, muted) + line(left, bottom, right, bottom, muted);
  const showTicks = !compact || k < 10 || (k < 100 && right - left >= 80);
  // At p = 1 the rescaled arches converge to the diagonal.
  if (k === Infinity) return svg + line(left, bottom, right, top, blue);

  const path = [];
  for (let i = 0; i <= 64; i++) {
    const t = i / 64;
    const v = zoomOrdinate(r, k, k * t / (k + 1 - t));
    path.push(`${round(x(t * (2 - t)))} ${round(y(v))}`);
  }
  svg += line(left, bottom, right, top, muted, "4 3") + curve(path);
  const lo = ordinate(r, construction(k)) / factorial;
  const hi = ordinate(r, construction(k + 1)) / factorial;
  const precision = Math.ceil(-Math.log10(hi - lo)) + 1;
  for (const j of [0, 1]) {
    const endpoint = k + j;
    const tick = `${endpoint - 1}/${endpoint}`;
    svg += circle(x(j), y(j), 2.8, blue);
    if (!compact && precision <= 7) {
      svg += text(left - 6, y(j) + 4, (j ? hi : lo).toFixed(precision), "end", 11.5, muted);
    }
    if (showTicks) {
      const shift = Math.max(0, tick.length * 3.2 - 13);
      svg += text(x(j) + (j ? -shift : shift), bottom + 17, tick, "middle", 11.5, muted);
    }
  }
  const u = point.k === k ? localPosition(point) : 1;
  const v = point.k === k ? zoomOrdinate(r, k, point.B / point.A) : 1;
  return svg + circle(x(u), y(v), 5.6, paper) + circle(x(u), y(v), 4, orange);
}

// Fit under the curve for every slider position. The convex product bound
// at the left edge gives a lower bound across the entire pair of diagrams.
function diagramLayout(span, height, r) {
  function fit(stacked) {
    for (let side = 100; side >= 1; side--) {
      const width = stacked ? side : 2.2 * side;
      const depth = stacked ? 2.2 * side : side;
      const q = (width + 16) / (span * (r - 1));
      let clear = height;
      for (let i = 1; i < r; i++) clear *= Math.max(0, 1 - i * q);
      if (clear >= depth + 24) return { side, width, depth };
    }
  }
  const across = fit(false), stacked = fit(true);
  return stacked.side > 1.15 * across.side ? stacked : across;
}

// Both diagrams use the same vertex order, with the smaller part last.
function diagrams(point, right, bottom, { side, width, depth }) {
  const { k, n, A, B } = point;
  const size = 124;
  const large = point === limit ? size : size * k * A / n;
  let square = rect(0, 0, size, size, orange) + rect(0, 0, large, large, blue);
  if (point !== limit) {
    // At subpixel block sizes the omitted diagonal has negligible area.
    if (k <= 256) {
      const side = large / k;
      for (let i = 0; i < k; i++) square += rect(i * side, i * side, side, side, "var(--blank)");
    }
    if (B) square += rect(large, large, size - large, size - large, "var(--blank)");
  }

  let graph = "";
  const count = k + (B ? 1 : 0);
  if (count <= 18) {
    const radius = 54;
    const vertices = Array.from({ length: count }, (_, i) => {
      const angle = 2 * Math.PI * i / count - Math.PI / 2;
      const small = i === k;
      const weight = small ? B : A;
      return { x: Math.cos(angle), y: Math.sin(angle), color: small ? orange : blue, weight };
    });
    for (const [i, v] of vertices.entries()) {
      for (const w of vertices.slice(0, i)) {
        graph += line(radius * v.x, radius * v.y, radius * w.x, radius * w.y, v.color);
      }
    }
    graph = `<g stroke-width="${count < 8 ? 1.7 : .85}" opacity="${Math.min(.85, 6 / count)}">${graph}</g>`;
    for (const v of vertices) {
      const x = radius * v.x, y = radius * v.y;
      const dot = Math.max(2.4, Math.min(12, 90 / count) * Math.sqrt(v.weight / A));
      graph += circle(x, y, dot + 1.2, paper) + circle(x, y, dot, v.color);
    }
  } else if (point === limit) {
    graph = text(0, 5, "Kₘ,   m → ∞", "middle", 19, blue);
  } else {
    // Collapse the equal-weight clique instead of drawing quadratically many edges.
    const cy = B ? -19 : 0;
    if (B) {
      for (const dx of [-28, 0, 28]) graph += line(dx, cy, 0, 53, orange);
      graph += circle(0, 53, 8, orange);
    }
    graph += circle(0, cy, 41, blue);
    graph += text(0, cy + 5, "K" + subscript(k), "middle", 16, paper);
  }
  const x = right - width - 12, y = bottom - depth - 12;
  return `<g class="sc-parts" transform="translate(${round(x)} ${round(y)})">
    ${insetFrame(-4, -4, width + 8, depth + 8)}
    <g transform="translate(${side / 2} ${side / 2}) scale(${side / 136})">${graph}</g>
    <g transform="translate(${round(width - side)} ${round(depth - side)}) scale(${side / size})">${square}</g>
  </g>`;
}

function description(r, point) {
  if (point === limit) return `Edge density 1. Complete graphon. Normalized clique count 1/${r}!.`;
  const { k, A, B, n } = point;
  const weights = `${k} parts of weight ${fraction(A, n)}` + (B ? ` and one of weight ${fraction(B, n)}` : "");
  const exact = countFraction(r, point);
  const p = edgeFraction(point);
  return `Edge density ${p}. ${weights}.` + (exact ? ` Normalized clique count ${exact}.` : "");
}

function activate(body) {
  const ui = document.createElement("div");
  ui.innerHTML = `
    <svg class="sc-plot" role="img"></svg>
    <div class="sc-controls">
      <label><i>r</i> = <input type="number" min="3" max="${maxOrder}" step="1" value="3" inputmode="numeric" aria-label="Clique size" autocomplete="off"></label>
      <input type="range" min="0" max="${steps}" aria-label="Edge density">
    </div>
    <div class="sc-error" role="alert"></div>`;
  const order = ui.querySelector('input[type="number"]');
  const error = ui.querySelector(".sc-error");
  const plot = ui.querySelector(".sc-plot");
  const slider = ui.querySelector('input[type="range"]');
  let r = 3, point = construction(2, 2, 1), dragK = null;
  let layout, overlay;
  function update(fromSlider = false) {
    overlay.innerHTML = layout.marker(point, dragK ?? point.k);
    if (!fromSlider) slider.value = Math.round(position(r, point) * steps);
    const summary = description(r, point);
    slider.setAttribute("aria-valuetext", summary);
  }
  function draw() {
    const width = Math.max(284, body.clientWidth);
    layout = chart(width, r);
    plot.setAttribute("viewBox", `0 0 ${width} ${layout.height}`);
    plot.setAttribute("aria-label", `Minimum normalized ${r}-clique count against edge density from ${r - 2}/${r - 1} to 1. The upper left inset enlarges the selected scallop and its chord. The lower right shows the weighted graph and graphon.`);
    plot.innerHTML = layout.svg + "<g></g>";
    overlay = plot.lastElementChild;
    slider.style.width = layout.span + 16 + "px";
    update();
  }
  order.addEventListener("input", () => {
    const next = order.valueAsNumber;
    const valid = Number.isInteger(next) && next >= 3 && next <= maxOrder;
    order.setAttribute("aria-invalid", String(!valid));
    error.textContent = valid || !order.value ? "" : `Enter an integer from 3 to ${maxOrder}.`;
    if (!valid || next === r) return;
    r = next;
    if (point.k < r - 1) point = construction(r - 1, point.A, point.B);
    draw();
  });
  order.addEventListener("blur", () => {
    order.value = String(r);
    order.removeAttribute("aria-invalid");
    error.textContent = "";
  });
  order.addEventListener("keydown", event => {
    if (event.key === "Enter") order.blur();
  });
  slider.addEventListener("input", () => {
    point = selectPoint(r, slider.valueAsNumber / steps, null, .5 / steps);
    update(true);
  });

  function coordinates(event) {
    const rect = plot.getBoundingClientRect();
    const scale = layout.width / rect.width;
    return { x: (event.clientX - rect.left) * scale, y: (event.clientY - rect.top) * scale };
  }
  function move(event) {
    const { x } = coordinates(event);
    const { inset } = layout;
    const left = dragK ? inset.left : layout.left;
    const span = dragK ? inset.right - inset.left : layout.span;
    point = selectPoint(r, clamp((x - left) / span), dragK, 5 / span);
    update();
  }
  plot.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0) return;
    // Keep an inset drag on its original interval until the pointer is released.
    const { x, y } = coordinates(event), { frame } = layout;
    const inside = x >= frame.left && x <= frame.right && y >= frame.top && y <= frame.bottom;
    if (inside && point === limit) return;
    dragK = inside ? point.k : null;
    plot.setPointerCapture(event.pointerId);
    if (event.pointerType === "mouse") move(event);
  });
  plot.addEventListener("pointermove", event => {
    if (plot.hasPointerCapture(event.pointerId)) move(event);
  });
  plot.addEventListener("pointerup", event => {
    if (plot.hasPointerCapture(event.pointerId)) move(event);
  });
  plot.addEventListener("lostpointercapture", () => {
    if (!dragK) return;
    dragK = null;
    overlay.innerHTML = layout.marker(point);
  });

  draw();
  body.replaceChildren(ui);
  new ResizeObserver(() => {
    if (layout.width !== Math.max(284, body.clientWidth)) draw();
  }).observe(body);
}

if (typeof document !== "undefined") {
  const start = () => document.querySelectorAll("figure.scallops .figure-body").forEach(activate);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
} else {
  // Regenerate the feed and no-script fallback with: node scallops.js > scallops.svg
  const layout = chart(560, 3), point = construction(2, 2, 1);
  console.log(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 ${layout.height}" font-family="sans-serif">
  <style>
    svg { --paper:#fafbfc; --ink:#182026; --muted:#5d6972; --rule:#d8e1e7; --blank:#e9eef2; --accent:#245f87; --accent-warm:#d68a2e }
    @media screen and (prefers-color-scheme: dark) {
      svg { --paper:#161c20; --ink:#e2e8ec; --muted:#a9b6bf; --rule:#35434d; --blank:#293238; --accent:#8cc6eb; --accent-warm:#d9a258 }
    }
  </style>
  <rect width="100%" height="100%" fill="var(--paper)"/>
  ${layout.svg}
  ${layout.marker(point)}
</svg>`);
}
