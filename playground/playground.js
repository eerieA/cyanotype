// The playground page: the editor with its line gutter, the fidelity switch,
// and the preview. cyanotype.js, loaded first, defines globalThis.cyanotype
// (scripts/build-playground.mjs).

const { compile, examples } = globalThis.cyanotype;
const source = document.getElementById("source");
const gutter = document.querySelector(".gutter");
const preview = document.getElementById("preview");

const INDENT = "    "; // the indent the examples use
const DELAY = 300; // ms after the last keystroke before the preview recompiles

let fidelity = document.querySelector('input[name="fidelity"]:checked').value;
let timer;

// A source with errors leaves the last render in place. Replacing srcdoc
// reloads the frame, so its scroll position is carried over by hand.
function renderPreview() {
  const { html } = compile(source.value, fidelity);
  if (html === null || html === preview.srcdoc) return;
  const { scrollX, scrollY } = preview.contentWindow;
  preview.addEventListener("load", () => preview.contentWindow.scrollTo(scrollX, scrollY), { once: true });
  preview.srcdoc = html;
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
