#!/usr/bin/env node
// CLI: read a .ui file, parse + render, write the HTML (or print to stdout).
// A file holding a flow compiles to a flow page (flow/page.js), and any other
// file to its screens.
//
//   node src/cli.js [--fidelity wire|lofi|mid] [--flow <name> | --screen <name>] <input.ui> [output.html]
//
// With no output path, the HTML goes to stdout so it can be piped; an output
// path's missing folders are created. The fidelity stop defaults to lofi.
// --flow or --screen draws that one alone rather than the whole file (view.js).

const fs = require("fs");
const path = require("path");
const { compile, stopProblem, diagnosticText } = require("./compile");
const { VIEW_TYPES } = require("./view");

const USAGE = "usage: node src/cli.js [--fidelity wire|lofi|mid] [--flow <name> | --screen <name>] <input.ui> [output.html]";
const OPTIONS = ["fidelity", ...VIEW_TYPES];

// An option may sit anywhere among the paths, as `--fidelity x` or `--fidelity=x`.
function parseArgs(argv) {
  const paths = [];
  const options = { fidelity: "lofi" };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const name = OPTIONS.find((o) => arg === `--${o}` || arg.startsWith(`--${o}=`));
    if (!name) paths.push(arg);
    else options[name] = arg === `--${name}` ? argv[++i] : arg.slice(`--${name}=`.length);
  }
  const views = VIEW_TYPES.filter((type) => type in options).map((type) => ({ type, name: options[type] }));
  return { inPath: paths[0], outPath: paths[1], fidelity: options.fidelity, views };
}

function main() {
  const { inPath, outPath, fidelity, views } = parseArgs(process.argv.slice(2));
  if (!inPath || views.length > 1 || views.some((v) => v.name === undefined)) {
    console.error(USAGE);
    process.exit(1);
  }
  const problem = stopProblem(fidelity);
  if (problem) {
    console.error(problem);
    process.exit(1);
  }

  const { html, diagnostics } = compile(fs.readFileSync(inPath, "utf8"), fidelity, views[0]);
  for (const d of diagnostics) console.error(`${inPath}: ${diagnosticText(d)}`);
  if (html === null) process.exit(1);

  if (outPath) {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, html);
    console.error(`wrote ${outPath}`);
  } else {
    process.stdout.write(html);
  }
}

main();
