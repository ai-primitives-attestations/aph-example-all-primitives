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
npm run blueprint:check
```

For a bundle, commit the source first: the CLI builds the committed revision.

```sh
npm run build -- --collection-file collections/all-primitives.collection.yml --version 1.0.0 --out-dir out/dist
python3 tests/check-plugin-bundle.py out/dist/all-primitives/all-primitives.bundle.zip
```

## Blueprint maintenance and attestation

`npm run blueprint:check` compares both workflow pins to the latest published
blueprint release and reports differences without changing files. Run
`npm run blueprint:update` to update both pins locally, then review and commit
the diff. The script requires the GitHub CLI and access to the public blueprint
repository. It does not update itself or commit changes.

Pushes and pull requests validate and build without creating attestations.
A manual workflow dispatch creates a public attestation for the bundle and
manifest. Selecting `publish` also creates a public synthetic release after
the attestation gate passes and runs a separate download-and-verify job.
Public attestation metadata may be permanently recorded.

The digest inventory comes from the same build. Attestation verifies artifact
bytes and signer identity, not content safety, freshness or client-side
installation. Independent consumers must provision their own trusted
repository, workflow and commit policy.
