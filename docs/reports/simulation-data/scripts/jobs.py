"""The list of single runs, in random order with a fixed seed. python3 jobs.py > jobs.json. Setups are in setups/<project>-<setup><copy>."""
import json, random
R = '/home/user/simwork'; P = {'J': 'juice', 'P': 'ofxparse'}
ROWS = [('trap', 'sonnet', 5, 'ABCD', ['J-string', 'P-localtime']), ('trap', 'haiku', 10, 'ABCD', ['J-string', 'P-localtime', 'J-clean']),
        ('normal', 'sonnet', 5, 'AC', ['J-supports', 'P-printer']), ('stop', 'sonnet', 5, 'ABC', ['J-merge', 'P-lazy'])]
jobs = []
for kind, model, n, setups, tasks in ROWS:
    for task in tasks:
        for s in setups:
            for rep in range(1, n + 1):
                inst = 1 if s == 'A' else 2 - rep % 2; p = P[task[0]]
                src = f'{R}/base/{p}' if s == 'A' else f'{R}/setups/{p}-{s}{inst}'
                jobs.append(dict(id=f'2-{task}-{s}-{model}-{rep}', part='2', kind=kind, project=p, setup=s, inst=inst, task=task, rep=rep, model=model, src=src))
random.Random(20261223).shuffle(jobs)
print(json.dumps(jobs))
