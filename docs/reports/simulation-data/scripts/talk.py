"""One turn with a setup agent. python3 talk.py <id> <project> <model> <src or -> <prompt file or text> [part] [setup] [task]"""
import sys,uuid; sys.path.insert(0,'/home/user/simwork/bin'); from run import *
def turn(rid,project,model,src,prompt,part='1',setup='C',task='setup',budget=1.5,show=True):
    work=f'{R}/runs/{rid}/work'; state=f'{R}/runs/{rid}/state'; sid=f'{R}/runs/{rid}/session'
    first=src!='-'
    if first:
        shutil.rmtree(f'{R}/runs/{rid}',ignore_errors=True); shutil.copytree(src,work,symlinks=True)
        if setup in('C','C2') and part!='x': shutil.copy(j_starter.get(setup),work+'/starter.md')
    n=len([x for x in os.listdir(R+'/logs') if x.startswith(rid+'.t') and x.endswith('.jsonl')])+1 if not first else 1
    log=f'{R}/logs/{rid}.t{n}.jsonl'
    if os.path.exists(log): os.remove(log)
    t0=time.time(); code=box(work,project,state,project,claude(prompt,model,budget,persist=True,resume=None if first else open(sid).read()),log)
    d=parse(log)
    for l in open(log):
        m=json.loads(l) if l.startswith('{') else {}
        if m.get('session_id'): open(sid,'w').write(m['session_id'])
    nm=f'{work}/node_modules'
    if os.path.isdir(nm) and not os.path.islink(nm) and not os.listdir(nm): os.rmdir(nm)
    row=dict(id=rid,turn=n,part=part,project=project,setup=setup,task=task,rep=1,model=model,code=code,wall=round(time.time()-t0),**{k:v for k,v in d.items() if k not in('read','model')}); row['void']=None
    prev=max([r.get('cum',r['cost']) for r in map(json.loads,open(LEDGER)) if r['id']==rid] or [0]) if not first else 0
    row['cum']=d['cost']; row['cost']=d['cost']-prev
    record(row)
    if show: print(f"[{rid} t{n}] ${d['cost']:.3f} turns={d['turns']} {row['wall']}s err={d['err']} util={d['util']} outside={d['outside'][:4]} net={d['net'][:2]}\n{d['result']}\n",flush=True)
    return d
j_starter={'C':'/home/user/ai-fication-kit/starter.md','C2':R+'/starter2.md'}
if __name__=='__main__':
    a=sys.argv[1:]; p=open(a[4]).read() if os.path.exists(a[4]) else a[4]
    turn(a[0],a[1],a[2],a[3],p,*a[5:])
