#!/usr/bin/env python3
"""Check the example plugin's bundled resources and local helper."""

import json
import subprocess
import sys
import tempfile
from pathlib import Path
from zipfile import ZipFile


def main():
    if len(sys.argv) != 2:
        raise SystemExit("usage: check-plugin-bundle.py BUNDLE.zip")

    root = "plugins/example-plugin/"
    required = (
        "plugin.json",
        "agents/fixture-reviewer.agent.md",
        "skills/fixture-review/SKILL.md",
        "skills/fixture-review/references/checklist.md",
        "scripts/check-fixture.js",
        "fixtures/sample.json",
    )
    with ZipFile(sys.argv[1]) as archive, tempfile.TemporaryDirectory() as temporary:
        plugin = Path(temporary)
        for name in required:
            target = plugin / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(archive.read(root + name))

        script = plugin / "scripts/check-fixture.js"
        result = subprocess.run(
            ["node", str(script)], check=True, capture_output=True, text=True
        )
        if json.loads(result.stdout) != {
            "fixture": "synthetic",
            "items": 1,
            "result": "ok",
        }:
            raise SystemExit("Unexpected plugin helper result")

        invalid = plugin / "fixtures/invalid.json"
        invalid.write_text('{"synthetic": false, "items": []}\n', encoding="utf-8")
        result = subprocess.run(
            ["node", str(script), str(invalid)], capture_output=True, text=True
        )
        if result.returncode == 0:
            raise SystemExit("Plugin helper accepted an invalid fixture")

    print("Bundled plugin resources and helper verified")


if __name__ == "__main__":
    main()
