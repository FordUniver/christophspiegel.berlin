const collectTaggedEquations = (root) => Array.from(root.querySelectorAll(".environment-equation"))
  .map((equation) => {
    const body = equation.querySelector(":scope > .equation-body");
    const html = body?.querySelector(".katex-display > .katex > .katex-html");
    const tag = html?.querySelector(":scope > .katex-tag");
    if (!body || !html || !tag) return null;
    const bases = Array.from(html.children).filter((child) => child.classList.contains("katex-base"));
    if (!bases.length) return null;
    return { equation, body, html, tag, bases };
  })
  .filter(Boolean);

const measureTagFit = ({ equation, html, tag, bases }) => {
  const eqRect = equation.getBoundingClientRect();
  const eqStyle = getComputedStyle(equation);
  const padLeft = parseFloat(eqStyle.paddingLeft) || 0;
  const padRight = parseFloat(eqStyle.paddingRight) || 0;
  const innerLeft = eqRect.left + equation.clientLeft + padLeft;
  const innerRight = eqRect.left + equation.clientLeft + equation.clientWidth - padRight;

  let contentLeft = Infinity;
  let contentRight = -Infinity;
  for (const base of bases) {
    const rect = base.getBoundingClientRect();
    if (rect.width === 0) continue;
    if (rect.left < contentLeft) contentLeft = rect.left;
    if (rect.right > contentRight) contentRight = rect.right;
  }

  const tagRect = tag.getBoundingClientRect();
  const fontSize = parseFloat(getComputedStyle(html).fontSize) || 16;
  const gap = Math.max(12, fontSize * 0.75);
  const ok = contentLeft <= contentRight
    && contentLeft >= innerLeft - 1
    && contentRight + gap <= tagRect.left + 0.5
    && tagRect.right <= innerRight + 1;

  return { ok, reserve: Math.ceil(tagRect.width + gap) };
};

const setupEquationTags = (root) => {
  const equations = collectTaggedEquations(root);
  if (!equations.length) return;

  let frame;
  const fit = () => {
    const visible = equations.filter(({ equation }) => equation.clientWidth > 0);
    if (!visible.length) return;

    for (const { body } of visible) {
      delete body.dataset.tagLayout;
      body.style.removeProperty("--equation-tag-reserve");
    }

    const needShift = [];
    for (const item of visible) {
      const result = measureTagFit(item);
      if (!result.ok) needShift.push({ item, reserve: result.reserve });
    }
    if (!needShift.length) return;

    for (const { item, reserve } of needShift) {
      item.body.dataset.tagLayout = "shifted";
      item.body.style.setProperty("--equation-tag-reserve", `${reserve}px`);
    }

    const needStack = [];
    for (const { item } of needShift) {
      if (!measureTagFit(item).ok) needStack.push(item);
    }

    for (const { body } of needStack) {
      body.dataset.tagLayout = "stacked";
      body.style.removeProperty("--equation-tag-reserve");
    }
  };

  const scheduleFit = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(fit);
  };

  fit();

  const widths = new WeakMap();
  let rootFont = getComputedStyle(document.documentElement).fontSize;
  const observer = new ResizeObserver((entries) => {
    for (const entry of entries) {
      if (entry.target === document.documentElement) {
        const size = getComputedStyle(entry.target).fontSize;
        if (size !== rootFont) {
          rootFont = size;
          scheduleFit();
        }
      } else {
        const width = entry.contentRect.width;
        if (widths.get(entry.target) !== width) {
          widths.set(entry.target, width);
          scheduleFit();
        }
      }
    }
  });
  for (const { equation } of equations) observer.observe(equation);
  observer.observe(document.documentElement);
  document.fonts.ready.then(scheduleFit);
  document.fonts.addEventListener("loadingdone", scheduleFit);
  window.addEventListener("resize", scheduleFit);
  window.addEventListener("pageshow", scheduleFit);
  window.addEventListener("beforeprint", fit);
  window.addEventListener("afterprint", scheduleFit);
};

const render = () => {
  const target = document.querySelector(".site-main");
  const macrosNode = document.querySelector("#math-macros");
  if (!target || !macrosNode || typeof window.renderMathInElement !== "function") return;

  const macros = JSON.parse(macrosNode.textContent);
  const preambleNode = document.querySelector("#math-preamble");
  if (preambleNode && window.katex) {
    const preamble = JSON.parse(preambleNode.textContent);
    if (typeof preamble === "string" && preamble.trim()) {
      window.katex.renderToString(preamble, {
        macros,
        globalGroup: true,
        strict: "warn",
        throwOnError: false,
        trust: false
      });
    }
  }

  window.renderMathInElement(target, {
    delimiters: [
      { left: "\\[", right: "\\]", display: true },
      { left: "\\(", right: "\\)", display: false }
    ],
    ignoredTags: ["script", "noscript", "style", "textarea", "pre", "code"],
    macros,
    strict: "warn",
    throwOnError: false,
    trust: false
  });
  setupEquationTags(target);
  document.dispatchEvent(new Event("homepage:math-rendered"));
};

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", render, { once: true });
} else {
  render();
}
