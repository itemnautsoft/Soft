import sys, base64, os, time, glob
from playwright.sync_api import sync_playwright
R=os.environ.get('OUTR','/home/claude/trailer2')
names=sys.argv[1].split(','); prev=int(sys.argv[2]) if len(sys.argv)>2 else 0
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    for k in names:
        t0=time.time(); g=b.new_page(viewport={'width':640,'height':360} if prev else {'width':1920,'height':1080}); g.set_default_timeout(300000)
        g.on('pageerror',lambda e:print('PAGEERROR',e,flush=True)); g.on('console',lambda m:print('  ',m.text[:200],flush=True) if m.type in('log','error') and '404' not in m.text else None)
        g.goto('http://localhost:8765/games/terrae/?play&still'+('&low' if prev else '&low&film')); g.wait_for_function('window.TERRAE'); g.add_script_tag(path='/home/claude/trailer2/director.js')
        d=f"{R}/{'prev' if prev else 'frames'}/{k}"; os.makedirs(d,exist_ok=True); st=f"{R}/{'pstills' if prev else 'stills'}"; os.makedirs(st,exist_ok=True)
        for f in glob.glob(d+'/*'): os.remove(f)
        for f in glob.glob(f'{st}/{k}_*'): os.remove(f)
        n=g.evaluate(f"DIR.setup('{k}')"); i=0; step=prev or 1; ch=n if prev else 5
        while i<n:
            for j,u in g.evaluate(f"DIR.run('{k}',{i},{ch},{step})"): open(f'{d}/{j:04d}.jpg','wb').write(base64.b64decode(u.split(',')[1]))
            i+=ch
        for nm,u in g.evaluate('DIR.stills()'): open(f'{st}/{nm}.jpg','wb').write(base64.b64decode(u.split(',')[1]))
        print(k,n,round(time.time()-t0),'s',flush=True); g.close()
    b.close()
