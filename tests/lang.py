"""언어마다 모든 화면과 창을 열어 남은 한글, 표에 없는 글, 옆으로 넘치는 것, 오류를 찾는다.
사용법: python3 tests/lang.py <폴더> [en,ja,zh,vi]   (사진을 남기려면 끝에 아무 글자나 하나 더)"""
import sys,threading,http.server,functools; from playwright.sync_api import sync_playwright
D=sys.argv[1]; L=(sys.argv[2] if len(sys.argv)>2 else 'en,ja,zh,vi').split(','); SHOT=len(sys.argv)>3
h=functools.partial(type('H',(http.server.SimpleHTTPRequestHandler,),{'log_message':lambda *a:None}),directory=D); x=http.server.ThreadingHTTPServer(('127.0.0.1',0),h); threading.Thread(target=x.serve_forever,daemon=True).start()
N=['tab:cal','tab:list','tab:budget','tab:stats','tab:assets','menu','settings','rules','cats','backup','help','refunds','start','hello','inbox','all','find','form:moreAccounts()','form:txForm()','form:txForm({kind:"income"})','form:txForm({kind:"transfer"})','form:accountForm()','form:accountForm(S.accounts[0].id)','form:ratesForm()','form:budgetForm()','form:ruleForm()','form:exportForm()','form:categoryForm()','form:monthPicker()','form:themeSheet()','form:bookForm()','form:booksSheet()','form:dateSheet(Object.assign(document.createElement("input"),{type:"date",value:"2026-11-30"}))',"form:sellForm(A('invest'))","form:sellForm(A('estate'))","form:termForm(T())","form:matureForm(T())","form:valuationForm(A('invest'))","form:buyForm(K())","form:lotSellForm(K())","form:holdForm(K())","form:startLots(A('invest'))","form:priceForm(K())","form:dividendForm(K())","form:cashForm(K())","form:splitForm(K(),S.accounts.find(a=>a.id===K()).stocks[0].id)","form:stockEditForm(K(),S.accounts.find(a=>a.id===K()).stocks[0].id)","form:removeAccountSheet(S.accounts[0].id)","form:columnSheet&&0","form:pickValuation(assetRows().filter(r=>!r.a.archived&&canValue(r)))","form:bondForm(A('bond'))","form:estForm(A('estate'))",*[f"form:W('{t}',{i})" for t,n in (('point',4),('save',3),('invest',3),('bond',3),('estate',4),('pension',2),('other',2),('debt',4)) for i in range(n)],'acct:cash','acct:save','acct:invest','acct:estate','acct:bond','acct:debt','stock','group:0','group:1','group:2','group:3','group:4']
bad=0
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for l in L:
        c=b.new_context(viewport={'width':360,'height':760},device_scale_factor=1.5,has_touch=True,is_mobile=True,service_workers='block',timezone_id='Asia/Seoul',locale={'en':'en-US','ja':'ja-JP','zh':'zh-CN','vi':'vi-VN','ko':'ko-KR'}[l]); g=c.new_page(); errs=[]; g.on('pageerror',lambda e:errs.append(str(e)[:200])); g.clock.install(time='2026-12-26T12:00:00+09:00'); g.goto(f'http://localhost:{x.server_port}/'); g.wait_for_timeout(700)
        first=g.evaluate("()=>[document.documentElement.lang,document.body.innerText.slice(0,300)]"); g.evaluate("()=>{loadSample();S.settings.sample=false;window.A=t=>S.accounts.find(a=>a.type===t&&!(a.stocks||[]).length).id;window.K=()=>S.accounts.find(a=>(a.stocks||[]).length).id;window.T=()=>S.accounts.find(a=>a.term).id;window.W=(t,i)=>{const a=S.accounts.find(a=>a.type===t&&!(a.stocks||[]).length)||Store.addAccount({name:'Z',type:t,opening:1000});txForm({accountId:a.id,way:(l=>l[Math.min(i,l.length-1)].k)(waysOf(a,true))})}}"); g.wait_for_timeout(400)
        han={}; wide=[]
        for fs in ('m','xl'):
            g.evaluate(f"()=>{{S.settings.fs='{fs}';home('cal')}}")
            for n in N:
                try: g.evaluate("n=>{closeSheets();if(n.startsWith('tab:'))home(n.slice(4));else if(n.startsWith('form:')){home('cal');eval(n.slice(5))}else{home('cal');const [a,b]=n.split(':');a==='acct'?go('acct',{id:S.accounts.find(x=>b==='save'?x.term:x.type===b).id}):a==='stock'?go('stock',{id:K(),sid:S.accounts.find(a=>a.id===K()).stocks[0].id}):a==='group'?go('group',{g:[...new Set(S.accounts.map(x=>kindOf(x).group))][+b]}):go(a)}}",n)
                except Exception as e: errs.append(n+' '+str(e)[:160]); continue
                g.wait_for_timeout(25)
                r=g.evaluate("""()=>{const W=innerWidth,o=[],k=[];const root=document.querySelector('.sheet:last-child')||document.querySelector('#app');const w=document.createTreeWalker(root,4);while(w.nextNode()){const s=w.currentNode.nodeValue;if(/[가-힣]/.test(s)&&!w.currentNode.parentElement.closest('[lang=ko],#langs'))k.push(s.trim())}root.querySelectorAll('*').forEach(e=>{for(const a of ['aria-label','placeholder','title','value']){const s=e.getAttribute(a);if(s&&/[가-힣]/.test(s))k.push(a+'='+s)}if(e.closest('.freq,svg,.wheel')||!e.offsetParent)return;const b=e.getBoundingClientRect();if(b.width&&(b.right>W+1||b.left<-1))o.push((e.className||e.tagName)+':'+e.textContent.slice(0,30))});return [k,o.slice(0,2),document.documentElement.scrollWidth>W]}""")
                for s in r[0]: han.setdefault(s,n)
                if r[1] or r[2]: wide.append((fs,n,r[1]))
        if SHOT:
            g.evaluate("()=>{S.settings.fs='m'}")
            for i,n in enumerate(["home('cal')","home('assets')","go('settings')","(home('cal'),txForm({kind:'transfer'}))"]): g.evaluate("n=>{closeSheets();eval(n)}",n); g.wait_for_timeout(200); g.screenshot(path=f'/tmp/look/lang_{l}_{i}.png')
        miss=g.evaluate("()=>[...$t.miss]"); print('==',l,first[0],'남은 한글',len(han),list(han.items())[:25],'\n   넘침',len(wide),wide[:12],'\n   표에 없음',miss[:20],'오류',errs[:6]); bad+=len(errs)+(len(han)+len(miss) if l!='ko' else 0)+len(wide); c.close()
    b.close()
print('언어 화면 통과' if not bad else f'문제 {bad}'); sys.exit(bool(bad))
