"""머니핏 마구 누르기 테스트: 예시 기록을 넣고 화면의 단추를 아무거나 누르고, 칸에 아무 값이나 넣는다.
오류, undefined, NaN이 나오는지, 누를 때마다 총자산을 다시 계산해도 같은지, 닫았다 열어도 그대로인지 확인한다.
사용법: python3 tests/monkey.py <폴더> [사람 수] [한 사람이 누르는 횟수]"""
import sys, threading, http.server, os, random
from playwright.sync_api import sync_playwright; from through import through
NEW = os.path.abspath(sys.argv[1]); N = int(sys.argv[2]) if len(sys.argv) > 2 else 12; STEPS = int(sys.argv[3]) if len(sys.argv) > 3 else 400
class H(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, p): self.directory = NEW; return super().translate_path(p)
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start(); URL = f'http://localhost:{srv.server_port}/index.html'; bad = []; total = 0; seen = {}
STEP = r"""([r1,r2,r3,near])=>{
  const top=[...document.querySelectorAll('.sheet')].pop(), root=top||document.querySelector('#app')||document.body;
  let xs=[...root.querySelectorAll('button,summary,input:not([type=file]),select')].filter(e=>e.offsetParent&&!e.disabled&&!/구글|기기|모두 지우|전부 지우|처음으로|파일/.test(e.textContent+(e.getAttribute('aria-label')||''))&&!/gsave|gload|gforget|backup|restore|^lang$/.test(e.dataset.act||'')&&e.id!=='langs');
  if(near){const ys=xs.filter(e=>/acct|stock|group|buy|lot|price|div|split|hold|cash|est|bond|asset|value|sell/.test(e.dataset.act||'')||e.closest('.sheet'));if(ys.length)xs=ys}
  if(!xs.length){return ['none','']}
  const e=xs[Math.floor(r1*xs.length)],name=(e.dataset.act||e.dataset.x||e.id||e.textContent.trim().slice(0,12)||e.tagName);
  if(e.tagName==='SELECT'){const o=[...e.options];e.value=o[Math.floor(r2*o.length)].value;e.dispatchEvent(new Event('change',{bubbles:true}));if(e.onchange&&!e.__c)0}
  else if(e.tagName==='INPUT'){const n=['0','1','3','10','2.5','1200','71200','5000000','-5','abc','','999999999999'];if(e.type==='date'){const d=U.addDays(U.today(),Math.floor((r2-.85)*400));e.value=r3<.05?'':d}else if(e.type==='month')e.value='2026-11';else e.value=(e.classList.contains('num')||e.inputMode==='decimal'||e.inputMode==='numeric')?n[Math.floor(r2*n.length)]:['가나','다라 <b>','긴 이름을 적어 봅니다 아주 길게','a&"\'','0'][Math.floor(r2*5)];e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}
  else e.click();
  return [e.tagName,name]}"""
CHECK = r"""()=>{if(S!==Store.get())return null;const t=document.body.innerText,o=[];const m=t.match(/.{0,20}(undefined|NaN|\[object|Infinity).{0,20}/);if(m)o.push('글자 '+m[0]);
  const a=Store.balances();for(const x of S.accounts){const b=a[x.id];if(!isFinite(b.bal)||!isFinite(b.gain))o.push('잔액 '+x.name);for(const k in b.h||{}){const h=b.h[k];if(h.qty<0||h.cost<-0.01||!isFinite(h.val))o.push('종목 '+x.name+' '+JSON.stringify(h))}}
  const f=Store.balancesAt(U.today());for(const x of S.accounts)if(Math.abs(f[x.id].bal-a[x.id].bal)>.005)o.push('다시 계산 '+x.name);
  const to=U.today(),from=U.addDays(to,-60),w=Store.breakdown(from,to),fl=Store.flow(from,to,{refund:true}),d=Store.totalKRWAt(to).total-Store.totalKRWAt(U.addDays(from,-1)).total;
  return o}"""
