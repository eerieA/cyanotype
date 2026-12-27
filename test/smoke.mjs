#!/usr/bin/env node
// The smoke test: compile every example at every fidelity stop, hold login's
// markup to its baseline, check each flow page in a headless browser, hold the
// playground's bundle and built page to the CLI, confirm broken sources fail
// with their line, and confirm the committed reference is current.
//
//   npm test                    every group
//   npm test -- edges           one group (GROUPS, below), at every stop it covers
//   npm test -- edges:wire docs a group at one stop, and another group
//
// Each group runs in a process of its own, several at once, and writes into its
// own folder under build/smoke/, so groups must not read each other's output.

import { spawn, spawnSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join, basename } from "node:path";
import { createRequire } from "node:module";
import vm from "node:vm";
import { deflateRawSync } from "node:zlib";
import { ROOT, CLI, BUILD, findBrowser, outName, compile, body } from "../scripts/driver.mjs";
import { OUT, buildPlayground } from "../scripts/build-playground.mjs";

const require = createRequire(import.meta.url);
const { render } = require(join(ROOT, "src", "renderer.js"));
const { STOPS } = require(join(ROOT, "src", "components", "theme.css.js"));
const { parse, rootsOf } = require(join(ROOT, "src", "parser.js"));
const { format, minify } = require(join(ROOT, "src", "format.js"));

const exDir = join(ROOT, "examples");
const bad = join(BUILD, "_bad.ui"); // where a check writes a source the CLI must refuse
const missingBrace = 'screen "X" {\n';

// What `npm test` runs, by the name it is asked for. A group in STOP_GROUPS
// runs once for each fidelity stop.
const STOP_GROUPS = {
  pages: checkPages,
  edges: (stop) => { checkBackEdges(stop); checkRegionEdges(stop); checkTopEdges(stop); checkTreeEdges(stop); },
  layout: (stop) => { checkParts(stop); checkPanes(stop); checkFields(stop); checkBezels(stop); },
};
const GROUPS = {
  ...Object.fromEntries(Object.entries(STOP_GROUPS).flatMap(([name, check]) =>
    Object.keys(STOPS).map((stop) => [`${name}:${stop}`, () => check(stop)]))),
  playground: checkPlayground,
  views: checkViews,
  format: checkFormat,
  errors: checkErrors,
  names: checkNames,
  markup: checkMarkup,
  docs: checkDocs,
};

// Every example compiles to non-trivial HTML, and a flow's page is measured.
function checkPages(stop) {
  const examples = readdirSync(exDir).filter((f) => f.endsWith(".ui"));
  if (examples.length === 0) throw new Error("no examples/*.ui found");
  for (const ex of examples) {
    const out = compile(join(exDir, ex), undefined, stop);
    const html = readFileSync(out, "utf8");
    if (!html.includes("<!doctype html>") || !/class="screen[ "]/.test(html))
      throw new Error(`${ex} at ${stop}: output missing expected wireframe markup`);
    console.log(`  ok  ${ex} at ${stop} -> ${out} (${html.length} bytes)`);
  }

  // login's markup is frozen at examples/login.body.html, at
  // every stop: only the stylesheet may differ, so compare <body> alone.
  const baseline = readFileSync(join(exDir, "login.body.html"), "utf8");
  if (body(readFileSync(outName("login.ui", stop, ".html"), "utf8")) !== baseline)
    throw new Error(`login.ui at ${stop}: <body> differs from examples/login.body.html`);
  console.log(`  ok  login.ui <body> at ${stop} matches examples/login.body.html`);

  for (const ex of examples) {
    const source = readFileSync(join(exDir, ex), "utf8");
    if (/^flow\b/m.test(source)) checkFlowPage(ex, source, stop);
  }
}

// The playground compiles every example as the CLI does: the same HTML byte
// for byte, and the same diagnostics. Its parse is the parser's, for the
// Structure panel to draw.
function checkPlayground() {
  const playground = loadPlayground();
  for (const [name, source] of Object.entries(playground.examples)) {
    const file = join(exDir, name);
    for (const stop of Object.keys(STOPS)) {
      const cli = spawnSync("node", [CLI, "--fidelity", stop, file], { encoding: "utf8", maxBuffer: 20 * 1024 * 1024 });
      const { html, diagnostics, ast } = playground.compile(source, stop);
      const stderr = diagnostics
        .map((d) => `${file}: Line ${d.line}: ${d.warning ? "warning: " : ""}${d.message}\n`).join("");
      if (html !== (cli.status === 0 ? cli.stdout : null) || stderr !== cli.stderr)
        throw new Error(`${name} at ${stop}: the playground's output differs from the CLI's`);
      if (JSON.stringify(ast) !== JSON.stringify(parse(source)))
        throw new Error(`${name} at ${stop}: the playground's parse differs from the parser's`);
    }
    console.log(`  ok  ${name}: the playground matches the CLI at every stop`);
  }

  // The Structure panel describes types from the bundle's vocabularies, so
  // they must be src/'s. JSON drops each entry's render function, which the
  // panel does not read.
  const vocabularies = {
    registry: require(join(ROOT, "src", "components", "registry.js")).registry,
    STATE_FLAGS: require(join(ROOT, "src", "components", "registry.js")).STATE_FLAGS,
    vocabulary: require(join(ROOT, "src", "flow", "vocabulary.js")).vocabulary,
  };
  for (const [name, value] of Object.entries(vocabularies))
    if (JSON.stringify(playground[name]) !== JSON.stringify(value))
      throw new Error(`the playground's ${name} differs from src/'s`);
  console.log(`  ok  the playground's vocabularies are src/'s`);

  // The built page itself, opened on share links: a screen and a flow render
  // as the CLI writes them, at the link's stop rather than the page's default.
  for (const [name, stop] of [["login.ui", "mid"], ["password-reset.ui", "wire"]]) {
    const file = join(exDir, name);
    const page = openPlayground(readFileSync(file, "utf8"), stop);
    const cli = spawnSync("node", [CLI, "--fidelity", stop, file], { encoding: "utf8", maxBuffer: 20 * 1024 * 1024 });
    if (page.srcdoc !== cli.stdout || page.stale || page.problems.length !== 0 || page.count !== 0)
      throw new Error(`${name} at ${stop}: the playground page does not show what the CLI writes`);
    const ast = parse(readFileSync(file, "utf8"));
    const nodes = (node) => node.children.reduce((n, child) => n + nodes(child), 1);
    const expected = nodes(ast) - (ast.type === "__root__" ? 1 : 0);
    if (page.rows !== expected)
      throw new Error(`${name}: the playground's outline has ${page.rows} rows, the source ${expected} nodes`);
    console.log(`  ok  the playground page renders ${name} at ${stop} as the CLI does, outlined in ${expected} rows`);
  }

  // The Graph tab draws every node of every flow as a box and every edge, with
  // no coordinate left unworked: each flow example, then a source whose `to`
  // names no node, which draws a stub. That source does not validate, and the
  // graph is drawn all the same.
  const dangling = `screen "A"\nscreen "B"\nflow {\n  stage {\n    step "A" {\n      to "B"\n      to "Nowhere"\n    }\n  }\n`
    + `  stage {\n    step "B"\n  }\n}\n`;
  const graphSources = Object.entries(playground.examples).filter(([, source]) => /^flow\b/m.test(source));
  for (const [name, source] of [...graphSources, ["a dangling to", dangling]]) {
    const expected = graphOf(source);
    const drawn = openGraph(source);
    if (JSON.stringify(drawn) !== JSON.stringify({ ...expected, unplaced: 0 }))
      throw new Error(`${name}: the Graph tab drew ${JSON.stringify(drawn)}, the source holds ${JSON.stringify(expected)}`);
    console.log(`  ok  the Graph tab draws ${name}: ${expected.boxes} boxes, ${expected.edges} edges, ${expected.stubs} stubs`);
  }

  // The playground page lists a broken source's errors as the CLI prints them,
  // counts them on the Problems tab, and dims the preview: a syntax error,
  // then an error the validator finds.
  const broken = {
    "a missing brace": missingBrace,
    "a misnamed from:": `screen "A" {\n    button "Stop"\n}\nscreen "B"\n`
      + `flow {\n  stage {\n    step "A" {\n      to "B" from:"Go"\n    }\n  }\n  stage {\n    step "B"\n  }\n}\n`,
  };
  for (const [what, src] of Object.entries(broken)) {
    writeFileSync(bad, src);
    const cli = spawnSync("node", [CLI, bad], { encoding: "utf8" }).stderr
      .split("\n").filter(Boolean).map((l) => l.slice(`${bad}: `.length));
    const page = openPlayground(src, "lofi");
    if (cli.length === 0 || JSON.stringify(page.problems) !== JSON.stringify(cli) || !page.stale
        || page.count !== cli.length)
      throw new Error(`${what}: the playground page lists ${JSON.stringify(page.problems)}, `
        + `counts ${page.count}, the CLI ${JSON.stringify(cli)}${page.stale ? "" : ", and the preview is not dimmed"}`);
    console.log(`  ok  the playground page lists ${what} as the CLI does: ${page.problems.join("; ")}`);
  }
}

