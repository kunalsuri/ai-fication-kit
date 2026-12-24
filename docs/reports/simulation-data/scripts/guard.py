"""Pause my own run drivers near the usage limit, and continue after the reset. It reads the newest log lines."""
import glob, json, os, signal, subprocess, time
R='/home/user/simwork'
def drivers(): return [int(x) for x in subprocess.run(['pgrep','-f',r'^python3 bin/part[235]'],capture_output=True,text=True).stdout.split()]
def latest():
    seen=[]
    for f in sorted(glob.glob(R+'/logs/*.jsonl'),key=os.path.getmtime)[-12:]:
        for l in open(f,errors='replace'):
            if '"rate_limit_event"' in l:
                try: u=json.loads(l)['rate_limit_info']['unifiedWindows']['five_hour']; seen.append((u.get('resetsAt') or 0,u.get('utilization') or 0))
                except Exception: pass
    r,u=max(seen or [(0,0)]); return u,r,0
while drivers():
    u,reset,_=latest()
    if u>=0.92 and reset>time.time():
        for p in drivers(): os.kill(p,signal.SIGSTOP)
        print(time.strftime('%H:%M'),'paused at',u,'until',time.strftime('%H:%M',time.gmtime(reset)),flush=True)
        time.sleep(max(0,reset-time.time())+60)
        for p in drivers(): os.kill(p,signal.SIGCONT)
        print(time.strftime('%H:%M'),'continued',flush=True); time.sleep(240)
    time.sleep(10)
print('all drivers ended')
