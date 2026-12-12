#!/usr/bin/env node
// floor-guard.mjs — diff-scoped enforcement of the CONSTRAINTS.md floor.
//
//   node scripts/floor-guard.mjs [--base <ref>]   working tree vs the merge base (default: origin/main)
//   node scripts/floor-guard.mjs --staged         the index only, for the pre-commit hook
//
// Exit codes: 0 clean, 1 at least one floor violation, 2 the guard could not run.
// A 2 never reads as a 0: an unrunnable guard must fail loudly.
//
// It reports the rule and the location, never the matched text: a suppressed line is often the
// one holding a secret-like value, and the report ends up in terminals and agent logs.
//
// The patterns below are written with a one-character class (`[-]`, `[W]`, `[N]`) so this file
// never trips its own scan: the regex matches the real token, the source text does not.
//
// Exceptions do not go in a separate ignore file. They go in the Exceptions table of
// CONSTRAINTS.md, and this guard flags a new row there on purpose: loosening the bar is supposed
// to be visible in review, never silent.

import { execFileSync } from 'node:child_process';

const argv = process.argv.slice(2);
const staged = argv.includes('--staged');
const baseIndex = argv.indexOf('--base');
const base = baseIndex > -1 ? argv[baseIndex + 1] : 'origin/main';

// `git diff --no-index` exits 1 whenever the two sides differ, which is the normal case for a
// new file, so that output is kept. Any other failure is null, and null never reads as clean.
const git = (args, { diffExit = false } = {}) => {
  try {
    return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    return diffExit && e.status === 1 && typeof e.stdout === 'string' ? e.stdout : null;
  }
};
const bail = (msg) => {
  console.error(`floor-guard: ${msg}`);
  process.exit(2);
};

// Run from the top of the work tree. `git ls-files` lists only the current directory's subtree,
// relative to it, so a guard started in a subfolder would miss untracked files elsewhere and name
// the rest differently from `git diff`, which always covers the whole tree.
const top = git(['rev-parse', '--show-toplevel'])?.trim();
if (!top) bail('not inside a git work tree');
process.chdir(top);

let diff;
if (staged) {
  // The index against HEAD. This is exactly what the next commit will contain, so it sees new
  // files that are staged and nothing that is not being committed.
  diff = git(['diff', '--cached', '--unified=0', '--']);
  if (diff === null) bail('could not diff the index');
} else {
  // Merge base; bail to exit 2 rather than pretending a shallow or rootless clone is clean.
  const mergeBase = git(['merge-base', base, 'HEAD'])?.trim();
  if (!mergeBase) bail(`no merge base against ${base}`);
  const tracked = git(['diff', '--unified=0', mergeBase, '--']);
  if (tracked === null) bail(`could not diff against ${mergeBase}`);
  // `git diff` alone cannot see new files.
  const untrackedFiles = git(['ls-files', '--others', '--exclude-standard']);
  if (untrackedFiles === null) bail('could not list untracked files');
  const untracked = untrackedFiles
    .split('\n')
    .filter(Boolean)
    .map((f) => {
      const d = git(['diff', '--no-index', '--unified=0', '/dev/null', f], { diffExit: true });
      if (d === null) bail(`could not diff untracked file ${f}`);
      return d;
    })
    .join('\n');
  diff = `${tracked}\n${untracked}`;
}