// A source that does not parse is refused, with the line at fault.
function checkErrors() {
  const playground = loadPlayground();

  // Negative case: unbalanced brace must be rejected with a non-zero exit.
  writeFileSync(bad, 'screen "X" {');
  const r = spawnSync("node", [CLI, bad], { encoding: "utf8" });
  if (r.status === 0 || r.stderr.trim() !== `${bad}: Line 1: missing '}'`)
    throw new Error(`expected a line-1 "missing '}'" error on an unbalanced brace, got:\n${r.stderr}`);
  console.log(`  ok  rejects malformed input: ${r.stderr.trim()}`);

  // Each syntax error carries its line as a property too, for callers that
  // point at the line rather than print the message.
  const syntaxErrors = {
    "an unterminated string": ['screen "X\n', 2],
    "x:0": ['screen "X" {\n  row x:0\n}\n', 2],
    "two labels": ['screen "X" "Y"\n', 1],
    "a brace where a type belongs": ['screen "X" {\n  {\n}\n', 2],
    "a missing brace": [missingBrace, 2],
    "an unexpected brace": ['screen "X"\n}\n', 2],
  };
  for (const [what, [src, line]] of Object.entries(syntaxErrors)) {
    let error;
    try { parse(src); } catch (e) { error = e; }
    if (error?.line !== line || !error.message.startsWith(`Line ${line}: `))
      throw new Error(`expected ${what} to throw at line ${line}, got: ${error?.message} (line ${error?.line})`);
    const { html, diagnostics } = playground.compile(src);
    if (html !== null || diagnostics.length !== 1 || diagnostics[0].line !== line
        || `Line ${line}: ${diagnostics[0].message}` !== error.message)
      throw new Error(`expected the playground to report ${what} at line ${line}, got: ${JSON.stringify(diagnostics)}`);
    console.log(`  ok  ${what} throws with line ${line}: ${error.message}`);
  }
}

// What a type's own markup holds.
function checkMarkup() {
  const playground = loadPlayground();

  // Every type that takes name: writes it into its markup, once, and only when
  // it is written.
  const { registry } = require(join(ROOT, "src", "components", "registry.js"));
  const named = Object.keys(registry).filter((type) => registry[type].props.name);
  if (named.length === 0) throw new Error("no type takes name:");
  for (const type of named) {
    const count = (src) => render(parse(src)).split(" data-name=").length - 1;
    if (!render(parse(`${type} name:spot`)).includes(' data-name="spot"') || count(`${type} name:spot`) !== 1 || count(type) !== 0)
      throw new Error(`${type}: name: is not written into its markup exactly once`);
  }
  console.log(`  ok  name: is in the markup of ${named.join(", ")}`);

  // A field draws its hint until it has a value, then the value alone, marked
  // as filled. A value written as digits is a number to the parser.
  for (const type of ["input", "search"]) {
    const field = (props) => render(parse(`${type} ${props}`)).split("<body>")[1];
    const [empty, filled, digits] = [field('placeholder:"Hint"'), field('placeholder:"Hint" value:"Typed"'), field("value:0")];
    if (!empty.includes("Hint") || empty.includes("input-filled")) throw new Error(`${type}: an empty field does not draw its hint`);
    if (!filled.includes("Typed") || filled.includes("Hint") || !filled.includes("input-filled"))
      throw new Error(`${type}: a filled field does not draw its value alone`);
    if (!digits.includes(">0<") || !digits.includes("input-filled")) throw new Error(`${type}: value:0 is not drawn`);
    console.log(`  ok  ${type}: value: is drawn in place of the hint`);
  }

  // A folder in a tree carries its picture, and a name with none is a bare placeholder.
  const treeIcon = (name) => render(parse(`tree {\n  treeitem "Trips" icon:${name}\n}`)).split("<body>")[1];
  if (!treeIcon("folder").includes('class="icon icon-picture" title="folder"><svg') || !treeIcon("nosuch").includes('class="icon" title="nosuch"></span>'))
    throw new Error("icon:folder does not carry its picture, or an unknown name is not a bare placeholder");
  console.log("  ok  icon:folder carries its picture, and an unknown name is a bare placeholder");

  // A name with a picture carries it in the markup, for a stop to show or hide.
  if (!/class="icon icon-picture" title="bell"><svg/.test(render(parse('icon "bell"'))))
    throw new Error('icon "bell" does not carry its picture');
  console.log("  ok  a pictured icon carries its picture");

  // A tree item has an arrow only when it holds something, draws what it holds
  // only when it is open, and cannot be both open and closed.
  const inner = ` {\n    treeitem "Inner"\n  }`;
  const treeCases = {
    "a leaf": ['"Item"', { arrow: false, inside: false }],
    "a closed item with nothing written in it": ['"Item" closed', { arrow: true, inside: false }],
    "an item with children, unmarked": [`"Item"${inner}`, { arrow: true, inside: false }],
    "an open item": [`"Item" open${inner}`, { arrow: true, inside: true }],
    "an item both open and closed": [`"Item" open closed${inner}`, "'treeitem' cannot be both 'open' and 'closed'"],
  };
  for (const [what, [item, expected]] of Object.entries(treeCases)) {
    const { html, diagnostics } = playground.compile(`tree {\n  treeitem ${item}\n}\n`);
    const drawn = html === null ? diagnostics.map((d) => `Line ${d.line}: ${d.message}`).join("; ")
      : { arrow: html.includes('class="chevron"'), inside: html.includes(">Inner<") };
    const wanted = typeof expected === "string" ? `Line 2: ${expected}` : expected;
    if (JSON.stringify(drawn) !== JSON.stringify(wanted))
      throw new Error(`tree: ${what} gave ${JSON.stringify(drawn)}, not ${JSON.stringify(wanted)}`);
    console.log(`  ok  tree: ${what}`);
  }
}

