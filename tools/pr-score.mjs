#!/usr/bin/env node
// Helpers for the hidden PR scoring workflow (.github/workflows/score-hidden.yml):
// validates submission manifests, selects engines from PR diffs, enforces the per-PR
// anti-probing run budget, and formats aggregate-only PR comments.
import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const ENGINE_ID = /^[a-z0-9][a-z0-9_-]{0,40}$/;
// Strict exact semver package spec: blocks git URLs, tags like "latest", and shell metacharacters.
const PINNED_NPM = /^(?:@[a-z0-9._-]+\/)?[a-z0-9._-]+@\d+\.\d+\.\d+(?:-[0-9a-z.-]+)?$/i;
const MARKER_RE = /<!--\s*vectorbench-hidden-score\s+sha=([0-9a-f]{7,40})\s+set=([a-z0-9_-]+)\s+run=(\d+)\s*-->/gi;

/** Validates a submissions/<name>.json manifest strictly. */
export function validateSubmission(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('submission must be a JSON object');
  const unknown = Object.keys(raw).filter((k) => k !== 'engine' && k !== 'npm');
  if (unknown.length) throw new Error('unsupported submission field(s): ' + unknown.join(', '));
  if (!ENGINE_ID.test(String(raw.engine ?? ''))) throw new Error('invalid submission engine id');
  if (raw.npm !== undefined && !PINNED_NPM.test(String(raw.npm))) {
    throw new Error('submission npm field must be a pinned exact semver spec like openvector@0.2.0');
  }
  return { engine: raw.engine, ...(raw.npm ? { npm: raw.npm } : {}) };
}

/**
 * Selects which engines (and optional pinned npm packages) to trace for a PR.
 * Explicit maintainer input takes precedence over diff auto-detection.
 */
export function selectEngines({ changedFiles = [], explicitEngines = '', candidateDir = '' } = {}) {
  const engines = new Set();
  const npmPackages = new Set();

  if (explicitEngines.trim()) {
    for (const id of explicitEngines.split(',').map((s) => s.trim()).filter(Boolean)) {
      if (!ENGINE_ID.test(id)) throw new Error('invalid engine id: ' + id);
      engines.add(id);
    }
  }

  for (const file of changedFiles) {
    if (/^submissions\/[a-z0-9][a-z0-9_-]*\.json$/i.test(file) && candidateDir) {
      const sub = validateSubmission(JSON.parse(readFileSync(join(candidateDir, file), 'utf8')));
      if (!explicitEngines.trim()) engines.add(sub.engine);
      if (sub.npm) npmPackages.add(sub.npm);
    } else if (!explicitEngines.trim() && /^engines\/[a-z0-9][a-z0-9_-]*\.mjs$/i.test(file)) {
      const id = basename(file, '.mjs');
      if (ENGINE_ID.test(id)) engines.add(id);
    }
  }

  return { engines: [...engines].sort(), npmPackages: [...npmPackages].sort() };
}

/**
 * Enforces the anti-probing budget on a pull request by reading prior workflow comment markers.
 * Blocks duplicate scoring of the same commit SHA and caps total hidden runs per PR unless a
 * maintainer explicitly overrides via workflow_dispatch (allowRescore).
 */
export function checkRunBudget(commentBodies, headSha, set, { maxRuns = 3, allowRescore = false } = {}) {
  const prior = [];
  for (const body of commentBodies) {
    for (const match of String(body ?? '').matchAll(MARKER_RE)) {
      if (match[2] === set) prior.push({ sha: match[1], run: Number(match[3]) });
    }
  }
  if (!allowRescore && prior.some((p) => p.sha === headSha)) {
    return { allowed: false, runNumber: prior.length, reason: 'commit ' + headSha.slice(0, 7) + ' was already scored on ' + set };
  }
  if (!allowRescore && prior.length >= maxRuns) {
    return { allowed: false, runNumber: prior.length, reason: 'PR reached the ' + maxRuns + '-run anti-probing limit on ' + set };
  }
  return { allowed: true, runNumber: prior.length + 1 };
}

/**
 * Formats an aggregate-only PR comment and asserts no per-image leak sections slipped in.
 */
export function formatPrComment({ headSha, set, runNumber, maxRuns = 3, reportMarkdown }) {
  if (/^## Where .+ loses$/m.test(reportMarkdown)) {
    throw new Error('refusing to post PR comment containing per-image loss table');
  }
  if (/\bviewer\.html\b|\bresults\.csv\b/i.test(reportMarkdown)) {
    throw new Error('refusing to post PR comment referencing non-aggregate artifacts');
  }
  const marker = '<!-- vectorbench-hidden-score sha=' + headSha + ' set=' + set + ' run=' + runNumber + ' -->';
  const header = [
    marker,
    '### Hidden benchmark score (`' + set + '`, commit `' + headSha.slice(0, 7) + '`)',
    '',
    'Run ' + runNumber + ' of ' + maxRuns + ' for this PR. Aggregate metrics only; hidden inputs, high-res references, SVGs, and per-image scores are never retained or published.',
  ].join('\n');
  return header + '\n\n' + reportMarkdown.trim() + '\n';
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command, ...args] = process.argv.slice(2);
  if (command === 'select') {
    const { values } = parseArgs({
      args,
      options: {
        'changed-file': { type: 'string', multiple: true, default: [] },
        engines: { type: 'string', default: '' },
        'candidate-dir': { type: 'string', default: '' },
      },
    });
    const out = selectEngines({ changedFiles: values['changed-file'], explicitEngines: values.engines, candidateDir: values['candidate-dir'] });
    console.log(JSON.stringify(out));
  } else if (command === 'budget') {
    const { values } = parseArgs({
      args,
      options: {
        'comments-json': { type: 'string' },
        sha: { type: 'string' },
        set: { type: 'string' },
        'max-runs': { type: 'string', default: '3' },
        'allow-rescore': { type: 'boolean', default: false },
      },
    });
    const raw = JSON.parse(readFileSync(values['comments-json'], 'utf8'));
    // Support both plain arrays and paginated "gh api --paginate --slurp" nested arrays.
    const comments = Array.isArray(raw) ? raw.flat() : [];
    const bodies = comments.map((c) => (typeof c === 'string' ? c : c.body));
    const res = checkRunBudget(bodies, values.sha, values.set, { maxRuns: Number(values['max-runs']), allowRescore: values['allow-rescore'] });
    console.log(JSON.stringify(res));
    if (!res.allowed) process.exitCode = 1;
  } else if (command === 'format-comment') {
    const { values } = parseArgs({
      args,
      options: {
        sha: { type: 'string' },
        set: { type: 'string' },
        run: { type: 'string' },
        'max-runs': { type: 'string', default: '3' },
        report: { type: 'string' },
      },
    });
    const md = formatPrComment({
      headSha: values.sha,
      set: values.set,
      runNumber: Number(values.run),
      maxRuns: Number(values['max-runs']),
      reportMarkdown: readFileSync(values.report, 'utf8'),
    });
    process.stdout.write(md);
  } else {
    console.error('usage: node tools/pr-score.mjs select|budget|format-comment ...');
    process.exitCode = 1;
  }
}