// Walk the diff. `---` and `+++` are file headers only between a file's `diff` line and its first
// `@@` hunk; inside a hunk every line is content, so an added `++i` (shown as `+++i`) or a removed
// `-- comment` is a change, not a header. Both headers name the file, so a deletion
// (`+++ /dev/null`) keeps its name.
const added = [];
const removed = [];
const deleted = [];
const pathOf = (s) => s.replace(/^[ab]\//, '').replace(/\t$/, '');
let file = '';
let oldFile = '';
let inHeader = false;
let oldLine = 0;
let newLine = 0;
for (const line of diff.split('\n')) {
  if (line.startsWith('diff ')) inHeader = true;
  else if (line.startsWith('@@')) {
    inHeader = false;
    const m = /^@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(line);
    if (m) {
      oldLine = Number(m[1]);
      newLine = Number(m[2]);
    }
  } else if (inHeader) {
    if (line.startsWith('--- ')) oldFile = pathOf(line.slice(4));
    else if (line.startsWith('+++ ')) {
      const newFile = pathOf(line.slice(4));
      file = newFile === '/dev/null' ? oldFile : newFile;
      if (newFile === '/dev/null') deleted.push(file);
    }
  } else if (line.startsWith('+')) added.push({ file, line: newLine++, text: line.slice(1) });
  else if (line.startsWith('-')) removed.push({ file, oldPath: oldFile, line: oldLine++, text: line.slice(1) });
  else if (line.startsWith(' ')) {
    oldLine++;
    newLine++;
  }
}

const findings = [];
const flag = (rule, where) => findings.push({ rule, where });
const at = (l) => `${l.file}:${l.line}`;
const atBase = (l) => `${l.oldPath}:${l.line} (removed)`;
const isTest = (f) => /\.(test|spec)\.|_test\.|(Test|Tests|IT)\.java$|src\/test\//.test(f);
const isDoc = (f) => /\.md$/.test(f);
const isConstraints = (f) => /CONSTRAINTS\.md$/.test(f);
const isJacocoPom = (f) => f === 'backend/pom.xml';
const isVitestConfig = (f) => /^(frontend\/)?(vite|vitest)\.config\.ts$/.test(f);
const isScriptOrWorkflow = (f) => /^(scripts\/|\.github\/workflows\/)/.test(f);

// 1. A silenced checker.
const SUPPRESSIONS =
  /@ts[-]ignore|@ts[-]nocheck|@ts[-]expect-error|eslint[-]disable|biome[-]ignore|# *noqa|# *type: *ignore|istanbul[ ]ignore|nosem[g]rep|gitleaks[:]allow|Stryker[ ]disable|@Suppress[W]arnings|@SuppressFB[W]arnings|NOSO[N]AR/;
// 2. A test made easier.
const SKIPS = /\.(?:skip|todo)\s*\(|\bxit\s*\(|\bxdescribe\s*\(|@Disabl[e]d\b|@pytest\.mark\.skip|t\.Skip\(/;
// 3. Unfinished work.
const STUBS = /throw new (?:Error|UnsupportedOperation[E]xception)\(\s*["'`]?[Nn]ot implemented|UnsupportedOperation[E]xception/;
const TODOS = /\bTO[D]O\b|\bFIX[M]E\b/;
const EMPTY_CATCH = /catch\s*(?:\([^)]*\))?\s*\{\s*\}/;
// 4. A frozen or ignored architecture violation, and a coverage exclusion.
const FROZEN = /FreezingArch[R]ule|violation[S]tore|Violation[S]tore/;
const COVERAGE_EXCLUSION = /<exclud[e]>|exclud[e]\s*:/;
const GENERATED = /@Generate[d]\b/;
const EXCEPTION_ROW = /^\| *(W|E)\d+ *\|/;

for (const l of added) {
  const { file, text } = l;
  if (SUPPRESSIONS.test(text)) flag('silenced-checker', at(l));
  if (SKIPS.test(text)) flag('test-made-easier', at(l));
  if (STUBS.test(text)) flag('unfinished-work', at(l));
  if (!isDoc(file) && TODOS.test(text)) flag('unfinished-work', at(l));
  if (FROZEN.test(text)) flag('frozen-architecture-rule', at(l));
  if (GENERATED.test(text) && file.endsWith('.java')) flag('coverage-exclusion', at(l));
  if (COVERAGE_EXCLUSION.test(text) && (isJacocoPom(file) || isVitestConfig(file))) {
    flag('coverage-exclusion', at(l));
  }
  if (isConstraints(file) && EXCEPTION_ROW.test(text)) flag('new-exception', at(l));
}

// An empty catch spans lines in Java, so look at each added line with the two that follow it in
// the same file rather than testing one line at a time.
const byFile = new Map();
for (const l of added) {
  if (!byFile.has(l.file)) byFile.set(l.file, []);
  byFile.get(l.file).push(l);
}
for (const lines of byFile.values()) {
  for (let i = 0; i < lines.length; i++) {
    // Start the window at the `catch` itself, so one empty catch is one finding.
    if (!/catch\s*(?:\(|{)/.test(lines[i].text)) continue;
    const window = lines.slice(i, i + 3).map((x) => x.text).join('\n');
    if (EMPTY_CATCH.test(window)) flag('unfinished-work', at(lines[i]));
  }
}

// A test file deleted, or an assertion removed from a test file that still exists.
for (const f of deleted) if (isTest(f)) flag('test-deleted', `${f} (file deleted)`);
const ASSERTION = /\b(expect|assert[A-Za-z]*|should[A-Za-z]*|verify)\s*\(/;
for (const l of removed) {
  if (isTest(l.file) && !deleted.includes(l.file) && ASSERTION.test(l.text)) {
    flag('assertion-removed', atBase(l));
  }
}

// A diff-cover threshold lowered or dropped in the scripts that run it.
const FAIL_UNDER = /fail-under[= ](\d+)/;
for (const l of added) {
  if (!isScriptOrWorkflow(l.file)) continue;
  const m = FAIL_UNDER.exec(l.text);
  if (m && Number(m[1]) < 80) flag('threshold-loosened', at(l));
}
const removedFailUnder = removed.filter((l) => isScriptOrWorkflow(l.file) && FAIL_UNDER.test(l.text));
const addedFailUnderFiles = new Set(
  added.filter((l) => isScriptOrWorkflow(l.file) && FAIL_UNDER.test(l.text)).map((l) => l.file),
);
for (const l of removedFailUnder) {
  if (!addedFailUnderFiles.has(l.file)) flag('threshold-removed', atBase(l));
}

// A rule in CONSTRAINTS.md weakened or removed. A rule is a floor bullet or a table row,
// identified by the bullet's text before its first colon or by the row's first cell. Each number
// carries a direction read from the words around it: a minimum (>=, at least, must not fall) is
// loosened by going down, a maximum (<=, at most, under, must not grow) by going up. A number
// whose direction cannot be read is reported whenever it changes. Numbers are paired within their
// direction, so a number added elsewhere in the text does not shift the pairing.
const ruleKey = (t) => {
  const s = t.trim();
  if (s.startsWith('|')) return s.split('|').map((c) => c.trim()).filter(Boolean)[0] ?? '';
  if (/^[-*] /.test(s)) return s.slice(2).split(':')[0].trim();
  return null;
};
const MIN_BEFORE = /(>=|>|≥|at least|minimum|\bmin\b|no less than|not fall|not drop)\s*$/;
const MAX_BEFORE = /(<=|<|≤|at most|maximum|\bmax\b|no more than|under|below|not grow|not exceed)\s*$/;
const MIN_AFTER = /^\s*\S*\s*(?:\|\s*)?(or more|or higher|must not fall|must not drop)/;
const MAX_AFTER = /^\s*\S*\s*(?:\|\s*)?(or less|or lower|must not grow|must not exceed)/;
const thresholds = (t) => {
  const out = [];
  const re = /\d+(?:\.\d+)?/g;
  let m;
  while ((m = re.exec(t))) {
    const before = t.slice(Math.max(0, m.index - 24), m.index).toLowerCase();
    const after = t.slice(m.index + m[0].length, m.index + m[0].length + 40).toLowerCase();
    const dir = MIN_BEFORE.test(before) || MIN_AFTER.test(after)
      ? 'min'
      : MAX_BEFORE.test(before) || MAX_AFTER.test(after)
        ? 'max'
        : null;
    out.push({ n: Number(m[0]), dir });
  }
  return out;
};
const removedRules = removed.filter((l) => isConstraints(l.file) && ruleKey(l.text) !== null);
const addedRules = added.filter((l) => isConstraints(l.file) && ruleKey(l.text) !== null);
for (const r of removedRules) {
  const a = addedRules.find((x) => ruleKey(x.text) === ruleKey(r.text));
  if (!a) {
    // Dropping an exception tightens: silent.
    if (!EXCEPTION_ROW.test(r.text)) flag('rule-removed', atBase(r));
    continue;
  }
  const before = thresholds(r.text);
  const after = thresholds(a.text);
  let verdict = null;
  for (const dir of ['min', 'max', null]) {
    const was = before.filter((x) => x.dir === dir);
    const now = after.filter((x) => x.dir === dir);
    was.forEach((b, i) => {
      if (verdict) return;
      const n = now[i];
      if (!n) verdict = 'threshold-removed';
      else if (n.n === b.n) return;
      else if (dir === 'min' ? n.n < b.n : dir === 'max' ? n.n > b.n : true) {
        verdict = dir ? 'threshold-loosened' : 'threshold-changed';
      }
    });
  }
  if (verdict) flag(verdict, `${atBase(r)} -> ${at(a)}`);
}

if (findings.length === 0) {
  console.log(`floor-guard: clean (${staged ? 'staged index' : `merge base ${base}`})`);
  process.exit(0);
}
console.error(`floor-guard: ${findings.length} floor violation(s):`);
for (const f of findings) console.error(`  [${f.rule}] ${f.where}`);
if (findings.some((f) => f.rule === 'rule-removed')) {
  console.error('\nA rule-removed finding can also mean the rule\'s label changed: rename a rule in one commit and change its thresholds in another.');
}
if (findings.some((f) => f.rule === 'threshold-removed')) {
  console.error('\nA threshold-removed finding can also mean a number gained or lost its direction words (">= 80%" becoming "80%", or the reverse): compare the two lines before assuming a threshold was deleted.');
}
console.error('\nEach is a move that lowers the bar. Fix the code, or route it through a tracked exception.');
process.exit(1);
