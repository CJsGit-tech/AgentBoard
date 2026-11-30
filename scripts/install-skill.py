"""Install/update/remove the AgentBuild bundle for one local host.

Both hosts install the one skill in skills/agentbuild. For Claude Code the
installer swaps the SKILL.md header for hosts/claude.md (explicit-only, with
the request line) and leaves out the Codex metadata in agents/.
"""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import tempfile
import time

SOURCE = Path(__file__).resolve().parents[1] / 'skills' / 'agentbuild'
CLAUDE_HEADER = SOURCE / 'hosts' / 'claude.md'
MARKER = '.agentbuild-install.json'


def hashes(folder):
    return {str(p.relative_to(folder)): hashlib.sha256(p.read_bytes()).hexdigest()
            for p in folder.rglob('*') if p.is_file() and p.name != MARKER}


def claude_entry(shared):
    """The shared SKILL.md body under the Claude header; the request line goes right after the title."""
    body = shared.split('---', 2)[2].lstrip('\n')
    head, request = CLAUDE_HEADER.read_text().rstrip('\n').rsplit('\n---\n', 1)
    title, _, rest = body.partition('\n')
    return f"{head}\n---\n\n{title}\n\n{request.strip()}\n{rest}"


def install(target, host, action):
    if target.is_symlink():
        raise ValueError('Refusing to replace a symlink. Remove or relocate it yourself first.')
    if target.exists():
        marker = target / MARKER
        if not marker.is_file():
            raise ValueError('Existing folder is not managed by this installer; move it aside first.')
        state = json.loads(marker.read_text())
        if state.get('host') != host or state.get('files') != hashes(target):
            raise ValueError('Installed files changed or belong to another host; preserve them before continuing.')
        if action == 'install':
            raise ValueError('Already installed. Use update.')
    elif action != 'install':
        raise ValueError('No managed installation exists at this location.')
    if action == 'uninstall':
        shutil.rmtree(target)
        return
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=target.parent) as scratch:
        staged = Path(scratch) / 'agentbuild'
        ignore = shutil.ignore_patterns('__pycache__', '*.pyc', '.DS_Store')
        shutil.copytree(SOURCE, staged, ignore=ignore)
        if host == 'claude':
            shutil.rmtree(staged / 'agents')
            (staged / 'SKILL.md').write_text(claude_entry((staged / 'SKILL.md').read_text()))
        shutil.rmtree(staged / 'hosts')
        (staged / MARKER).write_text(json.dumps({'host': host, 'files': hashes(staged)}, indent=2))
        if target.exists():
            backup = target.parent.parent / 'agentbuild-backups' / str(time.time_ns())
            backup.parent.mkdir(parents=True, exist_ok=True)
            target.rename(backup)
            print('Previous version backed up:', backup)
        staged.rename(target)


def target_folder(host, scope, project):
    """Where each host discovers the skill.

    Personal Codex skills are read from ~/.codex/skills; project Codex skills
    and all Claude Code skills keep their existing folders.
    """
    if host == 'claude':
        base = project.resolve() if scope == 'project' else Path.home()
        return base / '.claude' / 'skills' / 'agentbuild'
    if scope == 'project':
        return project.resolve() / '.agents' / 'skills' / 'agentbuild'
    return Path.home() / '.codex' / 'skills' / 'agentbuild'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=['install', 'update', 'uninstall'])
    parser.add_argument('--host', choices=['codex', 'claude'], required=True)
    parser.add_argument('--scope', choices=['project', 'personal'], default='project')
    parser.add_argument('--project', type=Path, default=Path.cwd())
    args = parser.parse_args()
    target = target_folder(args.host, args.scope, args.project)
    try:
        install(target, args.host, args.action)
    except (ValueError, OSError, json.JSONDecodeError) as error:
        parser.exit(1, str(error) + '\n')
    print(args.action, target)
    print('MCP registration is separate; see README.md. Start a fresh host session if needed.')


if __name__ == '__main__':
    main()