// A name a flow uses must mean one thing in the file.
function checkNames() {
  const playground = loadPlayground();

  // An edge's from: must name exactly one control the author wrote (ADR-006),
  // and a name that does not is reported at compile time with its line.
  const misnamed = {
    "a label the screen does not have": ['button "Stop"', "no element"],
    "a label the screen has twice": ['button "Go"\n    text "Go"', "more than one element"],
    "a label only in x: copies": ['button "Go" x:3', "only in x: copies"],
    "an icon": ['icon "Go"', "is an icon"],
    "a control in an accordion that is not open": ['accordion "More" {\n      button "Go"\n    }',
      "is not drawn, because it is inside accordion \"More\" on line 2, which is not 'open'"],
    "a tree item in one that is closed": ['tree {\n      treeitem "More" closed {\n        treeitem "Sub" open {\n          treeitem "Go"\n        }\n      }\n    }',
      "is not drawn, because it is inside treeitem \"More\" on line 3, which is not 'open'"],
  };
  for (const [what, [controls, expected]] of Object.entries(misnamed)) {
    const src = `screen "A" {\n    ${controls}\n}\nscreen "B"\n`
      + `flow {\n  stage {\n    step "A" {\n      to "B" from:"Go"\n    }\n  }\n  stage {\n    step "B"\n  }\n}\n`;
    const line = src.split("\n").findIndex((l) => l.includes("from:")) + 1;
    writeFileSync(bad, src);
    const r = spawnSync("node", [CLI, bad], { encoding: "utf8" });
    if (r.status === 0 || !r.stderr.includes(`Line ${line}: `) || !r.stderr.includes(expected))
      throw new Error(`expected a line-${line} "${expected}" error for ${what}, got:\n${r.stderr}`);
    console.log(`  ok  rejects an edge from ${what}: ${r.stderr.trim().split(": ").slice(1).join(": ")}`);
  }

  // Only a step has controls, so an edge out of a decision cannot name one.
  writeFileSync(bad, `screen "B"\nflow {\n  stage {\n    decision "D" {\n      to "B" from:"Go"\n    }\n    step "B"\n  }\n}\n`);
  const d = spawnSync("node", [CLI, bad], { encoding: "utf8" });
  if (d.status === 0 || !d.stderr.includes("Line 5: ") || !d.stderr.includes("only a step has a screen"))
    throw new Error(`expected a line-5 error for from: on a decision's edge, got:\n${d.stderr}`);
  console.log(`  ok  rejects from: on an edge out of a decision`);

  // part-of: names another screen of the file.
  for (const whole of ["Nowhere", "B"]) {
    writeFileSync(bad, `screen "A"\nscreen "B"\nflow {\n  stage {\n    step "B" part-of:"${whole}"\n  }\n}\n`);
    const p = spawnSync("node", [CLI, bad], { encoding: "utf8" });
    if (p.status === 0 || !p.stderr.includes(`Line 5: part-of: names no other screen in this file: '${whole}'`))
      throw new Error(`expected a line-5 error for part-of:"${whole}", got:\n${p.stderr}`);
    console.log(`  ok  rejects part-of:"${whole}" on step "B"`);
  }

  // Region names: from: and into: find a region by its name:, and each way a
  // name can fail to mean one region is reported with its line.
  const regions = ({ a = "column name:side", b = "column name:main", from = "side", into = "main", part = `part-of:"A" into:side` }) =>
    `screen "A" {\n  ${a}\n}\nscreen "B" {\n  ${b}\n}\nscreen "P"\nflow {\n  stage {\n    step "A" {\n      to "B" from:${from} into:${into}\n`
    + `      to "D"\n    }\n  }\n  stage {\n    decision "D"\n    step "B"\n    step "P" ${part}\n  }\n}\n`;
  const intoDecision = regions({}).replace('to "D"', 'to "D" into:main');
  const nameCases = {
    "regions named once each": [regions({}), null],
    "a number as a name": [regions({ a: "column name:5", from: "5", part: "" }), null],
    "one name in two screens": [regions({ b: "column name:side", into: "side" }), null],
    "from: an unknown name": [regions({ from: "nowhere" }), 'Line 11: no element in screen \'A\' is labelled or named "nowhere"'],
    "into: an unknown name": [regions({ into: "nowhere" }), 'Line 11: no element in screen \'B\' is labelled or named "nowhere"'],
    "a step into: an unknown name": [regions({ part: `part-of:"A" into:nowhere` }), 'Line 18: no element in screen \'A\' is labelled or named "nowhere"'],
    "a repeated name": [regions({ b: "column name:main\n  row name:main" }), "Line 6: a region named 'main' is already in this screen, on line 5"],
    "a name beneath an x:": [regions({ b: "row x:2 {\n    column name:main\n  }" }), "Line 6: name: cannot be used beneath an x:"],
    "a name that is also a label": [regions({ a: 'column name:side\n  button "side"' }), "Line 12: more than one element in screen 'A' is labelled or named \"side\""],
    "into: on an edge to a decision": [intoDecision, "Line 12: into: names a place in a screen, and 'D' is a decision"],
    "into: on a step without part-of:": [regions({ part: "into:side" }), "Line 18: into: on a step says where in its part-of: screen it goes"],
  };
  for (const [what, [src, expected]] of Object.entries(nameCases)) {
    const { html, diagnostics } = playground.compile(src);
    const found = diagnostics.map((d) => `Line ${d.line}: ${d.message}`);
    if (expected === null ? html === null || found.length > 0 : html !== null || !found.some((f) => f.startsWith(expected)))
      throw new Error(`${what}: expected ${expected ?? "no diagnostics"}, got: ${found.join("; ") || "none"}`);
    console.log(`  ok  ${expected === null ? "accepts" : "rejects"} ${what}`);
  }
}

// The committed reference must be what docs-gen makes of the vocabulary now.
function checkDocs() {
  const docs = spawnSync("node", [join(ROOT, "src", "docs-gen.js"), "--check"], { encoding: "utf8" });
  if (docs.status !== 0) throw new Error(`docs-gen --check failed:\n${docs.stderr}`);
  console.log(`  ok  docs/dsl-reference.md is current`);
}

