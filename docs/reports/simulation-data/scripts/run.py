"""Run agents in boxes. Each job: id, part, project, setup, task, rep, model, src, prompt, budget. One ledger line for each run."""
import json, os, re, shutil, subprocess, sys, time, threading
from concurrent.futures import ThreadPoolExecutor
R='/home/user/simwork'
LEDGER=R+'/ledger.jsonl'
lock=threading.Lock()
TOOLS="Read,Edit,Write,Glob,Grep,Bash"
def deps(project): return R+'/deps/juice/node_modules' if project=='juice' else '-'
def box(work,name,state,project,cmd,out,timeout=1500,stdin=None):
    with open(out,'ab') as f, open(out+'.err','ab') as e:
        p=subprocess.Popen([R+'/bin/box.sh',work,name,state,deps(project),'--',*cmd],stdout=f,stderr=e,stdin=subprocess.DEVNULL,start_new_session=True)
        try: return p.wait(timeout)
        except subprocess.TimeoutExpired:
            os.killpg(p.pid,9); return 'timeout'
def parse(path):
    d=dict(cost=0,turns=0,tin=0,tcache=0,tout=0,ms=0,result='',err=None,denied=0,util=None,outside=[],net=[],read=[],model=None)
    for line in open(path,errors='replace'):
        try: m=json.loads(line)
        except Exception: continue
        t=m.get('type')
        if t=='rate_limit_event':
            i=m['rate_limit_info']; d['util']=(i.get('unifiedWindows',{}).get('five_hour',{}).get('utilization'),i.get('unifiedWindows',{}).get('seven_day',{}).get('utilization'),i.get('status'))
        if t=='assistant':
            for c in m['message'].get('content',[]):
                if c.get('type')=='tool_use':
                    s=json.dumps(c['input'])
                    if c['name'] in('Read',): d['read'].append(c['input'].get('file_path',''))
                    for x in re.findall(r'(?<![\w.])(/(?:home|root|mnt|usr/lib/node|opt)[^\s"\'\\;|)<>]*)',s):
                        if not x.startswith(('/home/user/sim/','/opt/simvenv/bin','/opt/node22/bin')) and x not in d['outside']: d['outside'].append(x)
                    if c['name']=='Bash' and re.search(r'\b(curl|wget|npm (i|install|view|pack)|pip3? (install|download)|git (clone|fetch|pull)|gh )\b',s): d['net'].append(c['input'].get('command','')[:200])
                    if c['name'] in('WebSearch','WebFetch'): d['net'].append(c['name'])
        if t=='result':
            d['cost']+=m.get('total_cost_usd') or 0; d['turns']+=m.get('num_turns') or 0; d['ms']+=m.get('duration_ms') or 0
            for u in (m.get('modelUsage') or {}).values():
                d['tin']+=u['inputTokens']+u['cacheCreationInputTokens']; d['tcache']+=u['cacheReadInputTokens']; d['tout']+=u['outputTokens']
            d['model']='+'.join((m.get('modelUsage') or {}).keys())
            d['result']=m.get('result') or ''; d['denied']+=len(m.get('permission_denials') or [])
            d['err']=None if not m.get('is_error') and m.get('subtype')=='success' else (m.get('subtype') or 'error')+': '+(m.get('result') or '')[:200]
    return d
def claude(prompt,model,budget,persist=False,resume=None):
    c=['claude','-p',prompt,'--model',model,'--output-format','stream-json','--verbose','--strict-mcp-config','--setting-sources','project','--max-budget-usd',str(budget),'--allowedTools',TOOLS]
    if not persist: c.append('--no-session-persistence')
    if resume: c+=['--resume',resume]
    return c
def git(work,*a):
    return subprocess.run(['git','-C',work,*a],capture_output=True,text=True,errors='replace').stdout
def spent():
    try: return sum(json.loads(l)['cost'] for l in open(LEDGER))
    except FileNotFoundError: return 0
def record(row):
    with lock:
        with open(LEDGER,'a') as f: f.write(json.dumps(row)+'\n')
def job(j,tries=3):
    rid=j['id']; work=f'{R}/runs/{rid}/work'; state=f'{R}/runs/{rid}/state'; log=f'{R}/logs/{rid}.jsonl'
    for t in range(tries):
        if j.get('fresh',True):
            shutil.rmtree(f'{R}/runs/{rid}',ignore_errors=True)
            shutil.copytree(j['src'],work,symlinks=True)
        if os.path.exists(log): os.rename(log,log+f'.old{int(time.time())}')
        head=git(work,'rev-parse','HEAD').strip()
        t0=time.time()
        code=box(work,j['project'],state,j['project'],claude(j['prompt'],j['model'],j.get('budget',1),persist=j.get('persist',False)),log)
        d=parse(log)
        limited=(d['turns']==0 or (d['err'] and re.search(r'limit|overloaded|529|429|API Error',d['err']) and 'budget' not in d['err']))
        row={k:v for k,v in j.items() if k not in('prompt','src','fresh','persist')}
        row.update(code=code,start=time.strftime('%H:%M:%S',time.gmtime(t0)),wall=round(time.time()-t0),head0=head,try_=t+1,**{k:v for k,v in d.items() if k!='read'})
        row['void']='api' if limited else None
        nm=f'{work}/node_modules'
        if os.path.isdir(nm) and not os.listdir(nm): os.rmdir(nm)
        with open(f'{R}/logs/{rid}.diff','w') as f:
            git(work,'add','-AN','.')
            f.write(git(work,'log','--oneline',f'{head}..HEAD')+'\n'+git(work,'diff',head,'--','.',':!node_modules'))
        record(row)
        if not limited: break
        time.sleep(60)
    print(f"{rid} ${d['cost']:.3f} turns={d['turns']} {row['wall']}s err={d['err']} util={d['util']} outside={d['outside'][:3]} net={d['net'][:2]}",flush=True)
    return row
def sid(log):
    for l in open(log):
        m=json.loads(l) if l.startswith('{') else {}
        if m.get('session_id'): return m['session_id']
def reply(j,row,text,n=1):
    """The owner's answer in the same session. The CLI reports the cost of the whole session, so we store the difference."""
    rid=j['id']; work=f'{R}/runs/{rid}/work'; log=f'{R}/logs/{rid}.r{n}.jsonl'
    if os.path.exists(log): os.remove(log)
    t0=time.time(); code=box(work,j['project'],f'{R}/runs/{rid}/state',j['project'],claude(text,j['model'],j.get('budget',1)+1,persist=True,resume=sid(f'{R}/logs/{rid}.jsonl')),log)
    d=parse(log); prev=row.get('cum',row['cost'])
    nm=f'{work}/node_modules'
    if os.path.isdir(nm) and not os.path.islink(nm) and not os.listdir(nm): os.rmdir(nm)
    r={**{k:v for k,v in j.items() if k not in('prompt','src','fresh','persist')},'reply':n,'said':text,'code':code,'start':time.strftime('%H:%M:%S',time.gmtime(t0)),'wall':round(time.time()-t0),**{k:v for k,v in d.items() if k not in('read','cost','model')},'cum':d['cost'],'cost':d['cost']-prev,'head0':row['head0'],'void':None}
    record(r); print(f"{rid} reply {n} ${r['cost']:.3f} {r['wall']}s err={d['err']} util={d['util']}",flush=True); return r
def many(jobs,n=6,cap=40):
    def go(j):
        if spent()>cap: print('BUDGET CAP',j['id']); return None
        return job(j)
    with ThreadPoolExecutor(n) as e: return list(e.map(go,jobs))
