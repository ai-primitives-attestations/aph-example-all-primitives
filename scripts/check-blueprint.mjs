#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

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
  const tuf = new Map();
  const tufFlags = new Set(['--tuf-url', '--tuf-root', '--tuf-root-sha256', '--tuf-min-policy-version', '--tuf-cache', '--tuf-python']);
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === '--update') {
      update = true;
    } else if (args[index] === '--workflow' && args[index + 1]) {
      workflow = args[++index];
    } else if (tufFlags.has(args[index]) && args[index + 1] && !args[index + 1].startsWith('--')) {
      const flag = args[index];
      if (tuf.has(flag)) throw new Error(`Duplicate ${flag}`);
      tuf.set(flag, args[++index]);
    } else {
      throw new Error('Usage: node scripts/check-blueprint.mjs [--update] [--workflow PATH] [--tuf-url URL --tuf-root PATH --tuf-root-sha256 SHA256 --tuf-min-policy-version N --tuf-cache PATH [--tuf-python PATH]]');
    }
  }
  if (tuf.size > 0 && [...tufFlags].filter((flag) => flag !== '--tuf-python').some((flag) => !tuf.has(flag))) {
    throw new Error('TUF mode requires an explicit URL, root, root fingerprint, policy floor and cache');
  }
  if (tuf.size > 0 && (!/^[1-9][0-9]*$/.test(tuf.get('--tuf-min-policy-version')) || !Number.isSafeInteger(Number(tuf.get('--tuf-min-policy-version'))))) {
    throw new Error('TUF minimum policy version must be a positive integer');
  }
  if (tuf.size > 0) {
    const url = new URL(tuf.get('--tuf-url'));
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.search || url.hash || (url.protocol === 'http:' && !['127.0.0.1', '[::1]'].includes(url.hostname))) {
      throw new Error('TUF URL must be HTTPS or loopback HTTP, without credentials or query');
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

  let approved;
  if (tuf.size > 0) {
    const helper = fileURLToPath(new URL('./resolve-blueprint-policy.py', import.meta.url));
    approved = JSON.parse(execFileSync(tuf.get('--tuf-python') ?? 'python3', [
      helper, '--url', tuf.get('--tuf-url'), '--root', resolve(tuf.get('--tuf-root')),
      '--root-sha256', tuf.get('--tuf-root-sha256'),
      '--min-policy-version', tuf.get('--tuf-min-policy-version'),
      '--cache', resolve(tuf.get('--tuf-cache')),
    ], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }));
    if (!approved
      || typeof approved.tagName !== 'string' || !/^v[0-9]+\.[0-9]+\.[0-9]+$/.test(approved.tagName)
      || typeof approved.sha !== 'string' || !/^[0-9a-f]{40}$/.test(approved.sha)
      || !Number.isSafeInteger(approved.policyVersion)
      || approved.policyVersion < Number(tuf.get('--tuf-min-policy-version'))
      || typeof approved.expiresAt !== 'string' || !Number.isFinite(Date.parse(approved.expiresAt))) {
      throw new Error('TUF helper returned an invalid approved release');
    }
    console.log(`TUF policy revision ${approved.policyVersion} approves ${approved.tagName} (${approved.sha}).`);
  }
  function requireFreshApproval() {
    if (approved && Date.now() >= Date.parse(approved.expiresAt)) {
      throw new Error('TUF approval expired during the check; refresh before retrying');
    }
  }
  requireFreshApproval();
  const lookup = ['release', 'view'];
  if (approved) lookup.push(approved.tagName);
  const release = JSON.parse(command([...lookup, '--repo', repository, '--json', 'tagName,isDraft,isPrerelease']));
  if (!release.tagName || release.isDraft || release.isPrerelease || (approved && release.tagName !== approved.tagName)) {
    throw new Error(approved ? 'Blueprint release is missing, a draft, a prerelease, or differs from approved policy' : 'Latest blueprint release is missing, a draft, or a prerelease');
  }
  const sha = JSON.parse(command(['api', `repos/${repository}/commits/${encodeURIComponent(release.tagName)}`, '--jq', '{sha}'])).sha;
  if (!/^[0-9a-f]{40}$/.test(sha)) {
    throw new Error('Latest release did not resolve to a full commit SHA');
  }
  if (approved && sha !== approved.sha) {
    throw new Error('GitHub release tag does not match the TUF-approved commit');
  }
  requireFreshApproval();
  const selection = approved ? 'TUF-approved release' : 'latest release';

  if (sha === pinnedWorkflow[2]) {
    console.log(`Blueprint is pinned to ${selection} ${release.tagName} (${sha}).`);
    return;
  }
  console.log(`Blueprint pin ${pinnedWorkflow[2]} differs from ${selection} ${release.tagName} (${sha}).`);
  if (!update) {
    if (process.env.GITHUB_ACTIONS === 'true') {
      console.log(approved ? '::warning::Blueprint workflow pin differs from the TUF-approved release.' : '::warning::Blueprint workflow pin differs from the latest published release.');
    }
    console.log('Run with --update to update both pins locally; review the resulting diff.');
    return;
  }

  const replacePin = (_, prefix, oldPin, suffix) => `${prefix}${sha}${suffix}`;
  const updated = content.replace(workflowPattern, replacePin).replace(refPattern, replacePin);
  if (readFileSync(file, 'utf8') !== content) {
    throw new Error('Workflow changed during the check; no update was written');
  }
  requireFreshApproval();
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
