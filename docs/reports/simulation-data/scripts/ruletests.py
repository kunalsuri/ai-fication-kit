"""In which runs did a rule test fail while the agent worked? python3 ruletests.py <pattern of logs> 
Limit: it misses a failure when the agent cut the output, for example with tail. It missed one, in 5-P-currency-C-haiku-4."""
import json,glob,re,os,sys
R='/home/user/simwork'
N=set()
for p in('juice-C1','juice-C2'): N|=set(re.findall(r"\bit\('([^']+)'",open(f'{R}/setups/{p}/test/rules.test.js').read()))
for p in('ofxparse-C1','ofxparse-C2'): N|=set(re.findall(r"def (test_\w+)",open(f'{R}/setups/{p}/tests/test_rules.py').read()))
if 'V-' in sys.argv[1]:
    for f in glob.glob(R+'/runs/1-V-*/work/test/rules.test.mjs'): N|=set(re.findall(r"test\('([^']+)'",open(f).read()))
for f in sorted(glob.glob(f'{R}/logs/{sys.argv[1]}')):
    calls={}
    for l in open(f,errors='replace'):
        try: m=json.loads(l)
        except Exception: continue
        c=m.get('message',{}).get('content') if isinstance(m.get('message'),dict) else None
        if not isinstance(c,list): continue
        for x in c:
            if x.get('type')=='tool_use': calls[x['id']]=json.dumps(x['input'])
            if x.get('type')=='tool_result':
                t=x['content'] if isinstance(x['content'],str) else ' '.join(y.get('text','') for y in x['content'] if isinstance(y,dict))
                for n in N:
                    e=re.escape(n)
                    if re.search(rf'(FAIL|ERROR): {e}|FAILED [^\n]*{e}|^\s*\d+\) {e}|✖ {e}|not ok \d+ - {e}',t,re.M): print(os.path.basename(f),'|',n[:60],'|',calls.get(x['tool_use_id'],'')[:160])