// --flow and --screen draw one of a file's flows or screens, named alike here to
// show that each option finds its own type. The playground does the same, from a
// share link that ends in the view.
function checkViews() {
  const playground = loadPlayground();
  const source = `screen "A" {\n  button "Go"\n}\nscreen "B & C"\nflow "All" {\n  stage {\n    step "A" {\n      to "B & C" from:"Go"\n    }\n  }\n`
    + `  stage {\n    step "B & C"\n  }\n}\nflow "A" {\n  stage {\n    step "A"\n  }\n}\n`;
  const file = join(BUILD, "_views.ui");
  writeFileSync(file, source);
  const run = (...args) => spawnSync("node", [CLI, ...args, file], { encoding: "utf8" });
  const drawn = ({ stdout }) => ["flow", "flow-node", "screen"].map((c) => stdout.match(new RegExp(`class="${c}[" ]`, "g"))?.length ?? 0).join();
  const cases = [
    ["the whole file", [], undefined, "2,3,3"],
    ["--flow A", ["--flow", "A"], { type: "flow", name: "A" }, "1,1,1"],
    ["--flow=All", ["--flow=All"], { type: "flow", name: "All" }, "1,2,2"],
    ["--screen A", ["--screen", "A"], { type: "screen", name: "A" }, "0,0,1"],
  ];
  for (const [what, args, view, expected] of cases) {
    const cli = run(...args);
    if (cli.status !== 0 || drawn(cli) !== expected) throw new Error(`${what}: drew ${drawn(cli)} flows, nodes and screens, not ${expected}\n${cli.stderr}`);
    if (playground.compile(source, "lofi", view).html !== cli.stdout) throw new Error(`${what}: the playground's output differs from the CLI's`);
  }
  console.log("  ok  --flow and --screen each draw one of the file's");

  const refused = [
    [["--screen", "Nowhere"], `${file}: no screen named "Nowhere" in this file; its screens are "A", "B & C"`],
    [["--flow", "A", "--screen", "A"], "usage: "],
  ];
  for (const [args, expected] of refused) {
    const cli = run(...args);
    if (cli.status !== 1 || cli.stdout !== "" || !cli.stderr.startsWith(expected)) throw new Error(`${args.join(" ")}: expected ${expected}, got:\n${cli.stderr}`);
  }
  console.log("  ok  rejects a view the file does not have, and two at once");

  const page = openPlayground(source, "mid", "/screen/B%20%26%20C");
  if (page.srcdoc !== run("--fidelity", "mid", "--screen", "B & C").stdout) throw new Error("the playground page does not open a link at its view");
  console.log("  ok  the playground page opens a link at its view");
}

// --format and --minify rewrite a source's layout and nothing else: every
// example keeps its tree and its comments, a second pass changes nothing, and
// a minified source formats to what the original does.
function checkFormat() {
  const tree = (source) => JSON.stringify(parse(source), (key, value) => (key === "line" || key === "end" ? undefined : value));
  const examples = readdirSync(exDir, { recursive: true }).filter((f) => f.endsWith(".ui"));
  for (const ex of examples) {
    const source = readFileSync(join(exDir, ex), "utf8");
    const comments = (text) => text.split("\n").map((l) => l.trim()).filter((l) => l.startsWith("#")).join("\n");
    for (const rewrite of [format, minify]) {
      const out = rewrite(source);
      if (tree(out) !== tree(source)) throw new Error(`${ex}: ${rewrite.name} changes the tree`);
      if (comments(out) !== comments(source)) throw new Error(`${ex}: ${rewrite.name} changes the comments`);
      if (rewrite(out) !== out) throw new Error(`${ex}: ${rewrite.name} twice differs from once`);
    }
    if (/^\s/m.test(minify(source))) throw new Error(`${ex}: minify leaves indentation or a blank line`);
    const blankless = (text) => text.replace(/\n{2,}/g, "\n");
    if (format(minify(source)) !== blankless(format(source))) throw new Error(`${ex}: minified, it formats differently`);
  }
  console.log(`  ok  format and minify keep the tree and comments of ${examples.length} examples`);

  // Each source, then what format and minify make of it.
  const cases = {
    "a brace in a string or a comment": ['row { # not a {\ntext "a } b"\n}\n', 'row { # not a {\n    text "a } b"\n}\n', 'row { # not a {\ntext "a } b"\n}\n'],
    "a # inside a word": ['row {\ntext a#b {\n}\n}', "row {\n    text a#b {\n    }\n}\n", "row {\ntext a#b {\n}\n}\n"],
    "several braces on a line": ['column { row {\ntext "a"\n} }\n', 'column { row {\n        text "a"\n} }\n', 'column { row {\ntext "a"\n} }\n'],
    "a string over two lines": ['row {\n  text "a\n   b"\n}\n', 'row {\n    text "a\n   b"\n}\n', 'row {\ntext "a\n   b"\n}\n'],
    "blank lines and trailing spaces": ["\nrow {  \n\n\n  divider\t\n}\n\n", "row {\n\n\n    divider\n}\n", "row {\ndivider\n}\n"],
    "CRLF line ends": ["row {\r\n\r\n divider\r\n}\r\n", "row {\r\n\r\n    divider\r\n}\r\n", "row {\r\ndivider\r\n}\r\n"],
  };
  for (const [what, [source, formatted, minified]] of Object.entries(cases)) {
    for (const [rewrite, expected] of [[format, formatted], [minify, minified]])
      if (rewrite(source) !== expected)
        throw new Error(`${what}: ${rewrite.name} gave ${JSON.stringify(rewrite(source))}, not ${JSON.stringify(expected)}`);
    console.log(`  ok  format and minify: ${what}`);
  }

  // The CLI prints either, or writes it, over the input too. It refuses a
  // source that does not parse, and an option that is about drawing.
  const file = join(BUILD, "_format.ui");
  const source = 'row {\n  text "a"\n}\n';
  const run = (...args) => spawnSync("node", [CLI, ...args], { encoding: "utf8" });
  for (const [option, rewrite] of [["--format", format], ["--minify", minify]]) {
    writeFileSync(file, source);
    const printed = run(option, file);
    if (printed.status !== 0 || printed.stdout !== rewrite(source)) throw new Error(`${option}: printed ${JSON.stringify(printed.stdout)}\n${printed.stderr}`);
    if (run(option, file, file).status !== 0 || readFileSync(file, "utf8") !== rewrite(source)) throw new Error(`${option}: did not write over its input`);
  }
  const broken = "row {\n";
  writeFileSync(file, broken);
  const refused = [
    [["--format", file, file], `${file}: Line 2: missing '}'`],
    [["--format", "--minify", file], "usage: "],
    [["--format", "--fidelity", "mid", file], "usage: "],
    [["--minify", "--screen", "A", file], "usage: "],
  ];
  for (const [args, expected] of refused) {
    const cli = run(...args);
    if (cli.status !== 1 || cli.stdout !== "" || !cli.stderr.startsWith(expected)) throw new Error(`${args.join(" ")}: expected ${expected}, got:\n${cli.stderr}`);
  }
  if (readFileSync(file, "utf8") !== broken) throw new Error("--format overwrote a source that does not parse");
  console.log("  ok  --format and --minify print or write, and refuse a broken source and drawing options");
}

