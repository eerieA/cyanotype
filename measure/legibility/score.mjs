// Scores the answers ask.mjs wrote, against the item's hand-written grades.
//
//   node measure/legibility/score.mjs <item> <version file name>
//
// grades.json maps each question id to the distinct answers seen so far, each
// graded true or false by a person (README.md says how). An answer with no grade is
// listed and the score is not printed, so every answer is judged once.

import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const [item, version] = process.argv.slice(2);
if (!item || !version) {
  console.error('usage: score.mjs <item> <version file name>');
  process.exit(2);
}

const gradesPath = join('measure', 'legibility', item, 'grades.json');
const grades = existsSync(gradesPath) ? JSON.parse(readFileSync(gradesPath, 'utf8')) : {};
const { record } = JSON.parse(readFileSync(join('build', 'legibility', item, `${version}.json`), 'utf8'));

const ungraded = [];
let right = 0;
let notShown = 0;
let total = 0;
// A question dropped from questions.json after it was asked is not scored.
const asked = new Set(JSON.parse(readFileSync(join('measure', 'legibility', item, 'questions.json'), 'utf8')).map((q) => q.id));
for (const { id, answers } of record.filter((r) => asked.has(r.id))) {
  for (const answer of answers) {
    total++;
    const grade = grades[id]?.[answer];
    if (grade === undefined) ungraded.push({ id, answer });
    else if (grade) right++;
    else if (/^not shown\.?$/i.test(answer)) notShown++;
  }
}

if (ungraded.length) {
  const distinct = [...new Map(ungraded.map((u) => [u.id + '\0' + u.answer, u])).values()];
  console.log(`${distinct.length} distinct answers need a grade in ${gradesPath}:`);
  for (const { id, answer } of distinct) console.log(`  ${id}: ${JSON.stringify(answer)}`);
  process.exit(1);
}
console.log(`${version}: ${right}/${total} right, ${notShown} of the wrong answered "not shown"`);
