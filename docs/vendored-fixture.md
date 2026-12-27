# Synthetic vendored collection

This authored MIT fixture demonstrates a thin collection wrapper referencing
a pinned Git submodule. It does not redistribute either real-world example
or constitute a legal/security assessment of third-party content.

| Source | Pin | Selected footprint | License |
| --- | --- | --- | --- |
| [aph-blueprint-ci](https://github.com/ai-primitives-attestations/aph-blueprint-ci) | [74f61dde35a6a0f7a4870c3fb1c4badc7d2e6be1](https://github.com/ai-primitives-attestations/aph-blueprint-ci/commit/74f61dde35a6a0f7a4870c3fb1c4badc7d2e6be1) | `fixtures/vendor-source/skills/synthetic/` | MIT; the full license is inside the bundled skill directory. |

The skill directory contains only `SKILL.md`, a checklist and `LICENSE`.
There are no executable helpers, accounts, credentials, external services,
runtime downloads or telemetry.

Run `git submodule update --init --recursive` before local validation/build.
The governed builder consumes the parent gitlink's exact commit; discovery
rejects a mismatched checkout before validation. The archive test reads the
pinned Git objects and compares every bundled skill resource byte-for-byte.
Unselected upstream scripts and documents must not be present.

For actual borrowed content, first establish the selected paths' provenance,
redistribution license/NOTICE obligations and legal/security decisions.
Submodules, signatures and SBOMs do not supply that approval.