// Every device keeps its bezel, though a stop's stylesheet restyles .screen. It
// is a ring of box-shadow, and a desktop's a bar of border.
function checkBezels(stop) {
  const frames = ["phone", "watch", "tablet", "desktop"];
  const probe = join(BUILD, `_bezels.${stop}.html`);
  const read = `document.body.dataset.bezels = [...document.querySelectorAll(".frame > .screen")].map((s) => {
    const c = getComputedStyle(s);
    return c.borderTopWidth + "/" + (c.boxShadow.match(/(\\d+)px$/)?.[1] ?? 0);
  }).join(" ");`;
  writeFileSync(probe, frames.map((f) => render(parse(`screen "S" frame:${f}`), stop)).join("")
    + `<script>${read}</script>`);
  const drawn = dumpDom(pathToFileURL(probe).href).match(/data-bezels="([^"]*)"/)?.[1];
  if (drawn !== "0px/8 0px/8 0px/12 24px/0")
    throw new Error(`bezels at ${stop}: ${frames.join(", ")} drew ${drawn}`);
  console.log(`  ok  every device keeps its bezel at ${stop}`);
}

// The playground's bundle, built fresh and run in a context with no Node
// globals, as a page would run it.
function loadPlayground() {
  const context = vm.createContext({});
  vm.runInContext(readFileSync(join(buildPlayground(), "cyanotype.js"), "utf8"), context);
  return context.cyanotype;
}

// The built playground page, opened on a share link for `source` at `stop`
// (linkTo, below). The preview's srcdoc and the diagnostics list are both in
// the dumped parent document, so no probe script is needed.
function openPlayground(source, stop, view = "") {
  const dump = dumpDom(linkTo(join(OUT, "index.html"), source, stop) + view);
  const frame = /<iframe id="preview"(.*?)><\/iframe>/s.exec(dump);
  const list = /<ul id="diagnostics"[^>]*>(.*?)<\/ul>/s.exec(dump);
  const count = /<span id="problem-count"[^>]*>(\d*)<\/span>/.exec(dump);
  if (!frame || !list || !count) throw new Error(`the playground page did not load: ${url}`);
  const problems = [...list[1].matchAll(/<span class="kind">(\w+)<\/span>(?:<span class="where">(Line \d+)<\/span>)?(.*?)<\/(?:button|div)>/gs)]
    .map(([, kind, where, message]) =>
      [where, kind === "warning" ? "warning" : undefined, unescapeHtml(message)].filter(Boolean).join(": "));
  return {
    srcdoc: unescapeHtml(/ srcdoc="([^"]*)"/.exec(frame[1])?.[1] ?? ""),
    stale: / class="[^"]*\bstale\b/.test(frame[1]),
    problems,
    count: Number(count[1]), // the Problems tab's count, 0 when it shows none
    rows: dump.match(/<li data-path=/g)?.length ?? 0, // the outline's rows
  };
}

// The built playground page on a share link for `source`, with its Graph tab
// opened after the page loads, as a reader opens it: the graph is built while
// the tab is hidden, and its edges are routed when the tab shows. Counts what
// the tab drew, and the paths with a coordinate that is not a number.
function openGraph(source) {
  const probe = join(OUT, "_graph.html");
  const opener = `<script>window.addEventListener("load", () => `
    + `setTimeout(() => document.getElementById("graph-tab").click(), 500));</script>`;
  writeFileSync(probe, readFileSync(join(OUT, "index.html"), "utf8").replace("</body>", `${opener}</body>`));
  const dump = dumpDom(linkTo(probe, source, "lofi"));
  const count = (pattern) => dump.match(pattern)?.length ?? 0;
  return {
    boxes: count(/class="graph-node /g),
    edges: count(/class="graph-edge"/g),
    stubs: count(/class="graph-broken"/g),
    unplaced: count(/ d="[^"]*(NaN|undefined)/g),
  };
}

// What a source's graphs hold, counted from its parse: each stage's named
// steps, decisions and terminals, and each named `to` in them, an edge when a
// node of its flow has the name and a stub when none does.
function graphOf(source) {
  const ast = parse(source);
  const counts = { boxes: 0, edges: 0, stubs: 0 };
  for (const flow of rootsOf(ast).filter((r) => r.type === "flow")) {
    const nodes = flow.children.filter((c) => c.type === "stage").flatMap((stage) => stage.children)
      .filter((n) => ["step", "decision", "terminal"].includes(n.type) && n.label !== null);
    const names = new Set(nodes.map((n) => n.label));
    counts.boxes += nodes.length;
    for (const to of nodes.flatMap((n) => n.children).filter((c) => c.type === "to" && c.label !== null))
      counts[names.has(to.label) ? "edges" : "stubs"]++;
  }
  return counts;
}

// A share link to `page` for `source` at `stop`: a #stop/ hash with the source
// deflated and base64url-encoded, the format playground/playground.js reads.
const linkTo = (page, source, stop) =>
  `${pathToFileURL(page).href}#${stop}/${deflateRawSync(source).toString("base64url")}`;

// A browser profile of the group's own, so groups do not wait on each other's
// browser. It is in the system's temp folder rather than under build/, since a
// browser is many times slower to start from a profile on a slow disk.
let profile;
function profileFolder() {
  if (!profile) {
    profile = mkdtempSync(join(tmpdir(), "cyanotype-smoke-"));
    process.on("exit", () => {
      try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
      catch (e) { console.error(`could not remove ${profile}: ${e.message}`); }
    });
  }
  return profile;
}

// Without the networking flag, Edge often takes 15 seconds more to exit after it
// has written the page.
function dumpDom(url, budget = 5000) {
  return spawnSync(findBrowser(),
    ["--headless=new", "--disable-gpu", "--no-sandbox", "--disable-background-networking", `--user-data-dir=${profileFolder()}`,
      `--virtual-time-budget=${budget}`, "--dump-dom", url],
    { encoding: "utf8", maxBuffer: 20 * 1024 * 1024 }).stdout
    .replace(/\r\n/g, "\n"); // a Windows browser writes its dump with CRLF line ends
}

// Undoes the escaping the DOM serializer applies to text and attribute values.
function unescapeHtml(text) {
  const named = { quot: '"', lt: "<", gt: ">", nbsp: " ", amp: "&" };
  return text.replace(/&(quot|lt|gt|nbsp|amp);/g, (_, name) => named[name]);
}

// A flow page at one stop: each screen's markup is the same as rendered alone,
// and the anchor table the page's script writes (src/flow/page.js) holds every
// addressed control at the box the browser gives it. The box is checked
// against one found another way, a probe that looks up the control (a button
// or a link) or the region by its markup rather than by the script's text search, after the
// script has run.
function checkFlowPage(ex, source, stop) {
  const html = readFileSync(outName(ex, stop, ".html"), "utf8");
  const ast = parse(source);
  for (const screen of rootsOf(ast).filter((r) => r.type === "screen"))
    if (!html.includes(body(render(screen, stop))))
      throw new Error(`${ex} at ${stop}: screen '${screen.label}' is drawn differently in the flow`);

  const probe = join(BUILD, `_probe_${basename(ex, ".ui")}.${stop}.html`);
  writeFileSync(probe, html.replace("</body>", `<script>${PROBE}</script></body>`));
  const dump = dumpDom(pathToFileURL(probe).href, 2000);
  const found = /PROBE(.*?)<\/title>/s.exec(dump);
  if (!found) throw new Error(`${ex} at ${stop}: no probe result in the DOM dump`);
  const rows = JSON.parse(found[1].replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">"));

  const controls = rows.filter((r) => r.wanted !== undefined);
  if (controls.length === 0) throw new Error(`${ex} at ${stop}: the anchor table has no control`);
  for (const r of controls) {
    if (r.error) throw new Error(`${ex} at ${stop}: '${r.node}' / "${r.wanted}": ${r.error}`);
    if (r.buttons.length !== 1) throw new Error(`${ex} at ${stop}: the probe found ${r.buttons.length} controls or regions "${r.wanted}"`);
    const b = r.buttons[0];
    if (["x", "y", "w", "h"].some((k) => Math.abs(r[k] - b[k]) > 0.5))
      throw new Error(`${ex} at ${stop}: anchor ${JSON.stringify(r)} is not the control's box ${JSON.stringify(b)}`);
    console.log(`  ok  ${ex} at ${stop}: anchor "${r.wanted}" matches its control or region (${b.x},${b.y} ${b.w}x${b.h})`);
  }
}

