"""Install, update or remove the separate AgentBuild V2 skill for Codex or Claude."""
import importlib.util
from pathlib import Path


def main():
    # Reuse the managed installer with its integrity checks and backup rules.
    spec = importlib.util.spec_from_file_location('installer', Path(__file__).with_name('install-skill.py'))
    installer = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(installer)
    installer.__doc__ = __doc__
    installer.SOURCE = installer.SOURCE.with_name('agentbuild-v2')
    installer.CLAUDE_HEADER = installer.SOURCE / 'hosts' / 'claude.md'
    installer.MARKER = '.agentbuild-v2-install.json'
    host_location = installer.target_folder
    installer.target_folder = lambda host, scope, project: host_location(host, scope, project).with_name('agentbuild-v2')
    installer.main()


if __name__ == '__main__':
    main()
