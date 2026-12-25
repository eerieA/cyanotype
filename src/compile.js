// The pipeline, source text -> diagnostics and HTML, as every caller runs it:
// the CLI, the playground and docs-gen's check of the reference's examples. A
// file holding a flow is checked and drawn as a flow page (flow/), any other
// as its screens.

const { parse } = require("./parser");
const { validate } = require("./validate");
const { render } = require("./renderer");
const { STOPS } = require("./components/theme.css");
const { isFlowFile, validateFlowFile } = require("./flow/validate");
const { renderFlowPage } = require("./flow/page");
const { viewProblem, viewOf } = require("./view");

// Why a fidelity stop cannot be drawn, or null when it can.
function stopProblem(fidelity) {
  return STOPS[fidelity] ? null : `fidelity stop "${fidelity}" is not one of: ${Object.keys(STOPS).join(", ")}`;
}

// Returns { html, diagnostics, ast }, each diagnostic { line, message, warning }
// as the validator gives them. A syntax error becomes the one diagnostic, its
// message without the "Line N: " the parser puts in front, since the
// validator's messages carry no line either; an empty document has no line.
// html is null when any diagnostic is an error, as the CLI then writes nothing.
// ast is the parse, returned even when the validator finds errors, and null
// only when the source does not parse.
//
// `view` picks one screen or flow to draw (view.js). The whole file is checked
// whichever is drawn, and a view the file does not have is an error with no line.
function compile(source, fidelity = "lofi", view = null) {
  const problem = stopProblem(fidelity);
  if (problem) throw new Error(problem);

  let ast;
  try {
    ast = parse(source);
  } catch (e) {
    const message = e.line === undefined ? e.message : e.message.slice(`Line ${e.line}: `.length);
    return { html: null, diagnostics: [{ line: e.line, message, warning: false }], ast: null };
  }
  const flow = isFlowFile(ast);
  const diagnostics = flow ? validateFlowFile(ast) : validate(ast);
  if (diagnostics.some((d) => !d.warning)) return { html: null, diagnostics, ast };
  if (view) {
    const missing = viewProblem(ast, view);
    if (missing) return { html: null, diagnostics: [...diagnostics, { message: missing, warning: false }], ast };
  }
  const drawn = view ? viewOf(ast, view) : ast;
  const html = isFlowFile(drawn) ? renderFlowPage(drawn, fidelity) : render(drawn, fidelity);
  return { html, diagnostics, ast };
}

// A diagnostic as the CLI prints it: "Line N: " when it has a line, and
// "warning: " when it is one.
const diagnosticText = (d) => `${d.line === undefined ? "" : `Line ${d.line}: `}${d.warning ? "warning: " : ""}${d.message}`;

module.exports = { compile, stopProblem, diagnosticText };
