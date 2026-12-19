#!/usr/bin/env node
// CLI: read a .ui file, parse + render, write the HTML (or print to stdout).
// A file holding a flow compiles to a flow page (flow/page.js), and any other
// file to its screens.
//
//   node src/cli.js [--fidelity wire|lofi|mid] <input.ui> [output.html]
//
// With no output path, the HTML goes to stdout so it can be piped; an output
// path's missing folders are created. The fidelity stop defaults to lofi.

const fs = require("fs");
const path = require("path");
const { compile, stopProblem, diagnosticText } = require("./compile");

const USAGE = "usage: node src/cli.js [--fidelity wire|lofi|mid] <input.ui> [output.html]";

// The flag may sit anywhere among the paths, as `--fidelity x` or `--fidelity=x`.
function parseArgs(argv) {
  const paths = [];
  let fidelity = "lofi";
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--fidelity") fidelity = argv[++i];
    else if (arg.startsWith("--fidelity=")) fidelity = arg.slice("--fidelity=".length);
    else paths.push(arg);
  }
  return { inPath: paths[0], outPath: paths[1], fidelity };
}

function main() {
  const { inPath, outPath, fidelity } = parseArgs(process.argv.slice(2));
  if (!inPath) {
    console.error(USAGE);
    process.exit(1);
  }
  const problem = stopProblem(fidelity);
  if (problem) {
    console.error(problem);
    process.exit(1);
  }

  const { html, diagnostics } = compile(fs.readFileSync(inPath, "utf8"), fidelity);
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
