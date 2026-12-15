"""Check separate V2 distribution and handoff contracts without using live records."""
import ast
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import unittest

import yaml


ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'skills/agentbuild-v2'
INSTALL = ROOT / 'scripts/install-agentbuild-v2.py'
LAUNCHER = ROOT / 'scripts/agentboard-v2-mcp'


class AgentBuildV2(unittest.TestCase):
    def test_side_by_side_lifecycle(self):
        for host, scope, directory in [('codex', 'project', '.agents'), ('codex', 'personal', '.codex'),
                                       ('claude', 'project', '.claude'), ('claude', 'personal', '.claude')]:
            with self.subTest(host=host, scope=scope), tempfile.TemporaryDirectory() as folder:
                home = Path(folder)
                tree = home / 'project'
                root = (tree if scope == 'project' else home) / directory / 'skills'
                v1 = root / 'agentbuild/SKILL.md'
                v1.parent.mkdir(parents=True)
                v1.write_text('personal settings')
                v2 = root / 'agentbuild-v2'

                def run(action, success=True):
                    result = subprocess.run(
                        [sys.executable, str(INSTALL), action, '--host', host, '--scope', scope,
                         '--project', str(tree)], env={**os.environ, 'HOME': folder},
                        text=True, capture_output=True)
                    self.assertEqual(result.returncode == 0, success, result.stderr)
                    self.assertEqual(v1.read_text(), 'personal settings')

                run('install')
                entry = v2 / 'SKILL.md'
                metadata = yaml.safe_load(entry.read_text().split('---', 2)[1])
                self.assertEqual(metadata['name'], 'agentbuild-v2')
                self.assertTrue((v2 / 'references/qa.md').exists())
                if host == 'claude':
                    self.assertTrue(metadata['disable-model-invocation'])
                    self.assertFalse((v2 / 'agents').exists())
                    self.assertIn('Request: $ARGUMENTS', entry.read_text())
                else:
                    config = yaml.safe_load((v2 / 'agents/openai.yaml').read_text())
                    self.assertFalse(config['policy']['allow_implicit_invocation'])
                    self.assertIn('$agentbuild-v2 ', config['interface']['default_prompt'])
                self.assertFalse((v2 / 'hosts').exists())
                run('update')
                original = entry.read_bytes()
                entry.write_text('local edits')
                run('update', False)
                run('uninstall', False)
                self.assertEqual(entry.read_text(), 'local edits')
                entry.write_bytes(original)
                run('uninstall')
                self.assertFalse(v2.exists())
            self.assertFalse(home.exists())

    def test_bundled_references_and_helpers(self):
        for path in SOURCE.rglob('*.md'):
            for link in re.findall(r'\]\(([^)]+)\)', path.read_text()):
                if '://' in link:
                    continue
                file, _, anchor = link.partition('#')
                target = path.parent / file if file else path
                self.assertIn(SOURCE, target.resolve().parents)
                self.assertTrue(target.is_file(), link)
                if anchor:
                    headings = re.findall(r'^#+ +(.+)$', target.read_text(), re.M)
                    self.assertIn(anchor, [re.sub(r'[^\w\- ]', '', h.lower()).replace(' ', '-') for h in headings])
        for script in (SOURCE / 'scripts').glob('*.py'):
            subprocess.run([sys.executable, str(script), '--help'], capture_output=True, check=True)

    def test_examples_match_live_mcp_arguments(self):
        server = ast.parse((ROOT / 'backend/app/mcp_server.py').read_text())
        tools = {f.name: {a.arg for a in f.args.args} for f in ast.walk(server)
                 if isinstance(f, ast.FunctionDef) and f.decorator_list}
        self.assertEqual(tools['get_qa'], {'project'})
        payloads = [json.loads(p) for p in re.findall(r'```json\n(.*?)\n```',
                    (SOURCE / 'references/qa.md').read_text(), re.S)]
        self.assertEqual({p['action']['type'] for p in payloads}, {'check', 'impact'})
        for p in payloads:
            self.assertEqual(set(p), tools['qa_action'])
            self.assertTrue(p['action']['note'])
        guide = (SOURCE / 'references/formats.md').read_text().split('## Ticket payload example')[1]
        ticket = json.loads(guide.split('```json')[1].split('```')[0])
        self.assertEqual(ticket['kind'], 'tickets')
        self.assertRegex(ticket['fields']['milestone'], r'^M-[a-f0-9]{12}$')

    def test_launcher_rejects_unknown_client(self):
        result = subprocess.run([str(LAUNCHER), 'unknown'], text=True, capture_output=True)
        self.assertEqual(result.returncode, 2)
        self.assertIn('Codex|Claude', result.stderr)
