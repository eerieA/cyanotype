// Source text -> the same source laid out for reading (format) or with its
// layout taken out (minify). Both keep every comment and line of code. They
// work on the text, since the AST holds no comments, and split it into the
// parser's own tokens, so a brace in a string or a comment is not counted.
//
// Neither joins lines: a line break is what ends a node that has no block.

const { parse } = require("./parser");

const INDENT = "    ";

// A line break, the space between tokens, a comment, a brace, or a word with
// its quoted spans whole. A string may run over lines, which belong to it.
const TOKEN = /\n|[^\S\n]+|#[^\n]*|[{}]|(?:"[^"]*"|[^\s{}"])+/g;

// The source's lines without the space around them, each with the depth of the
// block it sits in. A line that opens with `}` sits with the block it closes.
function linesOf(source) {
  const lines = [];
  let text = "";
  let depth = 0;
  let closing = 0; // the `}` that open the line
  let start = 0; // the depth the line starts at
  const endLine = () => {
    lines.push({ text: text.trim(), depth: start - closing });
    text = "";
    closing = 0;
    start = depth;
  };
  for (const [token] of source.matchAll(TOKEN)) {
    if (token === "\n") { endLine(); continue; }
    if (token === "}" && /^[\s}]*$/.test(text)) closing++;
    if (token === "{") depth++;
    if (token === "}") depth--;
    text += token;
  }
  endLine();
  return lines;
}

// Throws the parser's error for a source that does not parse, whose depths
// would mean nothing. Lines end as the source's do.
function layOut(source, layLines) {
  parse(source);
  const eol = source.includes("\r\n") ? "\r\n" : "\n";
  return layLines(linesOf(source)).join(eol).trim() + eol;
}

// Blank lines are kept, since they group what the author wrote.
const format = (source) =>
  layOut(source, (lines) => lines.map(({ text, depth }) => (text ? INDENT.repeat(depth) + text : "")));

const minify = (source) =>
  layOut(source, (lines) => lines.map(({ text }) => text).filter(Boolean));

module.exports = { format, minify };
