#!/usr/bin/env node
// CLI: read a .ui file, parse + render, write the HTML (or print to stdout).
//
//   node src/cli.js <input.ui> [output.html]
//
// With no output path, the HTML goes to stdout so it can be piped.

const fs = require("fs");
const { parse } = require("./parser");
const { validate } = require("./validate");
const { render } = require("./renderer");

function main() {
  const [inPath, outPath] = process.argv.slice(2);
  if (!inPath) {
    console.error("usage: node src/cli.js <input.ui> [output.html]");
    process.exit(1);
  }

  const source = fs.readFileSync(inPath, "utf8");
  const ast = parse(source);
  const diagnostics = validate(ast);
  if (diagnostics.length > 0) {
    for (const d of diagnostics) console.error(`${inPath}: Line ${d.line}: ${d.message}`);
    process.exit(1);
  }
  const html = render(ast);

  if (outPath) {
    fs.writeFileSync(outPath, html);
    console.error(`wrote ${outPath}`);
  } else {
    process.stdout.write(html);
  }
}

main();
