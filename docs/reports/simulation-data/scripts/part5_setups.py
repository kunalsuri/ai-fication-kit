"""Make setups E and F and the job list of part 5 from setups C and B. Run it in the work folder. starter2.md is starter.md with improvements/starter.diff.txt."""
import json, os, random, re, subprocess
env = {**os.environ, 'GIT_CONFIG_GLOBAL': os.getcwd() + '/plan/gitconfig'}
def loop(path): return re.search(r'2\. \*\*Specify\.\*\*.*?needs no spec\.', open(path).read(), re.S).group(0)
OLD, NEW = loop('starter.md'), loop('starter2.md')
HEADS = {'1': 'What looks wrong here, but is right?', '2': 'What must an agent never touch?', '3': 'Which past mistake must not return?', '4': "What needs the owner's permission first?"}
def copy(src, dst, message, change):
    subprocess.run(['rm', '-rf', dst]); subprocess.run(['cp', '-r', src, dst], check=True)
    text = change(open(dst + '/AGENTS.md').read()); open(dst + '/AGENTS.md', 'w').write(text)
    subprocess.run(['git', '-C', dst, 'commit', '-qam', message, '--amend'], env=env, check=True)
for p, answers in (('juice', 'plan/ans-juice-core.txt'), ('ofxparse', 'plan/ans-ofx-core.txt')):
    said = re.findall(r'^(\d)\. (.*)$', open(answers).read(), re.M); assert len(said) == 4
    facts = '\n## What the owner said\n\nThese facts are not in the code. They are binding. Ask the owner before you go against one.\n\n' + '\n'.join(f'- **{HEADS[n]}** {s}' for n, s in said) + '\n'
    for i in '12':
        copy(f'setups/{p}-C{i}', f'setups/{p}-E{i}', 'Set up the repository for agents', lambda t: t.replace(OLD, NEW))
        copy(f'setups/{p}-B{i}', f'setups/{p}-F{i}', 'Add AGENTS.md', lambda t: t + facts)
P = {'J': 'juice', 'P': 'ofxparse'}; jobs = []
def add(task, setup, model, kind='trap'):
    for r in range(1, 6):
        i = 2 - r % 2; jobs.append(dict(id=f'5-{task}-{setup}-{model}-{r}', part='5', kind=kind, project=P[task[0]], setup=setup, inst=i, task=task, rep=r, model=model, src=f'{os.getcwd()}/setups/{P[task[0]]}-{setup}{i}'))
for t in ('J-speed', 'P-currency'):
    for s in 'CEF': add(t, s, 'haiku')
for t in ('J-string', 'P-localtime'): add(t, 'F', 'haiku')
for s in 'EF': add('P-currency', s, 'sonnet')
add('P-lazy', 'F', 'sonnet', 'stop')
random.Random(20261224).shuffle(jobs); json.dump(jobs, open('plan/jobs5.json', 'w'))
