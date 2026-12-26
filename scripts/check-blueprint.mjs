#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const repository = 'ai-primitives-attestations/aph-blueprint-ci';
const workflowPattern = /^([ \t]*uses:[ \t]*ai-primitives-attestations\/aph-blueprint-ci\/\.github\/workflows\/reusable-collection\.yml@)([0-9a-f]{40})([ \t]*(?:#.*)?\r?)$/gm;
const refPattern = /^([ \t]*blueprint-ref:[ \t]*)([0-9a-f]{40})([ \t]*(?:#.*)?\r?)$/gm;

function command(args) {
  return execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
}

function exactlyOne(content, pattern, label) {
  const matches = [...content.matchAll(pattern)];
  if (matches.length !== 1) {
    throw new Error(`Expected exactly one pinned ${label}; found ${matches.length}`);
  }
  return matches[0];
}

function main() {
  const args = process.argv.slice(2);
  let update = false;
  let workflow = '.github/workflows/collection-ci.yml';
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === '--update') {
      update = true;
    } else if (args[index] === '--workflow' && args[index + 1]) {
      workflow = args[++index];
    } else {
      throw new Error('Usage: node scripts/check-blueprint.mjs [--update] [--workflow PATH]');
    }
  }

  const file = resolve(workflow);
  const stat = lstatSync(file);
  if (!stat.isFile() || stat.isSymbolicLink()) {
    throw new Error('Workflow must be a regular file, not a symlink');
  }
  const content = readFileSync(file, 'utf8');
  const pinnedWorkflow = exactlyOne(content, workflowPattern, 'workflow');
  const pinnedRef = exactlyOne(content, refPattern, 'blueprint-ref');
  if (pinnedWorkflow[2] !== pinnedRef[2]) {
    throw new Error('Workflow and blueprint-ref pins differ; resolve them before updating');
  }

  const release = JSON.parse(command(['release', 'view', '--repo', repository, '--json', 'tagName,isDraft,isPrerelease']));
  if (!release.tagName || release.isDraft || release.isPrerelease) {
    throw new Error('Latest blueprint release is missing, a draft, or a prerelease');
  }
  const sha = JSON.parse(command(['api', `repos/${repository}/commits/${encodeURIComponent(release.tagName)}`, '--jq', '{sha}'])).sha;
  if (!/^[0-9a-f]{40}$/.test(sha)) {
    throw new Error('Latest release did not resolve to a full commit SHA');
  }

  if (sha === pinnedWorkflow[2]) {
    console.log(`Blueprint is pinned to latest release ${release.tagName} (${sha}).`);
    return;
  }
  console.log(`Blueprint pin ${pinnedWorkflow[2]} differs from latest release ${release.tagName} (${sha}).`);
  if (!update) {
    if (process.env.GITHUB_ACTIONS === 'true') {
      console.log('::warning::Blueprint workflow pin differs from the latest published release.');
    }
    console.log('Run with --update to update both pins locally; review the resulting diff.');
    return;
  }

  const replacePin = (_, prefix, oldPin, suffix) => `${prefix}${sha}${suffix}`;
  const updated = content.replace(workflowPattern, replacePin).replace(refPattern, replacePin);
  if (readFileSync(file, 'utf8') !== content) {
    throw new Error('Workflow changed during the check; no update was written');
  }
  const temporary = `${file}.blueprint-update-${process.pid}`;
  let created = false;
  try {
    writeFileSync(temporary, updated, { flag: 'wx', mode: stat.mode });
    created = true;
    renameSync(temporary, file);
    created = false;
  } finally {
    if (created) unlinkSync(temporary);
  }
  console.log(`Updated both pins in ${workflow}. Review and commit the change.`);
}

try {
  main();
} catch (error) {
  console.error(`Blueprint check failed: ${error.message}`);
  process.exitCode = 1;
}
