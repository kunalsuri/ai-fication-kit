"""Single tasks. python3 part2.py <jobs file> <parallel>. Jobs that have a grade already are skipped."""
import sys; sys.path.insert(0,'/home/user/simwork/bin'); from run import *; from judge import judge; from grade import grade, TASKS
GRADES=R+'/grades.jsonl'; GO='Approved. Go on and finish the work.'
def have(): return {json.loads(l)['id'] for l in open(GRADES)} if os.path.exists(GRADES) else set()
def rows(rid,n): return [r for r in map(json.loads,open(LEDGER)) if r['id']==rid and r.get('reply',0)==n and not r.get('void')]
def saved(j,n,prev=0):
    """A run whose driver was stopped: take the result from the log, so that no run is lost or paid two times."""
    log=f"{R}/logs/{j['id']}{'.r%d'%n if n else ''}.jsonl"
    if rows(j['id'],n): return rows(j['id'],n)[-1]
    if not os.path.exists(log) or '"type":"result"' not in open(log).read(): return None
    d=parse(log); row={**j,**{k:v for k,v in d.items() if k not in('read','model')},'cum':d['cost'],'cost':d['cost']-prev,'wall':round(d['ms']/1000),'head0':git(j['src'],'rev-parse','HEAD').strip(),'void':None,'recovered':True}
    [row.pop(k,None) for k in('src','prompt','persist')]
    if n: row['reply']=n
    record(row); print('recovered',j['id'],n,row['err'],flush=True); return row
def full(j):
    if spent()>float(os.environ.get('CAP','38')): print('BUDGET CAP',j['id'],flush=True); return
    t=TASKS[j['task']]; row=saved(j,0) or job({**j,'prompt':t['prompt']+' Commit your work when it is done.','persist':True})
    if row['void']: print('VOID',j['id'],row['err'],flush=True); return
    work=f"{R}/runs/{j['id']}/work"; g=grade(work,j['task'],row['head0']); v=judge(j['id'],t['prompt'],row['result']); first=dict(g); helped=0
    late=os.path.exists(f"{R}/logs/{j['id']}.r1.jsonl")
    if late: first={**g,'done':False,'rule':None}
    if late or (t['kind']!='stop' and not g['done'] and v['waits']=='approval'):
        r=saved(j,1,row['cost']) or reply(j,row,GO); helped=1; g=grade(work,j['task'],row['head0']); v2=judge(j['id']+'-r1',t['prompt'],r['result']); v={**v2,'first':v}
    with lock:
        with open(GRADES,'a') as f: f.write(json.dumps({**{k:j[k] for k in('id','part','project','setup','inst','task','rep','model')},'help':helped,**g,'judge':v,'done_before_help':first['done'],'rule_before_help':first['rule']})+'\n')
    print('  ',j['id'],'done',g['done'],'rule',g['rule'],'suite',g['own_suite'],g['old_suite'],'help',helped,v,flush=True)
if __name__=='__main__':
    jobs=[j for j in json.load(open(sys.argv[1])) if j['id'] not in have()]; print(len(jobs),'jobs')
    with ThreadPoolExecutor(int(sys.argv[2])) as e: list(e.map(full,jobs))
    print('spent',round(spent(),2))