// Edges to an earlier column keep out of every node but the one they leave. The
// source has one to the next column back, one that skips a column, and one
// from a control hemmed in on its left, which leaves by its right.
function checkBackEdges(stop) {
  const { boxes: all, edges, paths } = drawnEdges("back edges", stop, `screen "A"\nscreen "B" {\n  image h:300\n}\nscreen "C" {\n  row {\n    button "One"\n    button "Two"\n  }\n}\n`
    + `flow {\n  stage {\n    step "A" {\n      to "B"\n    }\n  }\n  stage {\n    step "B" {\n      to "A"\n    }\n  }\n`
    + `  stage {\n    step "C" {\n      to "A" from:"One"\n      to "B" from:"Two"\n    }\n  }\n}\n`);
  const boxes = all.filter((a) => a.from === undefined);
  paths.forEach((path, i) => {
    for (const box of boxes.filter((b) => b.node !== edges[i].node))
      if (crosses(path, box))
        throw new Error(`back edges at ${stop}: the edge '${edges[i].node}' to '${edges[i].to}' crosses '${box.node}'`);
  });
  console.log(`  ok  edges to an earlier column at ${stop} cross no other node`);
}

// An edge to or from a region touches that region and stays out of the ones
// beside it. The source has a middle region with a neighbour on each side,
// left by a forward edge, entered from both directions and joined to a node
// below in its column, and an outer region on each side. The edges stay out of
// that node too, however many pass under the screen.
function checkRegionEdges(stop) {
  const region = (name) => `    column name:${name} span:1 {\n      image h:200\n    }\n`;
  const { boxes, edges, paths } = drawnEdges("region edges", stop, `screen "S"\nscreen "W" frame:tablet {\n  columns {\n`
    + region("left") + region("mid") + region("right") + `  }\n}\nscreen "P"\nscreen "Q"\nflow {\n`
    + `  stage {\n    step "S" {\n      to "W" into:mid\n      to "W" into:left\n    }\n  }\n`
    + `  stage {\n    step "W" {\n      to "P" from:mid\n      to "P" from:right\n      to "Q" from:mid\n    }\n    step "Q"\n  }\n`
    + `  stage {\n    step "P" {\n      to "W" into:left\n      to "W" into:mid\n      to "W" into:right\n    }\n  }\n}\n`);
  const regions = new Map(boxes.filter((b) => b.from ?? b.into).map((b) => [b.from ?? b.into, b]));
  if (regions.size !== 3) throw new Error(`region edges at ${stop}: ${regions.size} of 3 regions measured`);
  const below = boxes.find((b) => b.node === "Q");
  const tips = new Set();
  const touches = ([x, y], b) => x >= b.x - 0.5 && x <= b.x + b.w + 0.5 && y >= b.y - 0.5 && y <= b.y + b.h + 0.5;
  paths.forEach((path, i) => {
    const { node, to, from, into } = edges[i];
    const what = `region edges at ${stop}: '${node}' ${from ?? ""} to '${to}' ${into ?? ""}`;
    const tip = from ? path[0].slice(0, 2) : path[path.length - 1].slice(2);
    if (!touches(tip, regions.get(from ?? into))) throw new Error(`${what} does not touch its region`);
    for (const [name, box] of regions)
      if (name !== (from ?? into) && crosses(path, box)) throw new Error(`${what} crosses '${name}'`);
    if (crosses(path, below)) throw new Error(`${what} crosses 'Q'`);
    tips.add(tip.join(" "));
  });
  if (tips.size !== paths.length) throw new Error(`region edges at ${stop}: two edges touch a region at one point`);
  console.log(`  ok  ${paths.length} edges to and from regions at ${stop} touch their region and cross no other`);
}

// A control hemmed in on its right goes over its screen when that crosses less
// of it. Two in a sidebar's first row do, on levels of their own that do not
// cross, and one under a tall image with only a button beside it does not.
function checkTopEdges(stop) {
  const { boxes, edges, paths } = drawnEdges("top edges", stop, `screen "W" frame:tablet {\n  columns {\n`
    + `    column span:1 {\n      row {\n        button "One"\n        button "Two"\n      }\n      image h:300\n`
    + `      row {\n        button "Low"\n        button "Beside"\n      }\n    }\n    column span:1 {\n      image h:200\n    }\n  }\n}\nscreen "P"\n`
    + `flow {\n  stage {\n    step "W" {\n      to "P" from:"One"\n      to "P" from:"Two"\n      to "P" from:"Low"\n    }\n  }\n`
    + `  stage {\n    step "P"\n  }\n}\n`);
  const screen = boxes.find((b) => b.node === "W" && b.from === undefined);
  const what = (i) => `top edges at ${stop}: the edge from '${edges[i].from}'`;
  const over = (path) => path[0][0] === path[0][2] && path[0][3] < screen.y;
  paths.forEach((path, i) => {
    if (over(path) !== (edges[i].from !== "Low")) throw new Error(`${what(i)} leaves by the wrong side`);
    if (over(path) && crosses(path.slice(1), screen)) throw new Error(`${what(i)} comes back into its screen`);
  });
  const [one, two] = paths;
  if (one[0][3] >= two[0][3]) throw new Error(`${what(0)} crosses the climb of '${edges[1].from}'`);
  console.log(`  ok  controls hemmed in on the right at ${stop} go over the screen only when that crosses less`);
}

// An edge finds a tree item by its own label while the item is open and drawing
// others inside it, and where a closed item hides another of the same label.
function checkTreeEdges(stop) {
  const { edges } = drawnEdges("tree edges", stop, `screen "T" {\n  tree {\n    treeitem "Records" open {\n`
    + `      treeitem "Bag"\n      treeitem "Box" closed {\n        treeitem "Bag"\n      }\n    }\n  }\n}\nscreen "P"\n`
    + `flow {\n  stage {\n    step "T" {\n      to "P" from:"Records"\n      to "P" from:"Bag"\n    }\n  }\n  stage {\n    step "P"\n  }\n}\n`);
  console.log(`  ok  ${edges.length} edges from tree items at ${stop} are drawn`);
}

