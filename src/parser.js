// Parser: DSL source text -> AST.
//
// The DSL is brace-delimited (CSS-like). Each node is a header line followed by
// an optional `{ ... }` block of child nodes:
//
//   <type> ["label"] [prop ...] [{ <children> }]
//
// A prop is either a bare flag (`padded`) or a `key:value` pair (`gap:16`,
// `size:xl`, `placeholder:"Email"`). Props live ONLY on the header line; braces
// hold ONLY children - so `{}` always means "contains", never "is configured
// by", and leaf elements (text/input/button) need no braces. Whitespace and
// indentation are insignificant.

// --- Errors ------------------------------------------------------------------
// A syntax error carries its source line as `line` as well as in its message, so
// a caller can point at the line without reading the number back out of the text.

function syntaxError(line, message) {
  const error = new Error(`Line ${line}: ${message}`);
  error.line = line;
  return error;
}

// --- Tokenizer ---------------------------------------------------------------
// A flat token stream. Structural chars `{` `}` are their own tokens; quoted
// strings are one token (quotes kept, stripped later by parseValue); everything
// else is a whitespace-delimited "word" (a type, flag, or key:value pair).

function tokenize(source) {
  const tokens = [];
  let i = 0;
  let line = 1;

  const isWordChar = (ch) => ch && !/\s/.test(ch) && ch !== "{" && ch !== "}";

  while (i < source.length) {
    const ch = source[i];

    if (ch === "\n") { line++; i++; continue; }
    if (/\s/.test(ch)) { i++; continue; }

    if (ch === "#") { // comment to end of line
      while (i < source.length && source[i] !== "\n") i++;
      continue;
    }

    if (ch === "{" || ch === "}") {
      tokens.push({ kind: ch, line });
      i++;
      continue;
    }

    // A "word": read until whitespace/brace, but keep quoted spans intact so a
    // value like placeholder:"Your email" stays a single token.
    let word = "";
    let inQuote = false;
    while (i < source.length) {
      const c = source[i];
      if (c === '"') { inQuote = !inQuote; word += c; i++; continue; }
      if (!inQuote && !isWordChar(c)) break;
      if (c === "\n") line++; // only reachable inside a quote
      word += c;
      i++;
    }
    if (inQuote) throw syntaxError(line, "unterminated string");
    tokens.push({ kind: "word", value: word, line });
  }

  tokens.push({ kind: "eof", line });
  return tokens;
}

// --- Value / prop parsing (shared with the old grammar) ----------------------

function parseValue(raw) {
  if (raw.startsWith('"') && raw.endsWith('"')) return raw.slice(1, -1);
  if (/^-?\d+(\.\d+)?$/.test(raw)) return Number(raw);
  return raw;
}

// Apply one header word to a node: a quoted string is the label, `x:N` is the
// repeat count, any other `k:v` is a prop, a bare identifier is a flag.
//
// `x:` is read here rather than left to the props because it is grammar: it
// applies to any node and names no component, so the vocabulary never sees it.
function applyWord(node, word, line) {
  if (word.startsWith("x:")) {
    const count = word.slice(2);
    if (!/^[1-9]\d*$/.test(count))
      throw syntaxError(line, `x: takes a whole number of copies, got '${count}'`);
    node.repeat = Number(count);
  } else if (word.startsWith('"')) {
    if (node.label !== null)
      throw syntaxError(line, "multiple labels on one node");
    node.label = parseValue(word);
  } else if (word.includes(":")) {
    const idx = word.indexOf(":");
    node.props[word.slice(0, idx)] = parseValue(word.slice(idx + 1));
  } else {
    node.props[word] = true;
  }
}

// --- Recursive-descent parser ------------------------------------------------

function parse(source) {
  const tokens = tokenize(source);
  let pos = 0;

  const peek = () => tokens[pos];
  const next = () => tokens[pos++];

  // Parse one node: a header word (the type) + following header words, then an
  // optional { children } block. Assumes the current token starts a node.
  function parseNode() {
    const head = next();
    if (head.kind !== "word")
      throw syntaxError(head.line, `expected a node type, got '${head.kind}'`);

    // `end` is the line of the block's closing `}`, or the header's line for a
    // node without a block, so a caller can tell which node a line falls in.
    const node = { type: head.value, label: null, props: {}, children: [], line: head.line, end: head.line, repeat: 1 };

    // Header words up to a `{`, `}`, or the next node - but header words and
    // sibling nodes both look like bare words, so we stop the header at the
    // first token that begins a new line's node. We approximate that with:
    // header words continue while they are props/labels/flags on the SAME line.
    while (peek().kind === "word" && peek().line === head.line) {
      applyWord(node, next().value, head.line);
    }

    if (peek().kind === "{") {
      next(); // consume {
      while (peek().kind !== "}") {
        if (peek().kind === "eof")
          throw syntaxError(peek().line, "missing '}'");
        node.children.push(parseNode());
      }
      node.end = next().line; // consume }
    }

    return node;
  }

  const roots = [];
  while (peek().kind !== "eof") {
    if (peek().kind === "}")
      throw syntaxError(peek().line, "unexpected '}'");
    roots.push(parseNode());
  }

  if (roots.length === 0) throw new Error("Empty document");
  return roots.length === 1
    ? roots[0]
    : { type: "__root__", label: null, props: {}, children: roots, repeat: 1 };
}

// A document's top-level nodes: parse() returns the one node itself, or
// several under a "__root__" node.
const rootsOf = (ast) => (ast.type === "__root__" ? ast.children : [ast]);

module.exports = { parse, rootsOf };
