#!/usr/bin/env python3
"""Restore only a private GLVND prefix, never install packages or change the driver."""
import hashlib
import json
import os
from pathlib import Path
import platform
import re
import subprocess
import sys
import urllib.request

manifest = json.loads((Path(__file__).parent / "dependency-manifest.json").read_text())
target = Path(sys.argv[1]).absolute()
if (os.geteuid() != 1000 or target.parent != Path("/tmp")
        or re.fullmatch(r"vlampie-[A-Za-z0-9._-]+", target.name) is None
        or os.path.lexists(target)):
    raise SystemExit("Run as uid 1000 with a new /tmp/vlampie-* directory")
os_release = dict(line.split("=", 1) for line in Path("/etc/os-release").read_text().splitlines() if "=" in line)
if os_release.get("ID", "").strip('"') != "ubuntu" or os_release.get("VERSION_ID", "").strip('"') != "24.04" or platform.machine() != "x86_64":
    raise SystemExit("These verified dependency versions are restricted to Ubuntu Noble amd64")
target.mkdir(mode=0o700)
for package in manifest["packages"]:
    archive = target / Path(package["url"]).name
    data = urllib.request.urlopen(package["url"], timeout=30).read(package["bytes"] + 1)
    if len(data) != package["bytes"] or hashlib.sha256(data).hexdigest() != package["sha256"]:
        raise SystemExit("Official dependency archive hash mismatch")
    archive.write_bytes(data)
    subprocess.run(["dpkg-deb", "-x", str(archive), str(target / "deps")], check=True)
library = target / "deps/usr/lib/x86_64-linux-gnu/libEGL.so.1"
if hashlib.sha256(library.read_bytes()).hexdigest() != manifest["eglSha256"]:
    raise SystemExit("Extracted GLVND dispatcher hash mismatch")
print(json.dumps({"privatePrefix": str(library.parent), "packageInstall": False, "systemChanges": False}))
