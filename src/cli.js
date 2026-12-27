#!/usr/bin/env node
// CLI: read a .ui file, parse + render, write the HTML (or print to stdout).
// A file holding a flow compiles to a flow page (flow/page.js), and any other
// file to its screens.
//
//   node src/cli.js [--fidelity wire|lofi|mid] [--flow <name> | --screen <name>] <input.ui> [output.html]
//   node src/cli.js --format | --minify <input.ui> [output.ui]
//
// With no output path, the result goes to stdout so it can be piped; an output
// path's missing folders are created. The fidelity stop defaults to lofi.
// --flow or --screen draws that one alone rather than the whole file (view.js).
// --format and --minify write the source laid out again, not HTML (format.js).

const fs = require("fs");
const path = require("path");
const { compile, stopProblem, diagnosticText } = require("./compile");
const { VIEW_TYPES } = require("./view");
const rewrites = require("./format");

const USAGE = "usage: node src/cli.js [--fidelity wire|lofi|mid] [--flow <name> | --screen <name>] <input.ui> [output.html]\n"
  + "       node src/cli.js --format | --minify <input.ui> [output.ui]";
const OPTIONS = ["fidelity", ...VIEW_TYPES];
const REWRITES = Object.keys(rewrites); // options that take no value

// An option may sit anywhere among the paths, as `--fidelity x` or `--fidelity=x`.
// A rewrite draws nothing, so `valid` is false when it comes with another option.
function parseArgs(argv) {
  const paths = [];
  const options = {};
  const asked = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const rewrite = REWRITES.find((r) => arg === `--${r}`);
    if (rewrite) { asked.push(rewrite); continue; }
    const name = OPTIONS.find((o) => arg === `--${o}` || arg.startsWith(`--${o}=`));
    if (!name) paths.push(arg);
    else options[name] = arg === `--${name}` ? argv[++i] : arg.slice(`--${name}=`.length);
  }
  const views = VIEW_TYPES.filter((type) => type in options).map((type) => ({ type, name: options[type] }));
  const valid = paths.length > 0 && views.length <= 1 && views.every((v) => v.name !== undefined)
    && (asked.length === 0 || asked.length + Object.keys(options).length === 1);
  return { inPath: paths[0], outPath: paths[1], fidelity: "fidelity" in options ? options.fidelity : "lofi", views, rewrite: asked[0], valid };
}

function writeOut(outPath, text) {
  if (outPath) {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, text);
    console.error(`wrote ${outPath}`);
  } else {
    process.stdout.write(text);
  }
}

function rewriteSource(rewrite, inPath, outPath) {
  const source = fs.readFileSync(inPath, "utf8");
  let text;
  try {
    text = rewrites[rewrite](source);
  } catch (e) {
    console.error(`${inPath}: ${e.message}`);
    process.exit(1);
  }
  writeOut(outPath, text);
}

function main() {
  const { inPath, outPath, fidelity, views, rewrite, valid } = parseArgs(process.argv.slice(2));
  if (!valid) {
    console.error(USAGE);
    process.exit(1);
  }
  if (rewrite) return rewriteSource(rewrite, inPath, outPath);

  const problem = stopProblem(fidelity);
  if (problem) {
    console.error(problem);
    process.exit(1);
  }

  const { html, diagnostics } = compile(fs.readFileSync(inPath, "utf8"), fidelity, views[0]);
  for (const d of diagnostics) console.error(`${inPath}: ${diagnosticText(d)}`);
  if (html === null) process.exit(1);
  writeOut(outPath, html);
}

main();
