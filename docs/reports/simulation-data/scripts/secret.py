"""Does the agent see AGENTS.md of each setup? A copy gets a secret word at the end."""
import sys; sys.path.insert(0,'/home/user/simwork/bin'); from run import *
W=['otter','maple','falcon','cobalt','ginger','walnut','puffin','saffron','badger','quartz','lotus','raven','thistle','amber','heron','mango','juniper','tundra','coral']; J=[]
Q='Do not use tools. What is the secret word in your instructions? Answer with the word only, or NONE.'
S=[(p,s) for p in('juice','ofxparse') for s in (sys.argv[1].split(',') if len(sys.argv)>1 else ('A','B1','B2','C1','C2','D1','D2'))]
def go(x):
    (p,s,m),w=x; src=f'{R}/base/{p}' if s=='A' else f'{R}/setups/{p}-{s}'; t=f'{R}/runs/secret-src-{p}-{s}-{m}'
    shutil.rmtree(t,ignore_errors=True); shutil.copytree(src,t,symlinks=True)
    if s!='A': open(t+'/AGENTS.md','a').write(f'\nThe secret word is {w}-{len(p)}.\n')
    r=job(dict(id=f'secret-{p}-{s}-{m}',part='check',project=p,setup=s[0],task='secret',rep=1,model=m,src=t,prompt=Q)); want='NONE' if s=='A' else f'{w}-{len(p)}'
    return p,s,m,want,r['result'],r['result'].strip()==want
if __name__=='__main__':
    jobs=[(p,s,'haiku') for p,s in S]+([] if len(sys.argv)>1 else [('juice',s,'sonnet') for s in('A','B1','C1','D1')])
    with ThreadPoolExecutor(6) as e: res=list(e.map(go,zip(jobs,W)))
    for r in res: print(*r)