# 지어낸 은행 문자와 표를 번갈아 준다
PASTE = r"""()=>{let n=0;window.PASTE=()=>{const d=i=>U.addDays(U.today(),-i),R=(a)=>a[(n*7+a.length*3)%a.length];n++;
  if(n%3===0)return [0,1,2,3].map(i=>`[신한은행] ${d(i).slice(5).replace('-','/')} 1${i}:0${i} 출금 ${(i+1)*1500}원 별빛문방`).join('\n\n')+`\n\n${d(0).replace(/-/g,'.')} 09:00:00\n홍길동\n입금 20,000원`;
  return ['거래일시\t구분\t거래금액\t내용'].concat(Array.from({length:n%2?12:34},(_,i)=>`${d(i%5).replace(/-/g,'.')} 1${i%10}:00:00\t${i%4?'출금':'입금'}\t${i%9===8?3:(i%6+1)*2500}\t${['구름마트','스타벅스별빛점','홍길동','신한카드대금','<b>가게</b>','이자','카카오페이','하나오픈홍길동','당첨금'][(i+n)%9]}`)).join('\n')}}"""
with sync_playwright() as p:
    exe = '/usr/bin/google-chrome'; b = through(p.chromium.launch(executable_path=exe if os.path.exists(exe) else None))
    for seed in range(N):
        R = random.Random(1000 + seed); errs = []; c = b.new_context(viewport={'width': 390, 'height': 844}, timezone_id='Asia/Seoul', locale='ko-KR', service_workers='block', has_touch=True, accept_downloads=True); c.route('**/accounts.google.com/**', lambda r: r.abort()); pg = c.new_page(); pg.set_default_timeout(8000); pg.on('pageerror', lambda e: errs.append(str(e)[:200])); pg.on('dialog', lambda d: d.dismiss())
        pg.goto(URL); pg.wait_for_selector('#view > *'); pg.evaluate('()=>loadSample()'); pg.wait_for_timeout(500); pg.evaluate("()=>{window.print=()=>{};Object.defineProperty(navigator,'clipboard',{value:{readText:async()=>window.PASTE()},configurable:true});S.settings.fs=['m','l','xl'][%d]}" % (seed % 3)); trail = []
        pg.evaluate(PASTE)
        for k in range(STEPS):
            if k % 120 == 40: pg.evaluate('()=>{closeSheets();home("cal");reviewSheet(Quick.any(PASTE()))}')     # 은행 내역 확인 화면에서 40번
            elif k % 40 == 0: pg.evaluate("t=>{closeSheets();home(t)}", R.choice(['assets', 'assets', 'assets', 'cal', 'list', 'stats', 'budget']))
            try: r = pg.evaluate(STEP, [R.random(), R.random(), R.random(), R.random() < .6])
            except Exception as e: errs.append('멈춤 ' + str(e)[:160]); r = ['?', '?']
            trail.append(r[1]); seen[r[1]] = seen.get(r[1], 0) + 1; total += 1
            if k % 4 == 0: pg.wait_for_timeout(15)
            # 장부를 바꾸는 몇 천분의 1초 동안은 화면이 아직 앞 장부를 들고 있다. 1초 안에 맞춰지지 않으면 문제로 본다
            try:
                for w in range(50):
                    o = pg.evaluate(CHECK)
                    if o is not None: break
                    pg.wait_for_timeout(20)
                else: o = ['화면과 저장소의 장부가 다름']
            except Exception as e: o = ['확인 중 ' + str(e)[:200]]
            if o or errs: bad.append((seed, k, trail[-6:], o + errs)); print('FAIL', *bad[-1], flush=True); break
        else:
            a = pg.evaluate("async()=>{closeSheets();await Store.flush();return [S.txs.length,S.accounts.length,Math.round(Store.totalKRWAt(U.today()).total)]}"); pg.reload(); pg.wait_for_selector('#view > *'); pg.wait_for_timeout(300); z = pg.evaluate("()=>[S.txs.length,S.accounts.length,Math.round(Store.totalKRWAt(U.today()).total)]")
            if a != z or errs: bad.append((seed, a, z, errs)); print('FAIL 다시 열면 달라짐', *bad[-1], flush=True)
        c.close()
    b.close()
print(f'{N}명이 {total:,}번 누름, 서로 다른 단추와 칸 {len(seen)}가지, 문제 {len(bad)}건'); print('  많이 누른 것:', ', '.join(f'{k} {v}' for k, v in sorted(seen.items(), key=lambda x: -x[1])[:25])); sys.exit(1 if bad else 0)
