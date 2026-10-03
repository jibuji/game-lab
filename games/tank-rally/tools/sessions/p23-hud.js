// p23-hud.js — measure the HUD's plates and report every pair whose ink (border ring + hard offset
// shadow) touches or overlaps. Returns the numbers a screenshot cannot give you.
(() => {
  const root = document.querySelector("#hud #rh") || document.getElementById("rh");
  if (!root) return { error: "no #rh" };
  const plates = [...root.querySelectorAll(".plate")];
  // The plate's drawn extent is its border ring plus its hard offset shadow; a neighbour that lands on
  // either of those is the defect, so that is the box we compare.
  const extent = (el) => {
    const cs = getComputedStyle(el);
    const sh = cs.boxShadow || "";
    let ox = 0, oy = 0, spread = 0, ring = parseFloat(cs.borderTopWidth) || 0;
    for (const part of sh.split(/,(?![^(]*\))/)) {
      const n = part.match(/-?[\d.]+px/g);
      if (!n || !n.length) continue;
      const dx = parseFloat(n[1] ?? "0"), dy = parseFloat(n[2] ?? "0"), sp = parseFloat(n[3] ?? "0");
      const isOffset = dx !== 0 || dy !== 0;
      if (isOffset) { ox = Math.max(ox, Math.abs(dx) + sp); oy = Math.max(oy, Math.abs(dy) + sp); }
      else spread = Math.max(spread, sp);
    }
    const r = el.getBoundingClientRect();
    return {
      label: (el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 22),
      box: [r.left - (ring + spread), r.top - (ring + spread), r.right + ox, r.bottom + oy].map((v) => +v.toFixed(1)),
      raw: [r.left, r.top, r.right, r.bottom].map((v) => +v.toFixed(1)),
    };
  };
  const items = plates.map(extent);
  const hits = [];
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i].box, b = items[j].box;
      const ox = Math.min(a[2], b[2]) - Math.max(a[0], b[0]);
      const oy = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
      if (ox > 0 && oy > 0) hits.push({ a: items[i].label, b: items[j].label, overlapPx: [+ox.toFixed(1), +oy.toFixed(1)] });
    }
  }
  const cs = getComputedStyle(root);
  return {
    viewport: [innerWidth, innerHeight],
    gap: cs.getPropertyValue("--gap").trim(),
    plates: items.length,
    overlaps: hits,
    left: items.filter((p) => p.box[0] < innerWidth * 0.35 && p.box[1] < innerHeight * 0.6).map((p) => ({ label: p.label, box: p.box })),
  };
})()