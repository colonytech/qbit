"""build the pinned lean modules in dependency order and check their axiom reports."""
import json, os, pathlib, re, subprocess
root = pathlib.Path(__file__).resolve().parents[1]
spec = json.loads((root/'architecture-lock.json').read_text())['lean_spec']
src = root/spec['root']
dest = root/'.build/lean'
dest.mkdir(parents=True, exist_ok=True)
binary = os.getenv('LEAN_BIN','lean')
ver = subprocess.check_output([binary,'--version'], text=True, cwd=root)
if 'version 4.35.0,' not in ver:
    raise SystemExit('use lean 4.35.0')
seen = set()
for name in spec['required_files']:
    f = pathlib.Path(name)
    result = subprocess.run([binary,'-R',str(src),'-DwarningAsError=true','-o',
        str(dest / f.with_suffix('.olean')), str(src/f)], cwd=root, text=True, stdout=subprocess.PIPE,
        env=dict(os.environ, LEAN_PATH=str(dest)))
    log = result.stdout
    if result.returncode: raise SystemExit(log or 'lean compilation failed')
    if 'sorryAx' in log: raise SystemExit('unfinished proof')
    for ax in re.findall(r'depends on axioms: \[(.*?)\]',log):
        if set(ax.split(', ')) - set(spec['allowed_axioms']): raise SystemExit(ax)
    seen.update(x.split('.')[-1] for x in re.findall(r"^'([^']+)' (?:depends on axioms|does not depend on any axioms)",log,re.M))
    print('checked',name)
missing = set(spec['required_theorems']) - seen
if missing: raise SystemExit('missing declarations: ' + ', '.join(sorted(missing)))
print(len(seen),'declarations with checked axiom reports')

with (root/'.build/lean.jsonl').open('w') as output:
    subprocess.run([binary, '-DwarningAsError=true', '--run', str(root/'tools/vectors.lean')],
        cwd=root, env=dict(os.environ, LEAN_PATH=str(dest)), stdout=output, check=True)

with (root/'.build/pair.jsonl').open('w') as output:
    subprocess.run([binary, '-DwarningAsError=true', '--run', str(root/'tools/pair-vectors.lean')],
        cwd=root, env=dict(os.environ, LEAN_PATH=str(dest)), stdout=output, check=True)

with (root/'.build/exact.jsonl').open('w') as output:
    subprocess.run([binary, '-DwarningAsError=true', '--run', str(root/'tools/exact-vectors.lean')],
        cwd=root, env=dict(os.environ, LEAN_PATH=str(dest)), stdout=output, check=True)
