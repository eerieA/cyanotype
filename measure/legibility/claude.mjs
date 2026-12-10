// One call to Claude about one version of an item: the version, as text or as an
// image, then a prompt. The call runs in an empty directory with no tools, so the
// version is all the agent can read.

import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';

const cwd = mkdtempSync(join(tmpdir(), 'legibility-'));

// A .ui file is sent with its comment lines removed, as component-scope.md §8
// measures a source. A .png is sent as an image.
export function readVersion(path) {
  if (extname(path) === '.png') {
    return { type: 'image', source: { type: 'base64', media_type: 'image/png', data: readFileSync(path).toString('base64') } };
  }
  let text = readFileSync(path, 'utf8');
  if (path.endsWith('.ui')) text = text.split(/\r?\n/).filter((line) => !line.trimStart().startsWith('#')).join('\n');
  return { type: 'text', text };
}

// Resolves to the reply and the input tokens the call was billed for, cached or not.
export function call({ version, prompt, system, model }) {
  const content = [...(version ? [version] : []), { type: 'text', text: prompt }];
  const message = JSON.stringify({ type: 'user', message: { role: 'user', content } });
  const args = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose',
    '--model', model, '--tools', '', '--strict-mcp-config', '--system-prompt', system, '--no-session-persistence'];
  return new Promise((resolve, reject) => {
    const child = spawn('claude', args, { cwd });
    let out = '';
    child.stdout.on('data', (chunk) => { out += chunk; });
    child.on('error', reject);
    child.on('close', (code) => {
      const last = out.trim().split('\n').at(-1);
      if (code !== 0) return reject(new Error(`claude exited ${code}: ${last}`));
      const { result, usage } = JSON.parse(last);
      const tokens = usage.input_tokens + usage.cache_creation_input_tokens + usage.cache_read_input_tokens;
      resolve({ reply: result.trim(), tokens });
    });
    child.stdin.end(message + '\n');
  });
}