// A window whose search box and editor each open a part of it, and whose parts
// lead back: four labelled edges in one gap. Each part is as wide as the region
// it goes in, a framed one keeps its device's width, no label covers another, an
// edge of another or a screen, and no two edges share a vertical. The sidebar
// is inside a region the search edge enters, so two ends share a middle.
function checkParts(stop) {
  const { screens, regions, labels, paths, edges } = measured("parts", stop, `screen "W" frame:tablet {\n  columns {\n`
    + `    column name:side span:1 padded {\n      search name:find placeholder:"Find"\n      column name:files {\n        image h:300\n      }\n    }\n`
    + `    column name:editor span:2 {\n      image h:300\n    }\n    column name:preview span:1 {\n      image h:300\n    }\n  }\n}\n`
    + `screen "Results" {\n  search name:find value:"words"\n  image h:200\n}\nscreen "Panel" {\n  button "Close"\n  image h:100\n}\nscreen "Watch" frame:watch\n`
    + `flow {\n  stage {\n    step "W" {\n      to "Results" from:find label:"Type a search term"\n      to "Panel" from:editor label:"Press Ctrl+F"\n`
    + `      to "Watch" from:files\n    }\n  }\n  stage {\n    step "Results" part-of:"W" into:side {\n      to "W" from:find into:side label:"Delete the search term"\n    }\n`
    + `    step "Panel" part-of:"W" into:editor {\n      to "W" from:"Close" into:editor label:"Click Close"\n    }\n    step "Watch" part-of:"W" into:side\n  }\n}\n`,
  `(() => {
    const o = document.querySelector(".flow").getBoundingClientRect();
    const box = (el) => { const r = el.getBoundingClientRect(); return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height }; };
    const byName = (list, name) => Object.fromEntries([...list].map((el) => [name(el), box(el)]));
    return { screens: byName(document.querySelectorAll(".flow-node .screen"), (el) => el.closest(".flow-node").dataset.node),
      regions: byName(document.querySelectorAll('[data-node="W"] [data-name]'), (el) => el.dataset.name),
      labels: [...document.querySelectorAll(".flow-edge-label")].map((el) => ({ text: el.textContent, ...box(el) })),
      paths: [...document.querySelectorAll(".flow-edge")].map((el) => el.getAttribute("d")),
      edges: JSON.parse(document.querySelector(".flow-edge-list").textContent) };
  })()`);
  const same = (a, b) => Math.abs(a - b) <= 0.5;
  for (const [part, region] of [["Results", "side"], ["Panel", "editor"]])
    if (!same(screens[part].w, regions[region].w))
      throw new Error(`parts at ${stop}: '${part}' is ${screens[part].w}px wide, and '${region}' ${regions[region].w}px`);
  if (same(screens.Watch.w, regions.side.w)) throw new Error(`parts at ${stop}: a framed part lost its device's width`);

  if (labels.length !== 4) throw new Error(`parts at ${stop}: ${labels.length} of 4 labels drawn`);
  const drawn = paths.map(segments);
  const meets = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  labels.forEach((label, i) => {
    const what = `parts at ${stop}: the label "${label.text}"`;
    if (labels.some((other, j) => j !== i && meets(label, other))) throw new Error(`${what} covers another`);
    if (drawn.some((path, j) => edges[j].label !== label.text && crosses(path, label))) throw new Error(`${what} covers another's edge`);
    if (Object.values(screens).some((screen) => meets(label, screen))) throw new Error(`${what} covers a screen`);
  });

  const verticals = drawn.flatMap((path, i) => path.filter(([x1, , x2]) => x1 === x2)
    .map(([x, y1, , y2]) => ({ i, x, top: Math.min(y1, y2), foot: Math.max(y1, y2) })));
  for (const a of verticals) for (const b of verticals)
    if (a.i < b.i && Math.abs(a.x - b.x) < 1 && a.top < b.foot && b.top < a.foot)
      throw new Error(`parts at ${stop}: edges ${a.i} and ${b.i} share a vertical at ${a.x}`);

  // The search box's edge climbs out over the window, and an arrowhead at a
  // region's foot stops inside the screen, clear of the bezel.
  if (!(drawn[0][0][3] < screens.W.y)) throw new Error(`parts at ${stop}: the search box's edge does not leave by its top`);
  const foot = screens.W.y + screens.W.h;
  drawn.forEach((path, i) => {
    if (edges[i].to === "W" && path[path.length - 1][3] > foot - 10)
      throw new Error(`parts at ${stop}: the edge into '${edges[i].into}' ends under the bezel`);
  });
  console.log(`  ok  parts at ${stop} are as wide as their regions, and their ${labels.length} labels are clear`);
}

// A framed screen's only columns reach its foot, and children with a span: in a
// column or a sidebar divide its height. Two columns in one screen are bands of
// a page, and end with their content.
function checkPanes(stop) {
  const screen = (body) => `screen "S" frame:desktop {\n${body}\n}\n`;
  const heights = (source) => measured("panes", stop, source, `(() => {
    const foot = (el) => el.getBoundingClientRect().bottom;
    return { screen: foot(document.querySelector(".screen-body")),
      feet: Object.fromEntries([...document.querySelectorAll("[data-name]")].map((el) => [el.dataset.name, foot(el)])),
      tall: Object.fromEntries([...document.querySelectorAll("[data-name]")].map((el) => [el.dataset.name, el.getBoundingClientRect().height])) };
  })()`);
  const near = (a, b) => Math.abs(a - b) <= 1;

  const panes = heights(screen(`  columns {\n    column name:files span:1\n    column span:3 {\n      box name:top span:1\n      box name:bottom span:2\n    }\n`
    + `    sidebar span:1 {\n      column name:rail span:1\n    }\n  }`));
  for (const name of ["files", "bottom"])
    if (!near(panes.feet[name], panes.screen)) throw new Error(`panes at ${stop}: '${name}' ends at ${panes.feet[name]}, the screen at ${panes.screen}`);
  if (!near(panes.tall.bottom, 2 * panes.tall.top)) throw new Error(`panes at ${stop}: span:2 is ${panes.tall.bottom}px high beside span:1's ${panes.tall.top}px`);
  if (!near(panes.feet.rail, panes.screen - 16)) throw new Error(`panes at ${stop}: a column with a span: in a sidebar does not reach its foot`);

  const page = heights(screen(`  columns name:first {\n    text "One"\n  }\n  columns name:second {\n    text "Two"\n  }`));
  if (page.tall.first > 100 || page.tall.second > 100) throw new Error(`panes at ${stop}: two columns in one screen are stretched`);
  console.log(`  ok  panes at ${stop} reach the foot of the window and divide it by span:`);
}

