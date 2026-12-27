# AI Primitives Hub: all-primitives example

This synthetic collection includes one item for each of the 17 primitive kinds
listed in the AI Primitives Hub collection schema. Schema acceptance does not
mean that every client can install every kind.

The example plugin contains an agent, a skill with a checklist, and a local
Node.js helper and fixture. The helper does not access external services. The
MCP entry elsewhere in the collection is disabled and points to a non-routable
example domain. Other kinds are minimal fixtures, not proof of client
functionality. These fixtures contain no credentials or personal data.

The repository also includes a thin-wrapper `vendored-fixture` collection.
Its authored MIT skill comes from the blueprint repository through a pinned
Git submodule. No real third-party example is redistributed.
See [the fixture provenance](docs/vendored-fixture.md).

## Local checks

Use Node.js 24 or later:

```sh
npm ci
git submodule update --init --recursive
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

The CI caller omits `collection-file`: it discovers both manifests under the
conventional `collections/` folder. Override `collections-folder` only for a
different layout, or `collection-file` for an intentional single selection.
Each collection has separate build/attestation/gate artifacts and its own release.
The [discovery playbook](https://github.com/ai-primitives-attestations/aph-blueprint-ci/blob/main/docs/collection-discovery-playbook.md)
documents these conventions and the new worker signer identity.

`npm run blueprint:check` compares both workflow pins to the latest published
blueprint release and reports differences without changing files. Run
`npm run blueprint:update` to update both pins locally, then review and commit
the diff. The script requires the GitHub CLI and access to the public blueprint
repository. It does not update itself or commit changes.

An optional synthetic TUF mode selects the exact approved blueprint release,
not GitHub's latest. It requires a separately provisioned public root,
fingerprint, current policy floor and persistent cache:

```sh
python3 -m venv out/tuf-venv
out/tuf-venv/bin/python -m pip install -r requirements-tuf.txt
npm run blueprint:check -- \
  --tuf-url "$TUF_URL" --tuf-root "$TUF_ROOT" \
  --tuf-root-sha256 "$TUF_ROOT_SHA256" --tuf-min-policy-version "$TUF_POLICY_FLOOR" \
  --tuf-cache out/tuf-cache --tuf-python out/tuf-venv/bin/python
```

Use the same flags with `npm run blueprint:update --` for an explicit local
update. TUF failures do not fall back to latest and do not modify the workflow.
Check-only still reports differing pins without updating; it is not an
enforcement gate. This mode is not enabled in collection CI and does not
change its qualified blueprint pin.
The [updater playbook](https://github.com/ai-primitives-attestations/aph-blueprint-ci/blob/main/docs/tuf-updater-playbook.md)
provides synthetic fixtures, trust responsibilities and recovery limitations.
No independent authority or immediate revocation is claimed.

Pushes and pull requests validate and build without creating attestations.
A manual workflow dispatch creates a public attestation for the bundle and
manifest. Selecting `publish` also creates a public synthetic release after
the attestation gate passes and runs a separate download-and-verify job.
Public attestation metadata may be permanently recorded.

The new test release requires repository release immutability. The publisher
stages all assets in a draft before publication, and GitHub then supplies a
native release attestation. The previous `all-primitives-v1.0.0` release stays
mutable. Use `gh release verify TAG` and `gh release verify-asset TAG FILE`
with this repository selected to check native release membership.

Each new bundle includes two separate release-side SPDX documents:
`bundle.spdx.json` describes the ZIP's actual files, while `toolchain.spdx.json`
describes npm build-tool dependencies. The former is verified against the ZIP
and separately attested as its composition; neither is a runtime dependency
inventory. No SBOM is automatically generated merely by enabling immutable
releases.

The [full qualification run](https://github.com/ai-primitives-attestations/aph-example-all-primitives/actions/runs/51994035116)
passed with blueprint `v0.2.4` and published the immutable
[`all-primitives-v1.0.3` release](https://github.com/ai-primitives-attestations/aph-example-all-primitives/releases/tag/all-primitives-v1.0.3).
Its bundle inventory has 26 files; the separate npm inventory has 135 packages.
The release contains six assets, all checked by the client against the native
GitHub release attestation. See the
[blueprint qualification findings](https://github.com/ai-primitives-attestations/aph-blueprint-ci#observed-qualification-results)
for failed attempts and remaining limitations.

The digest inventory comes from the same build. Attestation verifies artifact
bytes and signer identity, not content safety, freshness or client-side
installation. Independent consumers must provision their own trusted
repository, workflow and commit policy.
