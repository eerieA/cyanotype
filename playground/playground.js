// The playground page: the editor with its line gutter, the toolbar, the
// diagnostics list, and the preview. cyanotype.js, loaded first, defines globalThis.cyanotype
// (scripts/build-playground.mjs).

const { compile, examples } = globalThis.cyanotype;
const source = document.getElementById("source");
const gutter = document.querySelector(".gutter");
const preview = document.getElementById("preview");
const problems = document.getElementById("diagnostics");
const noProblems = document.getElementById("no-problems");
const problemCount = document.getElementById("problem-count");
const tabs = [...document.querySelectorAll('[role="tab"]')];
const picker = document.getElementById("examples");
const notice = document.getElementById("notice");
const downloadButton = document.getElementById("download");
const radios = [...document.querySelectorAll('input[name="fidelity"]')];

const INDENT = "    "; // the indent the examples use
const DELAY = 300; // ms after the last keystroke before the preview recompiles
const SAVE_KEY = "cyanotype-playground-source";
const DEFAULT_EXAMPLE = "login.ui";
const LABEL_MAX = 16;

let fidelity = document.querySelector('input[name="fidelity"]:checked').value;
let timer;

// A source with errors leaves the last good render in place, dimmed, so the
// preview does not blank out on every half-typed line. Replacing srcdoc
// reloads the frame, so its scroll position is carried over by hand.
function renderPreview() {
  const { html, diagnostics } = compile(source.value, fidelity);
  showDiagnostics(diagnostics);
  preview.classList.toggle("stale", html === null);
  downloadButton.disabled = html === null;
  if (html === null || html === preview.srcdoc) return;
  const { scrollX, scrollY } = preview.contentWindow;
  preview.addEventListener("load", () => preview.contentWindow.scrollTo(scrollX, scrollY), { once: true });
  preview.srcdoc = html;
}

// One item per diagnostic, in the order the CLI prints them. An item with a
// line is a button that jumps there; "Empty document" has no line to jump to.
// The Problems tab counts them, in red when any is an error, so they are seen
// while the Structure tab is open.
function showDiagnostics(diagnostics) {
  noProblems.hidden = diagnostics.length > 0;
  problemCount.textContent = diagnostics.length || "";
  problemCount.classList.toggle("error", diagnostics.some((d) => !d.warning));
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

// --- Tabs --------------------------------------------------------------------

// The WAI-ARIA tabs pattern: only the selected tab is in the Tab order, the
// arrow keys and Home and End move between tabs, and a tab shows its panel as
// soon as it is focused.
function selectTab(tab) {
  for (const t of tabs) {
    const selected = t === tab;
    t.setAttribute("aria-selected", selected);
    t.tabIndex = selected ? 0 : -1;
    document.getElementById(t.getAttribute("aria-controls")).hidden = !selected;
  }
}

for (const tab of tabs) {
  tab.addEventListener("click", () => selectTab(tab));
  tab.addEventListener("keydown", (e) => {
    const at = tabs.indexOf(tab);
    const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const next = tabs[(to + tabs.length) % tabs.length];
    next.focus();
    selectTab(next);
  });
}

// --- Share links -------------------------------------------------------------

// A link's hash is "#<stop>/<source>", the source deflated and then
// base64url-encoded so it survives in a URL.
async function linkFor(text, stop) {
  const bytes = await transform(new TextEncoder().encode(text), new CompressionStream("deflate-raw"));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  const data = btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `${location.href.split("#")[0]}#${stop}/${data}`;
}

// Throws on a hash that is not a link this page wrote.
async function readLink(hash) {
  const [, stop, data] = hash.match(/^#(\w+)\/([\w-]+)$/) ?? [];
  if (!radios.some((radio) => radio.value === stop)) throw new Error(`not a link: ${hash}`);
  const binary = atob(data.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  const text = new TextDecoder("utf-8", { fatal: true })
    .decode(await transform(bytes, new DecompressionStream("deflate-raw")));
  return { stop, text };
}

async function transform(bytes, stream) {
  const piped = new Blob([bytes]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(piped).arrayBuffer());
}

async function openLink() {
  try {
    const { stop, text } = await readLink(location.hash);
    fidelity = stop;
    radios.find((radio) => radio.value === stop).checked = true;
    show(text);
    return true;
  } catch {
    say("This link is damaged, so it could not be opened.");
    return false;
  }
}

// A source opened from a link stays in the address bar until the page changes,
// so a reload shows the link again. The first change makes the source the
// visitor's own: the link leaves the address bar and the source is autosaved.
function claim() {
  if (location.hash) history.replaceState(null, "", location.href.split("#")[0]);
  try {
    localStorage.setItem(SAVE_KEY, source.value);
  } catch {
    // Storage can be off (private windows, blocked site data); the page works without it.
  }
}

function saved() {
  try {
    return localStorage.getItem(SAVE_KEY);
  } catch {
    return null;
  }
}

let noticeTimer;
function say(text) {
  notice.textContent = text;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => (notice.textContent = ""), 5000);
}

// --- Toolbar -----------------------------------------------------------------

document.getElementById("copy-link").addEventListener("click", async () => {
  const url = await linkFor(source.value, fidelity);
  try {
    await navigator.clipboard.writeText(url);
    say("Link copied.");
  } catch {
    // No clipboard access (an insecure origin, or permission refused).
    history.replaceState(null, "", url);
    say("Could not copy. The link is in the address bar.");
  }
});

// Downloads exactly what the CLI would write for this source and stop.
downloadButton.addEventListener("click", () => {
  clearTimeout(timer);
  renderPreview(); // the source may have changed since the last render
  if (downloadButton.disabled) return;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([preview.srcdoc], { type: "text/html" }));
  a.download = "cyanotype.html";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href));
});

// Selecting all and inserting keeps the replaced source on the undo stack, so
// Ctrl+Z brings it back.
picker.addEventListener("change", () => {
  if (!picker.value) return;
  source.focus();
  source.select();
  insert(examples[picker.value]);
  source.setSelectionRange(0, 0);
  source.scrollTop = 0;
  picker.value = "";
  clearTimeout(timer);
  renderPreview();
});

for (const radio of radios)
  radio.addEventListener("change", () => {
    fidelity = radio.value;
    claim();
    renderPreview();
  });

// --- Editor ------------------------------------------------------------------

source.addEventListener("input", () => {
  updateGutter();
  claim();
  clearTimeout(timer);
  timer = setTimeout(renderPreview, DELAY);
});
source.addEventListener("scroll", () => (gutter.scrollTop = source.scrollTop));

function show(text) {
  source.value = text;
  updateGutter();
  renderPreview();
}

// --- Start -------------------------------------------------------------------

// A label is the file name, without its folder or ".ui", cut to LABEL_MAX
// characters so the longest one does not set the picker's width. The option's
// title holds the full path.
for (const name of Object.keys(examples)) {
  const file = name.split("/").pop().replace(/\.ui$/, "");
  const label = file.length > LABEL_MAX ? file.slice(0, LABEL_MAX) + "…" : file;
  const option = new Option(label, name);
  option.title = name;
  picker.add(option);
}

// A link wins over the autosaved source, which wins over the default example,
// so a shared link always shows what its sender meant.
(async () => {
  if (location.hash && (await openLink())) return;
  show(saved() ?? examples[DEFAULT_EXAMPLE]);
})();
window.addEventListener("hashchange", () => location.hash && openLink());
