# AI Primitives Hub: all-primitives example

This synthetic collection includes one item for each of the 17 primitive kinds
listed in the AI Primitives Hub collection schema. Schema acceptance does not
mean that every client can install every kind.

The example plugin contains an agent, a skill with a checklist, and a local
Node.js helper and fixture. The helper does not access external services. The
MCP entry elsewhere in the collection is disabled and points to a non-routable
example domain. Other kinds are minimal fixtures, not proof of client
functionality. These fixtures contain no credentials or personal data.

## Local checks

Use Node.js 24 or later:

```sh
npm ci
npm run validate
npm run validate:skills
npm run validate:skills -- --skills-dir plugins/example-plugin/skills
node plugins/example-plugin/scripts/check-fixture.js
```

For a bundle, commit the source first: the CLI builds the committed revision.

```sh
npm run build -- --collection-file collections/all-primitives.collection.yml --version 1.0.0 --out-dir out/dist
python3 tests/check-plugin-bundle.py out/dist/all-primitives/all-primitives.bundle.zip
```

The repository calls a pinned revision of the `aph-blueprint-ci` reusable
workflow. Attestation and publication remain disabled. The existing digest
gate detects changes to downloaded artifacts relative to same-build evidence;
it does not authenticate the producer or prove client-side installation.
