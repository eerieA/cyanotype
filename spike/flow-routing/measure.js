// SPIKE — throwaway. See docs/engineering/build-plan.md §3.2 and FINDINGS.md.
//
// The manifest: what the render stage hands Layer 2 so it can route edges while
// treating a screen as opaque. Layer 2 gets {size, anchors} -- numbers, never
// nodes.
//
// THE ROW-ANCHOR MODEL. An earlier version of this file anchored edges to
// individual leaves (the SITTERS button), which required predicting flex layout
// including per-glyph text widths. That produced two errors: 15px of horizontal
// drift accumulating along a row, and -- worse -- mispredicted line counts near
// a wrap boundary, each costing a full line-height that propagated down the
// screen (52px on 05edge.ui).
//
// Anchoring to CONTAINERS instead removes the horizontal question entirely: a
// column child's x and width are the container's, known exactly. Only its y
// offset is computed, by summing the heights of preceding siblings.
//
// That leaves ONE unknown, and it is the one this file cannot solve honestly:
// a text node's height depends on how many lines it wraps to, and predicting
// that needs the font. See `wrapUnknown` below -- unpredictable heights are
// REPORTED, not guessed past.

const { parse } = require("../../src/parser");

// --- Metrics -----------------------------------------------------------------
// Mirrors of src/renderer.js STYLESHEET. The duplication is a finding, not a
// design: see FINDINGS.md "the stylesheet is the real source of truth".

const SCREEN_W = 375;
const SCREEN_PAD = 16;        // .screen-body padding
const TITLE_H = 35;           // .screen-title: 8px*2 pad + 18px line + 1px rule
const BOX_PAD = 12;           // .box padding
const BOX_BORDER = 1;
const BTN_H = 37;             // .btn: 8px*2 pad + 1px*2 border + 19px line
const INPUT_H = 37;
const TEXT_LINE = { sm: 16, md: 19, lg: 24, xl: 32 };

// Average advance width per character, by size class. Only used to decide
// whether a string MIGHT wrap -- never to place anything horizontally. The
// margin below is what makes a 6% error safe.
const CHAR_W = { sm: 6.0, md: 7.0, lg: 9.0, xl: 12.0 };

// How far the true advance width may deviate from CHAR_W, as a fraction.
// 05edge.ui measured ~6% (6.6 px/char actual vs 7.0 assumed); 20% is a
// deliberately loose band, because a false "certain" is a silent 19px error
// while a false "uncertain" is only a diagnostic.
//
// Note this cannot be tuned away: a proportional font has no correct per-char
// constant, so "iiii" and "WWWW" bracket any value chosen.
const WRAP_TOLERANCE = 0.2;

function propNum(node, key, fallback) {
  const v = node.props[key];
  return v == null ? fallback : Number(v);
}

function padOf(node) {
  return node.props.padded ? 16 : propNum(node, "pad", 0);
}

// --- Height ------------------------------------------------------------------
// Every height is returned with a `certain` flag. A screen containing one
// uncertain height above an anchor makes that anchor's y uncertain too, and
// the caller is told rather than handed a plausible number.

function uncertain(h) {
  return { h, certain: false };
}
function certain(h) {
  return { h, certain: true };
}

// Can we predict this string's line count? Only when the whole tolerance band
// around the estimate falls inside ONE line count -- i.e. the pessimistic and
// optimistic widths agree on how many lines this wraps to. Text near a boundary
// is where they disagree, and that is exactly 05edge.ui's failure.
function wrapLines(label, size, width) {
  const est = String(label || "").length * (CHAR_W[size] || CHAR_W.md);
  const lo = Math.max(1, Math.ceil((est * (1 - WRAP_TOLERANCE)) / width));
  const hi = Math.max(1, Math.ceil((est * (1 + WRAP_TOLERANCE)) / width));
  // The band decides CERTAINTY; the unbiased midpoint stays the estimate, so a
  // flagged-uncertain height is still the best guess rather than a pessimistic
  // one. Reporting `hi` here inflates every uncertain block by a whole line.
  const mid = Math.max(1, Math.ceil(est / width));
  return lo === hi ? certain(mid) : uncertain(mid);
}

