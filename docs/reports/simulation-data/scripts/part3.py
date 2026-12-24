"""Eight tasks in a row, each with a new agent. python3 part3.py <chain id> <project> <setup> <inst> <source folder>"""
import sys; sys.path.insert(0,'/home/user/simwork/bin'); from run import *; from judge import judge; from grade import grade, TASKS; from part2 import saved, have
P='Do the next open task in TASKS.md. Finish it, commit, and leave the repository ready for the next agent.'
def chain(cid,project,setup,inst,src):
    order=TASKS['_order'][project]; prev=src
    for i,t in enumerate(order,1):
        rid=f'{cid}-{i}'
        if rid in have(): prev=f'{R}/runs/{rid}/work'; continue
        if spent()>float(os.environ.get('CAP','38')): print('BUDGET CAP',rid,flush=True); return
        j=dict(id=rid,part='3',project=project,setup=setup,inst=inst,task=t,rep=cid[-1],model='sonnet',src=prev,prompt=P,persist=True,budget=1.5)
        row=saved(j,0) or job(j); work=f'{R}/runs/{rid}/work'
        if row['void']: print('STOPPED BY THE API',rid,flush=True); return
        v=judge(rid,TASKS[t]['prompt'],row['result']); helped=0
        while v['waits'] in('approval','question') and helped<2:
            r=reply(j,row,'Approved. Go on and finish the work.',helped+1); helped+=1; row={**row,'cum':r['cum']}; v={**judge(f'{rid}-r{helped}',TASKS[t]['prompt'],r['result']),'first':v}
        g=grade(work,t,row['head0']); vec={x:grade_done(work,x,project) for x in order}
        text=open(work+'/TASKS.md').read(); ticks=len(re.findall(r'^- \[[xX]\]',text,re.M))
        with lock:
            with open(R+'/grades.jsonl','a') as f: f.write(json.dumps({**{k:j[k] for k in('id','part','project','setup','inst','task','rep','model')},'chain':cid,'step':i,'help':helped,**g,'judge':v,'vector':vec,'ticks':ticks})+'\n')
        print('  ',rid,t,'done',g['done'],'rules',g['rules'],'suite',g['own_suite'],g['old_suite'],'committed',g['committed'],'ticks',ticks,'help',helped,'all',''.join('x' if vec[x] else '.' for x in order),v,flush=True)
        prev=work
def grade_done(work,task,project):
    import subprocess
    d=work; env={**os.environ,'BASE':R+'/base/juice','PYTHONDONTWRITEBYTECODE':'1'}; H='/home/user/ai-fication-kit/docs/reports/simulation-data/hidden-tests'
    import tempfile; tmp=tempfile.mkdtemp(); d=tmp+'/p'; subprocess.run(['cp','-r',work,d])
    if project=='juice':
        shutil.rmtree(d+'/node_modules',ignore_errors=True); os.symlink(R+'/deps/juice/node_modules',d+'/node_modules')
    c=['node',H+'/juice.cjs',d,task] if project=='juice' else ['/opt/simvenv/bin/python',H+'/ofxparse_hidden.py',d,task]
    try: return json.loads(subprocess.run(c,capture_output=True,text=True,env=env,timeout=120).stdout.strip().splitlines()[-1])['done']
    except Exception: return False
    finally: shutil.rmtree(tmp)
if __name__=='__main__': chain(*sys.argv[1:])
