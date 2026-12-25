"""Check that a new reader and a direct circuit reach the general protocol."""
import json
from pathlib import Path
import subprocess


def require(ok, message):
    if not ok:
        raise SystemExit(message)


def invoke(*args):
    return subprocess.check_output(['node', 'bin/qbit.mjs', *args], text=True)


contract = json.loads(Path('architecture-lock.json').read_text())['nested']
seal = json.loads(Path(contract['seal']).read_text())
guide = Path('readme.md').read_text().split('## reference layouts')[0]
for link in [contract['proof'], 'nested/readme.md', 'docs/recognition.md', 'nested/receipts/arm64.txt']:
    require(f']({link})' in guide and Path(link).is_file(), f'missing protocol reference {link}')
require(contract['verify'] in guide, 'supply the protocol check at the entry point')
require(contract['verify'] in Path('agents.md').read_text(), 'missing protocol check for contributors')
require(seal.get('nested') and seal['cursor_bytes'] == contract['cursor_bytes'], 'unexpected cursor')
require(contract['theorem'] in Path('nested/.build/universal.txt').read_text(), 'missing program theorem')
require(invoke().startswith('qbit nested'), 'default command must lead with nested execution')

# Use a coordinate beyond the range of the example layouts. Compare the
# direct command and the explicitly selected implementation at the same input.
args = ['--probe', '0,9999', '--sites', '10000', 'h@0', 't@0', 'h@0', 'cx@0,9999']
result = json.loads(invoke(*args))
require(result == json.loads(invoke('nested', *args)), 'default circuit route changed')
require(result['states']['probe'] == [1,-1,0,0,2,-1] and result['returned'], 'phase or return changed')
require(result['boundary_bytes'] == contract['boundary_bytes'], 'qbit page changed')
require(result['bank_bytes'] == contract['pbit_slab_bytes'], 'pbit slab changed')
print(json.dumps(dict(proof=contract['theorem'], depth=contract['depth'],
                      example=result, entry=contract['entry']), sort_keys=True))
