// The playground page: the editor with its line gutter, the fidelity switch,
// the diagnostics list, and the preview. cyanotype.js, loaded first, defines globalThis.cyanotype
// (scripts/build-playground.mjs).

const { compile, examples } = globalThis.cyanotype;
const source = document.getElementById("source");
const gutter = document.querySelector(".gutter");
const preview = document.getElementById("preview");
const problems = document.getElementById("diagnostics");

const INDENT = "    "; // the indent the examples use
const DELAY = 300; // ms after the last keystroke before the preview recompiles

let fidelity = document.querySelector('input[name="fidelity"]:checked').value;
let timer;

// A source with errors leaves the last good render in place, dimmed, so the
// preview does not blank out on every half-typed line. Replacing srcdoc
// reloads the frame, so its scroll position is carried over by hand.
function renderPreview() {
  const { html, diagnostics } = compile(source.value, fidelity);
  showDiagnostics(diagnostics);
  preview.classList.toggle("stale", html === null);
  if (html === null || html === preview.srcdoc) return;
  const { scrollX, scrollY } = preview.contentWindow;
  preview.addEventListener("load", () => preview.contentWindow.scrollTo(scrollX, scrollY), { once: true });
  preview.srcdoc = html;
}

// One item per diagnostic, in the order the CLI prints them. An item with a
// line is a button that jumps there; "Empty document" has no line to jump to.
function showDiagnostics(diagnostics) {
  problems.replaceChildren(...diagnostics.map((d) => {
    const row = document.createElement(d.line === undefined ? "div" : "button");
    row.className = d.warning ? "warning" : "error";
    row.append(span("kind", row.className));
    if (d.line !== undefined) {
      row.type = "button";
      row.append(span("where", `Line ${d.line}`));
      row.addEventListener("click", () => jumpToLine(d.line));
    }
    row.append(d.message);
    const item = document.createElement("li");
    item.append(row);
    return item;
  }));
}

function span(className, text) {
  const element = document.createElement("span");
  element.className = className;
  element.textContent = text;
  return element;
}

// Puts the cursor at the first non-blank character of a line and scrolls the
// line to the middle of the editor.
function jumpToLine(line) {
  const lines = source.value.split("\n");
  const start = lines.slice(0, line - 1).reduce((at, l) => at + l.length + 1, 0);
  const caret = start + lines[line - 1].match(/^\s*/)[0].length;
  source.focus();
  source.setSelectionRange(caret, caret);
  const height = parseFloat(getComputedStyle(source).lineHeight);
  source.scrollTop = (line - 1) * height - (source.clientHeight - height) / 2;
}

function updateGutter() {
  const lines = source.value.split("\n").length;
  if (gutter.dataset.lines === String(lines)) return;
  gutter.dataset.lines = lines;
  gutter.textContent = Array.from({ length: lines }, (_, i) => i + 1).join("\n");
}

// execCommand keeps the insertion on the textarea's undo stack; setRangeText
// is the fallback where it is unsupported, and fires no input event itself.
function insert(text) {
  if (document.execCommand("insertText", false, text)) return;
  source.setRangeText(text, source.selectionStart, source.selectionEnd, "end");
  source.dispatchEvent(new Event("input"));
}

// Tab indents. Escape, then Tab, leaves the editor as Tab normally would, so a
// keyboard user is never trapped in it.
let escaped = false;
source.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    escaped = true;
    return;
  }
  if (e.key === "Tab" && !escaped && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    insert(INDENT);
  }
  escaped = false;
});
source.addEventListener("blur", () => (escaped = false));

source.addEventListener("input", () => {
  updateGutter();
  clearTimeout(timer);
  timer = setTimeout(renderPreview, DELAY);
});
source.addEventListener("scroll", () => (gutter.scrollTop = source.scrollTop));

for (const radio of document.querySelectorAll('input[name="fidelity"]'))
  radio.addEventListener("change", () => {
    fidelity = radio.value;
    renderPreview();
  });

source.value = examples["login.ui"];
updateGutter();
renderPreview();
