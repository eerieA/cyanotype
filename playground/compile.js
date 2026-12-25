// What the playground page uses of src/: the pipeline the CLI runs
// (src/compile.js), returning what the CLI would print and write rather than
// printing it, and the two vocabularies with the wording the reference gives
// them, for the Structure panel to describe the types a source uses. Also a
// flow's graph and its grid, read as the validator and the flow page read
// them, for the Graph panel to draw, and the names the Show menu lists. scripts/build-playground.mjs bundles it
// with src/ for the browser.

const { compile } = require("../src/compile");
const { rootsOf } = require("../src/parser");
const { registry, STATE_FLAGS } = require("../src/components/registry");
const { vocabulary } = require("../src/flow/vocabulary");
const { synopsis, propName, valueText, unwrittenText } = require("../src/schema-text");
const { flowGraph } = require("../src/flow/validate");
const { placeNodes } = require("../src/flow/page");
const { viewNames } = require("../src/view");

module.exports = {
  compile, rootsOf, registry, STATE_FLAGS, vocabulary, synopsis, propName, valueText, unwrittenText, flowGraph, placeNodes,
  viewNames,
};