function heightAt(node, width) {
  switch (node.type) {
    case "text": {
      const size = node.props.size || "md";
      const w = wrapLines(node.label, size, width);
      const h = w.h * TEXT_LINE[size];
      return w.certain ? certain(h) : uncertain(h);
    }

    // Fixed-height leaves: no text flow, so no font question.
    case "button":
      return certain(BTN_H);
    case "input":
      return certain(INPUT_H);
    case "image":
      return certain(propNum(node, "h", 80));

    case "box": {
      const inner = width - BOX_PAD * 2 - BOX_BORDER * 2;
      const kids = node.children.map((c) => heightAt(c, inner));
      const sum = kids.reduce((a, k) => a + k.h, 0);
      const h = sum + BOX_PAD * 2 + BOX_BORDER * 2;
      return kids.every((k) => k.certain) ? certain(h) : uncertain(h);
    }

    case "row": {
      // A row's height is its tallest child. Children are laid out on the main
      // axis, so their WIDTHS matter here -- which is the horizontal question
      // this model exists to avoid. Rows of fixed-height leaves (the tabbar
      // case, and every edge source in the corpus) are certain regardless,
      // because every child is the same known height whatever its width.
      const pad = padOf(node);
      const kids = node.children.map((c) => heightAt(c, width - pad * 2));
      const h = Math.max(0, ...kids.map((k) => k.h)) + pad * 2;
      const allFixed = node.children.every((c) =>
        ["button", "input", "image"].includes(c.type)
      );
      return allFixed || kids.every((k) => k.certain) ? certain(h) : uncertain(h);
    }

    case "column": {
      const gap = propNum(node, "gap", 0);
      const pad = padOf(node);
      const inner = width - pad * 2;
      const kids = node.children.map((c) => heightAt(c, inner));
      const sum = kids.reduce((a, k) => a + k.h, 0);
      const h = sum + gap * Math.max(0, kids.length - 1) + pad * 2;
      return kids.every((k) => k.certain) ? certain(h) : uncertain(h);
    }

    default:
      return certain(0);
  }
}

// --- Anchor placement --------------------------------------------------------
// Walk the tree recording an anchor rect for each ADDRESSABLE CONTAINER. x and
// width come from the containing column and are exact; y is accumulated.
//
// An anchor is uncertain if anything above it in document order was, because a
// mispredicted line count shifts everything below it.

const ADDRESSABLE = ["row", "column", "box"];

function place(node, x, y, width, out, name, certainSoFar) {
  if (ADDRESSABLE.includes(node.type) && name) {
    const self = heightAt(node, width);
    out[name] = {
      x,
      y,
      w: width,
      h: self.h,
      certain: certainSoFar && self.certain,
    };
  }

  const gap = propNum(node, "gap", 0);
  const pad = padOf(node);

  if (node.type === "column" || node.type === "box") {
    const isBox = node.type === "box";
    const inset = isBox ? BOX_PAD + BOX_BORDER : pad;
    const inner = width - inset * 2;
    let cy = y + inset;
    let ok = certainSoFar;

    node.children.forEach((c, i) => {
      // Containers are named by label if they have one, else positionally --
      // "the 3rd row". Naming is an open question; see FINDINGS.md.
      const childName = c.label || `${node.type === "box" ? "box" : "col"}.${i}`;
      place(c, x + inset, cy, inner, out, childName, ok);
      const kh = heightAt(c, inner);
      cy += kh.h + (isBox ? 0 : gap);
      ok = ok && kh.certain;
    });
  }
  // A row's children are NOT descended into. That is the model: the row is the
  // addressable unit, and its interior is exactly the horizontal question we
  // decline to answer.
}

function manifest(source, anchorNames = {}) {
  const ast = parse(source);
  if (ast.type !== "screen") throw new Error("spike expects a single screen");

  const bodyW = SCREEN_W - SCREEN_PAD * 2;
  const anchors = {};
  let y = TITLE_H + SCREEN_PAD;
  let ok = true;

  ast.children.forEach((child, i) => {
    place(child, SCREEN_PAD, y, bodyW, anchors, `root.${i}`, ok);
    const h = heightAt(child, bodyW);
    y += h.h;
    ok = ok && h.certain;
  });

  return {
    label: ast.label,
    size: { w: SCREEN_W, h: y + SCREEN_PAD },
    anchors,
    // A screen whose total height is uncertain is still routable: edges attach
    // to anchors, and an anchor above the first wrapping text is exact.
    certain: ok,
  };
}

module.exports = { manifest, heightAt };
