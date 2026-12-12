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
const { parse } = require("./parser");
const { validate } = require("./validate");
const { render } = require("./renderer");
const { STOPS } = require("./components/theme.css");
const { isFlowFile, validateFlowFile } = require("./flow/validate");
const { renderFlowPage } = require("./flow/page");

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
  if (!STOPS[fidelity]) {
    const built = Object.keys(STOPS).join(", ");
    console.error(`fidelity stop "${fidelity}" is not one of: ${built}`);
    process.exit(1);
  }

  const source = fs.readFileSync(inPath, "utf8");
  let ast;
  try {
    ast = parse(source);
  } catch (e) {
    console.error(`${inPath}: ${e.message}`);
    process.exit(1);
  }
  const flow = isFlowFile(ast);
  const diagnostics = flow ? validateFlowFile(ast) : validate(ast);
  for (const d of diagnostics)
    console.error(`${inPath}: Line ${d.line}: ${d.warning ? "warning: " : ""}${d.message}`);
  if (diagnostics.some((d) => !d.warning)) process.exit(1);
  const html = flow ? renderFlowPage(ast, fidelity) : render(ast, fidelity);

  if (outPath) {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, html);
    console.error(`wrote ${outPath}`);
  } else {
    process.stdout.write(html);
  }
}

main();