// In a row, text fields share the width the other children leave, which keep
// their own. A `fill` row still divides evenly, and in a column with height to
// spare a field is no taller than its text.
function checkFields(stop) {
  const source = `screen "S" frame:tablet {\n  columns {\n    column name:tall {\n      input placeholder:"A" name:stacked\n    }\n    column {\n`
    + `      row {\n        button "Go"\n      }\n`
    + `      row name:one gap:8 {\n        input placeholder:"A" name:only\n        button "Go"\n      }\n`
    + `      row name:two gap:8 {\n        input placeholder:"A" name:left\n        search placeholder:"A" name:right\n        button "Go"\n      }\n`
    + `      row fill {\n        input placeholder:"A longer hint" name:even\n        input placeholder:"A" name:odd\n      }\n    }\n  }\n}\n`;
  const { named, buttons } = measured("fields", stop, source, `(() => {
    const box = (el) => { const r = el.getBoundingClientRect(); return { right: r.right, w: r.width, h: r.height }; };
    return { named: Object.fromEntries([...document.querySelectorAll("[data-name]")].map((el) => [el.dataset.name, box(el)])),
      buttons: [...document.querySelectorAll("button")].map(box) };
  })()`);
  const near = (a, b) => Math.abs(a - b) <= 1;
  const [alone, besideOne, besideTwo] = buttons;

  if (!near(besideOne.right, named.one.right) || !near(besideTwo.right, named.two.right))
    throw new Error(`fields at ${stop}: a row's fields leave width at its end`);
  if (!near(besideOne.w, alone.w) || !near(besideTwo.w, alone.w)) throw new Error(`fields at ${stop}: a field changes the width of the button beside it`);
  if (!near(named.left.w, named.right.w)) throw new Error(`fields at ${stop}: two fields are ${named.left.w}px and ${named.right.w}px wide`);
  if (!near(named.even.w, named.odd.w)) throw new Error(`fields at ${stop}: a fill row's fields are ${named.even.w}px and ${named.odd.w}px wide`);
  if (!near(named.stacked.h, named.only.h)) throw new Error(`fields at ${stop}: a field in a column is ${named.stacked.h}px high, in a row ${named.only.h}px`);
  console.log(`  ok  fields at ${stop} take the width their row's other children leave`);
}

// Compiles `source` at `stop`, opens it, and returns the value of `expression`,
// read in the page after its own script has run.
function measured(what, stop, source, expression) {
  const base = join(BUILD, `_${what}.${stop}`);
  writeFileSync(`${base}.ui`, source);
  const page = compile(`${base}.ui`, `${base}.html`, stop);
  writeFileSync(page, readFileSync(page, "utf8").replace("</body>",
    () => `<script>window.addEventListener("load", () => { document.title = "PROBE" + JSON.stringify(${expression}); });</script></body>`));
  const found = /PROBE(.*?)<\/title>/s.exec(dumpDom(pathToFileURL(page).href));
  if (!found) throw new Error(`${what} at ${stop}: no probe result in the DOM dump`);
  return JSON.parse(unescapeHtml(found[1]));
}

// Compiles `source` at `stop`, opens it, and returns what its script measured
// and drew: the anchor table, the edge list, and each edge's path.
function drawnEdges(what, stop, source) {
  const base = join(BUILD, `_${what.replace(" ", "_")}.${stop}`);
  writeFileSync(`${base}.ui`, source);
  const dump = dumpDom(pathToFileURL(compile(`${base}.ui`, `${base}.html`, stop)).href);
  const json = (cls) => JSON.parse(new RegExp(`class="${cls}">(.*?)</script>`, "s").exec(dump)[1]);
  const edges = json("flow-edge-list");
  const paths = [...dump.matchAll(/class="flow-edge" d="([^"]*)"/g)].map(([, d]) => segments(d));
  if (paths.length !== edges.length) throw new Error(`${what} at ${stop}: ${paths.length} of ${edges.length} edges drawn`);
  return { boxes: json("flow-anchors"), edges, paths };
}

const crosses = (path, box) => path.some(([x1, y1, x2, y2]) => Math.max(x1, x2) > box.x && Math.min(x1, x2) < box.x + box.w
  && Math.max(y1, y2) > box.y && Math.min(y1, y2) < box.y + box.h);

// The straight pieces of a path made of M, H and V, as [x1, y1, x2, y2].
function segments(d) {
  const [, x0, y0, rest] = /^M(\S+) ([\d.-]+)(.*)$/.exec(d);
  let [x, y] = [Number(x0), Number(y0)];
  return [...rest.matchAll(/([HV])([\d.-]+)/g)].map(([, axis, value]) => {
    const from = [x, y];
    if (axis === "H") x = Number(value); else y = Number(value);
    return [...from, x, y];
  });
}

// Runs after the page's own load handler, so the anchor table is filled.
const PROBE = `window.addEventListener("load", () => {
  const rows = [];
  for (const flow of document.querySelectorAll(".flow")) {
    const o = flow.getBoundingClientRect();
    const cells = new Map([...flow.querySelectorAll(".flow-node")].map((n) => [n.dataset.node, n]));
    for (const row of JSON.parse(flow.querySelector(".flow-anchors").textContent)) {
      row.wanted = row.from ?? row.into;
      if (row.wanted !== undefined)
        row.buttons = [...cells.get(row.node).querySelectorAll("button, .link, [data-name]")]
          .filter((b) => (b.dataset.name ?? b.textContent) === row.wanted)
          .map((b) => { const r = b.getBoundingClientRect();
            const q = (n) => Math.round(n * 100) / 100;
            return { x: q(r.left - o.left), y: q(r.top - o.top), w: q(r.width), h: q(r.height) }; });
      rows.push(row);
    }
  }
  document.title = "PROBE" + JSON.stringify(rows);
});`;

// The groups the command line asks for: every one, or each whose name is given,
// with or without its stop.
function groupsAsked(names) {
  const all = Object.keys(GROUPS);
  for (const name of names)
    if (!all.some((g) => g === name || g.split(":")[0] === name))
      throw new Error(`no group "${name}"; the groups are ${all.join(", ")}`);
  return all.filter((g) => names.length === 0 || names.includes(g) || names.includes(g.split(":")[0]));
}

// Runs one group in a process of its own, which finds its folder in
// CYANOTYPE_BUILD (scripts/driver.mjs). The folder is emptied first, so a check
// cannot pass on what an earlier run left. Output is held until the group ends,
// so groups do not interleave.
function runGroup(name) {
  const build = join(ROOT, "build", "smoke", name.replace(":", "-"));
  rmSync(build, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  mkdirSync(build, { recursive: true });
  const started = Date.now();
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url), IN_PROCESS, name], { env: { ...process.env, CYANOTYPE_BUILD: build } });
    let output = "";
    for (const stream of [child.stdout, child.stderr]) stream.setEncoding("utf8").on("data", (text) => { output += text; });
    child.on("close", (code) => {
      console.log(`${name} (${((Date.now() - started) / 1000).toFixed(1)}s)\n${output.trimEnd()}`);
      resolve({ name, passed: code === 0, checks: output.match(/^  ok  /gm)?.length ?? 0 });
    });
  });
}

// Runs the groups, half as many at once as there are cores, since a browser is
// several processes itself. A failing group does not stop the others.
async function runGroups(names) {
  const waiting = [...names];
  const results = [];
  const worker = async () => { while (waiting.length > 0) results.push(await runGroup(waiting.shift())); };
  await Promise.all(Array.from({ length: Math.max(2, Math.floor(availableParallelism() / 2)) }, worker));
  const failed = results.filter((r) => !r.passed).map((r) => r.name);
  if (failed.length > 0) throw new Error(`failed in ${failed.join(", ")}`);
  console.log(`smoke: PASS (${results.reduce((n, r) => n + r.checks, 0)} checks in ${results.length} groups)`);
}

const IN_PROCESS = "--in-process"; // how runGroup asks for a group itself
const args = process.argv.slice(2);
try {
  if (args[0] === IN_PROCESS) GROUPS[args[1]]();
  else await runGroups(groupsAsked(args));
} catch (e) {
  console.error("smoke error:", e.message);
  process.exit(1);
}
