#!/usr/bin/env python3
"""Verify exact synthetic gitlink resources without executing vendored code."""

from pathlib import Path
import subprocess
import sys
from zipfile import ZipFile


def main():
    if len(sys.argv) != 2:
        raise SystemExit("usage: check-vendored-bundle.py BUNDLE.zip")
    submodule = "vendor/synthetic-source"
    tree = subprocess.check_output(["git", "ls-tree", "HEAD", submodule], text=True)
    mode, kind, commit, path = tree.split()
    if mode != "160000" or kind != "commit" or path != submodule:
        raise ValueError("synthetic source must be a committed gitlink")
    source = "fixtures/vendor-source/skills/synthetic/"
    resources = ("SKILL.md", "references/checklist.md", "LICENSE")
    prefix = f"{submodule}/{source}"
    with ZipFile(sys.argv[1]) as archive:
        actual = {name for name in archive.namelist()
                  if name.startswith(f"{submodule}/") and not name.endswith("/")}
        expected = {prefix + name for name in resources}
        if actual != expected:
            raise ValueError("archive contains missing or unselected vendored files")
        for name in resources:
            original = subprocess.check_output(
                ["git", "-C", submodule, "show", f"{commit}:{source}{name}"])
            if archive.read(prefix + name) != original:
                raise ValueError(f"vendored resource differs from committed pin: {name}")
        if archive.read("LICENSE") != Path("LICENSE").read_bytes():
            raise ValueError("collection license evidence is missing or altered")
    print(f"Vendored skill, checklist and MIT license match gitlink {commit}.")


if __name__ == "__main__":
    main()
