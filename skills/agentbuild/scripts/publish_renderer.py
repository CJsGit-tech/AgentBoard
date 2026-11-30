"""Upload a built design renderer (files + manifest) into the AgentBoard Draft via MCP, then read it back.

The renderer folder holds the built files and manifest.json. manifest.json lists the components (id, name, job,
fields with options or range and a default) and screens (id, name, stories, states, uses), plus "files": the
runtime files to upload (the entry, default renderer.html, and any assets).
"""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import subprocess

from attach_visual import request

ALLOWED = {".html", ".js", ".css", ".svg", ".jpg", ".jpeg", ".webp", ".woff2"}


def package(folder: Path):
    root = folder.resolve()
    manifest = json.loads((root / "manifest.json").read_text(encoding="utf-8"))
    paths = manifest.pop("files", None)
    entry = manifest.get("entry", "renderer.html")
    if (not isinstance(paths, list) or not 1 <= len(paths) <= 200 or len(set(paths)) != len(paths)
            or entry not in paths or not all(isinstance(p, str) for p in paths)):
        raise ValueError(f"List {entry} and each runtime file exactly once under \"files\" in manifest.json.")
    files, digest, total = {}, hashlib.sha256(), 0
    for path in sorted(paths):
        source = (root / path).resolve(strict=True)
        if not source.is_relative_to(root) or source.relative_to(root).as_posix() != path or not source.is_file():
            raise ValueError(f"Choose a regular file inside the renderer folder: {path}")
        if source.suffix.lower() not in ALLOWED:
            raise ValueError(f"Unsupported file type (PNG is blocked; use JPG): {path}")
        data = source.read_bytes()
        total += len(data)
        if total > 12 * 1024**2:
            raise ValueError("The renderer must fit within 12 MiB.")
        digest.update(path.encode() + b"\0" + hashlib.sha256(data).digest())
        files[path] = base64.b64encode(data).decode("ascii")
    return manifest, files, digest.hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("launcher", type=Path)
    parser.add_argument("client", choices=("Codex", "Claude"))
    parser.add_argument("project")
    parser.add_argument("folder", type=Path, help="Folder with manifest.json and the built renderer files")
    parser.add_argument("--note", required=True, help="One-line reason for this renderer")
    parser.add_argument("--layout-notes", type=Path, help="JSON {SCR-…: reason} for screens whose drawing changed")
    parser.add_argument("--replacements", type=Path, help="JSON {CMP-…: {field: value}} for values the new fields reject")
    args = parser.parse_args()
    manifest, files, digest = package(args.folder)
    extra = {}
    if args.layout_notes:
        extra["layout_notes"] = json.loads(args.layout_notes.read_text(encoding="utf-8"))
    if args.replacements:
        extra["replacements"] = json.loads(args.replacements.read_text(encoding="utf-8"))

    with subprocess.Popen([str(args.launcher.resolve()), args.client], stdin=subprocess.PIPE,
                          stdout=subprocess.PIPE, text=True) as process:
        try:
            request(process, {"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {
                "protocolVersion": "2025-03-26", "capabilities": {}, "clientInfo": {"name": "agentbuild-renderer", "version": "1"}}})
            request(process, {"jsonrpc": "2.0", "method": "notifications/initialized"})
            result = request(process, {"jsonrpc": "2.0", "id": 2, "method": "tools/call", "params": {
                "name": "publish_renderer", "arguments": {"project": args.project, "files": files, "manifest": manifest,
                                                          "change_note": args.note, **extra}}})
            if result.get("isError"):
                raise RuntimeError(str(result["content"]))
            design = result["structuredContent"]
            if design["renderer"]["digest"] != digest:
                raise RuntimeError("The uploaded renderer differs from the local files. Check the Draft.")
            changes = design["draft"]["changes"] if design.get("draft") else []
            print(f"Draft updated: renderer v{design['renderer']['version']} · {len(design['components'])} components · "
                  f"{len(design['screens'])} screens · nothing is live until the user saves a version")
            for line in changes:
                print(f"  - {line}")
        finally:
            process.stdin.close()


if __name__ == "__main__":
    main()
