#!/usr/bin/env node
// Driver for the cyanotype toolchain: compile a .ui file to HTML, then (optionally)
// render that HTML to a PNG with headless Edge/Chrome, so a change can be checked
// by looking at the wireframe and not only at its markup. No npm dependencies,
// like the project.
//
// Usage:
//   node scripts/driver.mjs compile [--fidelity <stop>] <input.ui> [out.html]
//   node scripts/driver.mjs shot    [--fidelity <stop>] [--size WxH] <input.ui> [out.png]
//
// test/smoke.mjs imports the helpers below, so the smoke test compiles and finds
// a browser exactly as these commands do.

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, statSync } from "node:fs";
import { pathToFileURL, fileURLToPath } from "node:url";
import { dirname, join, resolve, basename } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(HERE, "..");
export const CLI = join(ROOT, "src", "cli.js");
// The smoke test's groups run at once, each with a build folder of its own.
export const BUILD = process.env.CYANOTYPE_BUILD ?? join(ROOT, "build");

// --- Browser discovery -------------------------------------------------------
// Prefer an already-installed system browser (no download needed). Order:
// Chrome, then Edge (Windows always has Edge). Extend this list as needed.
export function findBrowser() {
  const candidates = [
    process.env.CYANOTYPE_BROWSER,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);
  for (const c of candidates) if (existsSync(c)) return c;
  throw new Error(
    "No Chrome/Edge found. Set CYANOTYPE_BROWSER to a chromium-family binary."
  );
}

// --- Commands ----------------------------------------------------------------

// Output is named after the source, suffixed with the stop unless it is lofi,
// so the default stop keeps the names it always had.
export const outName = (input, fidelity, ext) =>
  join(BUILD, basename(input).replace(/\.ui$/, fidelity === "lofi" ? ext : `.${fidelity}${ext}`));

export function compile(input, out, fidelity = "lofi") {
  mkdirSync(BUILD, { recursive: true });
  const outPath = out || outName(input, fidelity, ".html");
  execFileSync("node", [CLI, "--fidelity", fidelity, input, outPath], { stdio: "inherit" });
  return outPath;
}

// The window is 440x600 unless `size` ("WxH") says otherwise: a flow's screens
// sit side by side, so a flow page needs a wider one.
function shot(input, out, fidelity = "lofi", size = "440,600") {
  const html = compile(input, undefined, fidelity);
  mkdirSync(BUILD, { recursive: true });
  const png = out || outName(input, fidelity, ".png");
  const browser = findBrowser();
  const url = pathToFileURL(html).href; // correct file:// URL on any OS

  const args = [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--hide-scrollbars",
    "--force-device-scale-factor=2", // crisper text in the PNG
    `--window-size=${size.replace("x", ",")}`,
    `--screenshot=${png}`,
    url,
  ];
  const r = spawnSync(browser, args, { encoding: "utf8" });
  // Edge prints a benign vbs_encoder error to stderr; only fail if no PNG.
  if (!existsSync(png) || statSync(png).size < 1000)
    throw new Error(`Screenshot failed (${browser}):\n${r.stderr || r.stdout}`);
  return png;
}

export const body = (html) => html.slice(html.indexOf("<body>") + 6, html.lastIndexOf("</body>"));

// --- Dispatch ----------------------------------------------------------------

function main() {
  const [cmd, ...args] = process.argv.slice(2);
  const option = (name, fallback) => {
    const at = args.indexOf(name);
    return at === -1 ? fallback : args.splice(at, 2)[1];
  };
  const fidelity = option("--fidelity", "lofi");
  const size = option("--size", undefined);
  const rest = args;
  try {
    if (cmd === "compile") console.log(compile(rest[0], rest[1], fidelity));
    else if (cmd === "shot") console.log(shot(rest[0], rest[1], fidelity, size));
    else {
      console.error("usage: driver.mjs <compile|shot> [args]");
      process.exit(1);
    }
  } catch (e) {
    console.error("driver error:", e.message);
    process.exit(1);
  }
}

// Run as a command, not when test/smoke.mjs imports the helpers.
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) main();
