#!/usr/bin/env python3
"""Resolve an explicitly provisioned TUF blueprint approval; never use latest."""

import argparse
import hashlib
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

from tuf.api.metadata import Metadata, Root
from tuf.ngclient import Updater

REPOSITORY = "ai-primitives-attestations/aph-blueprint-ci"
WORKFLOW = ".github/workflows/reusable-collection.yml"
TARGET = "blueprint-approval.json"


def resolve_policy(url: str, root_file: Path, fingerprint: str, floor: int,
                   cache: Path) -> dict:
    parsed = urlsplit(url)
    if (parsed.scheme not in ("https", "http") or not parsed.hostname
            or parsed.username is not None or parsed.password is not None
            or parsed.query or parsed.fragment
            or (parsed.scheme == "http" and parsed.hostname not in ("127.0.0.1", "::1"))):
        raise ValueError("TUF URL must be HTTPS or loopback HTTP, without credentials or query")
    if not re.fullmatch(r"[0-9a-f]{64}", fingerprint) or floor < 1:
        raise ValueError("An explicit SHA-256 root fingerprint and positive policy floor are required")
    if root_file.is_symlink() or not root_file.is_file():
        raise ValueError("Provisioned TUF root must be a regular file, not a symlink")
    root = root_file.read_bytes()
    if hashlib.sha256(root).hexdigest() != fingerprint:
        raise ValueError("Provisioned TUF root fingerprint mismatch")
    if not isinstance(Metadata.from_bytes(root).signed, Root):
        raise ValueError("Provisioned metadata is not a TUF root")

    url = url.rstrip("/") + "/"
    if cache.is_symlink():
        raise ValueError("TUF cache must not be a symlink")
    cache.mkdir(parents=True, exist_ok=True, mode=0o700)
    binding_file = cache / "blueprint-authority.json"
    binding = {"url": url, "root_sha256": fingerprint}
    if binding_file.exists() or binding_file.is_symlink():
        if binding_file.is_symlink() or not binding_file.is_file():
            raise ValueError("TUF cache authority binding must be a regular file")
        if json.loads(binding_file.read_bytes()) != binding:
            raise ValueError("TUF cache belongs to a different provisioned authority; use a separate cache")
    else:
        if any(cache.iterdir()):
            raise ValueError("Refusing an unbound nonempty TUF cache")
        with binding_file.open("x", encoding="utf-8") as stream:
            stream.write(json.dumps(binding) + "\n")

    metadata_dir = cache / "metadata"
    target_dir = cache / "targets"
    for directory in (metadata_dir, target_dir):
        if directory.is_symlink():
            raise ValueError("TUF cache directories must not be symlinks")
        directory.mkdir(exist_ok=True, mode=0o700)
    updater = Updater(
        str(metadata_dir), url + "metadata/", str(target_dir), url + "targets/",
        bootstrap=None if (metadata_dir / "root.json").exists() else root,
    )
    updater.refresh()
    targets = Metadata.from_file(str(metadata_dir / "targets.json"))
    if targets.signed.version < floor:
        raise ValueError("Authenticated policy is below the provisioned recovery floor")
    info = updater.get_targetinfo(TARGET)
    if info is None:
        raise ValueError("Required blueprint approval target is missing")
    policy = json.loads(Path(updater.download_target(info)).read_bytes())
    if (not isinstance(policy, dict)
            or set(policy) != {"schemaVersion", "repository", "workflow", "release"}
            or type(policy["schemaVersion"]) is not int or policy["schemaVersion"] != 1
            or policy["repository"] != REPOSITORY or policy["workflow"] != WORKFLOW):
        raise ValueError("Invalid blueprint approval policy schema or scope")
    release = policy["release"]
    if release is None:
        raise ValueError("Blueprint approval has been withdrawn")
    if (not isinstance(release, dict) or set(release) != {"tagName", "sha"}
            or not isinstance(release["tagName"], str)
            or not re.fullmatch(r"v(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)",
                                release["tagName"])
            or not isinstance(release["sha"], str)
            or not re.fullmatch(r"[0-9a-f]{40}", release["sha"])):
        raise ValueError("Invalid approved blueprint release identity")
    expires = min(Metadata.from_file(str(metadata_dir / f"{role}.json")).signed.expires
                  for role in ("root", "timestamp", "snapshot", "targets"))
    return {**release, "policyVersion": targets.signed.version, "expiresAt": expires.isoformat()}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", required=True)
    parser.add_argument("--root", type=Path, required=True)
    parser.add_argument("--root-sha256", required=True)
    parser.add_argument("--min-policy-version", type=int, required=True)
    parser.add_argument("--cache", type=Path, required=True)
    args = parser.parse_args()
    print(json.dumps(resolve_policy(args.url, args.root, args.root_sha256,
                                    args.min_policy_version, args.cache)))


if __name__ == "__main__":
    main()
