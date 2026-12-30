"""2.3.3에서 고친 8가지. python3 tests/fixes.py <폴더>"""
import sys, os, json, threading, http.server, functools
from playwright.sync_api import sync_playwright; from through import through
D=os.path.abspath(sys.argv[1] if len(sys.argv)>1 else '.')
H=functools.partial(type('H',(http.server.SimpleHTTPRequestHandler,),{'log_message':lambda *a:None}),directory=D); srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),H); threading.Thread(target=srv.serve_forever,daemon=True).start()
ok=bad=0; errs=[]
def check(n,v,x=None):
    global ok,bad
    if v: ok+=1
    else: bad+=1; print('실패',n,x)
AC="const a=Store.addAccount({name:'통장',opening:1000000})"
CELL="()=>[...document.querySelectorAll('.day .num')].filter(e=>e.textContent).map(e=>{const r=document.createRange();r.selectNodeContents(e);const a=r.getBoundingClientRect(),b=e.closest('.day').getBoundingClientRect();return [e.textContent,+(b.width-a.width).toFixed(1),+parseFloat(getComputedStyle(e).fontSize).toFixed(1)]})"
with sync_playwright() as pw:
    b=through(pw.chromium.launch(executable_path='/usr/bin/google-chrome'))
    def ctx(day,w=360,h=780):
        c=b.new_context(viewport={'width':w,'height':h},has_touch=True,is_mobile=True,service_workers='block',timezone_id='Asia/Seoul',locale='ko-KR'); c.route('**/accounts.google.com/**',lambda r:r.abort()); p=c.new_page(); p.set_default_timeout(6000); p.on('pageerror',lambda e:errs.append(str(e)[:300])); p.clock.set_fixed_time(f'{day}T12:00:00+09:00'); p.goto(f'http://localhost:{srv.server_port}/'); p.wait_for_timeout(700); return c,p
    def setup(p,js): p.evaluate('()=>{Store.reset();S=Store.get();closeSheets();'+js+';S=Store.get();boot()}'); p.wait_for_timeout(200)
    # 1 알림
    c,p=ctx('2027-02-05'); setup(p,AC+";S.settings.backupSnooze='2099-01-01';for(let i=0;i<9;i++)Store.addTx({date:'2027-02-05',accountId:a.id,amount:5000+i,categoryId:'c_food'})")
    for full in (0,1):
        p.evaluate("()=>window.scrollTo(0,0)"); p.click('#fab'); p.wait_for_timeout(200); p.fill('#f_amt','5000'); p.click('.sheet [data-x="save"]'); p.wait_for_function("()=>!document.querySelector('#toast').hidden&&!document.querySelector('.sheet')"); p.evaluate("()=>window.scrollTo(0,99999)")
        r=p.evaluate("()=>{const e=document.querySelector('#fab'),b=e.getBoundingClientRect(),t=document.querySelector('#toast').getBoundingClientRect();return [document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)===e,t.bottom<b.top||t.top>b.bottom,t.left>=0&&t.right<=innerWidth,t.top>=0]}"); check('1 저장 알림이 떠 있어도 기록 단추가 눌림',all(r),r)
    p.evaluate("()=>{home('cal');toast('이 계좌의 기록이 모두 지워지고 되돌릴 수 없으니 백업부터 해 주세요. 두 줄이 되는 긴 알림이에요')}"); r=p.evaluate("()=>{const t=document.querySelector('#toast').getBoundingClientRect(),o=[];document.querySelectorAll('.top button').forEach(e=>{const b=e.getBoundingClientRect(),x=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);if(!e.contains(x))o.push(e.outerHTML.slice(0,60))});return [o,t.left>=0&&t.right<=innerWidth]}"); check('1 긴 알림도 위쪽 단추를 막지 않음',r==[[],True],r)
    # 4 금액 칸 커서
    p.evaluate("()=>{home('cal');txForm()}"); p.wait_for_timeout(200); p.focus('#f_amt'); f=[]
    for k in ('income','transfer','expense'): p.click(f'#f_kind [data-k="{k}"]'); f.append(p.evaluate("()=>document.activeElement.id"))
    p.keyboard.type('1200'); p.click('#f_kind [data-k="income"]'); p.focus('#f_amt'); p.keyboard.type('0'); f.append(p.input_value('#f_amt')); check('4 종류를 바꿔도 금액 칸에 커서가 남음',f==['f_amt']*3+['12,000'],f)
    p.evaluate("()=>{closeSheets();openTx(S.txs[0].id)}"); p.wait_for_timeout(200); p.click('#f_kind [data-k="income"]'); check('4 고칠 때는 자판을 억지로 올리지 않음',p.evaluate("()=>document.activeElement.id")!='f_amt'); c.close()
    # 2, 3 달력 금액
    big=[9500,134000,999900,1000000,2116000,9999999,12350000,99995000,123400000,2350000000,900,88888]
    for w in (320,360,390,412,768):
        c,p=ctx('2027-03-31',w); setup(p,AC+";"+json.dumps(big)+".forEach((n,i)=>Store.addTx({date:'2027-03-'+U.pad(i+1),accountId:a.id,amount:n,categoryId:'c_food'}))"); size={}
        for fs in ('m','l','xl'):
            p.evaluate("f=>{S.settings.fs=f;home('cal')}",fs); p.wait_for_timeout(120); r=p.evaluate(CELL); size[fs]={x[0]:x[2] for x in r}; check(f'2 {w} {fs} 달력 금액이 칸 안에 들어감',len(r)==len(big) and all(x[1]>=4.4 for x in r),r); check(f'2 {w} {fs} 옆으로 밀리지 않음',p.evaluate("()=>document.documentElement.scrollWidth<=innerWidth"))
            if w==360 and fs=='m': check('2 백만 원부터 소수점을 뺌',[x[0] for x in r]==['9,500','13.4만','100만','100만','212만','1000만','1235만','1억','1.2억','23.5억','900','8.9만'],r)
        if w>=360: check(f'3 {w} 글자를 키우면 달력 금액도 커짐',size['xl']['9,500']>=size['m']['9,500']+(1.5 if w<390 else 2.5) and size['xl']['212만']>size['m']['212만']+1.5 and size['xl']['13만']>size['m']['13.4만']+1.8,size)
        c.close()
    # 5 환급
    c,p=ctx('2027-04-20'); setup(p,AC+";Store.addTx({date:'2027-03-11',accountId:a.id,amount:60000,categoryId:'c_trans',memo:'교통카드'});Store.addTx({date:'2027-04-12',kind:'refund',refMonth:'2027-03',accountId:a.id,amount:15000,categoryId:'c_trans',memo:'교통비 환급'});Store.addTx({date:'2027-04-18',accountId:a.id,amount:90000,categoryId:'c_food',memo:'회식'});Store.addTx({date:'2027-04-19',accountId:a.id,amount:4500,categoryId:'c_cafe',memo:'커피'})")
    back=lambda: (p.evaluate("()=>{closeSheets();txForm({date:'2027-04-20'})}"),p.wait_for_timeout(200),p.click('#f_kind [data-k="income"]'),p.focus('#f_amt'),p.keyboard.type('45000'),p.click('#f_cats [data-c="__back"]'))
    back(); r=[p.input_value('#f_bm'),p.locator('#f_bx option').all_inner_texts()]; check('5 환급은 이번 달부터, 지난번 교통비를 따라가지 않음',r[0]=='2027-04' and r[1]==['돌려받은 지출 고르기','4.18 회식 90,000원','3.11 교통카드 60,000원'],r)
    r=p.evaluate("()=>{const a=document.querySelector('#f_backbox').getBoundingClientRect(),f=document.querySelector('.sheet .foot .btn').getBoundingClientRect();return a.top>=0&&a.bottom<=f.top}"); check('5 환급을 고르면 어느 달에서 빠지는지 바로 보임',r)
    p.select_option('#f_bx',index=1); r=[p.input_value('#f_bm'),p.input_value('#f_bc'),'4월 식비 지출이 줄어요' in p.inner_text('#f_backbox')]; check('5 지출을 고르면 달과 카테고리가 따라옴',r==['2027-04','c_food',True],r)
    p.click('.sheet [data-x="save"]'); p.wait_for_timeout(300); r=p.evaluate("()=>[Store.flow('2027-04-01','2027-04-30').byCat.c_food,Store.flow('2027-03-01','2027-03-31').byCat.c_trans,Object.values(Store.balances())[0].bal]"); check('5 나눠 낸 밥값이 그 달 식비에서 빠짐',r==[45000,45000,1000000-60000+15000-90000-4500+45000],r)
    back(); p.select_option('#f_bx',index=2); r=[p.input_value('#f_bm'),p.input_value('#f_bc')]; p.select_option('#f_bc','c_cafe'); r+=[p.input_value('#f_bx'),p.input_value('#f_bm'),p.input_value('#f_bc')]; check('5 고른 뒤 직접 바꿀 수 있음',r[:3]==['2027-03','c_trans',''] and r[3:]==['2027-03','c_cafe'],r)
    back(); p.fill('#f_memo','교통비 환급'); r=[p.input_value('#f_bm'),p.input_value('#f_bc')]; check('5 같은 메모의 환급은 지난번처럼(지난달 교통비)',r==['2027-03','c_trans'],r)
    p.evaluate("()=>{closeSheets();openTx(S.txs.find(t=>t.memo==='교통비 환급').id)}"); p.wait_for_timeout(200); r=[p.input_value('#f_bm'),p.input_value('#f_bc')]; p.click('.sheet [data-x="save"]'); p.wait_for_timeout(200); r+=p.evaluate("()=>{const t=S.txs.find(t=>t.memo==='교통비 환급');return [t.refMonth,t.categoryId,t.kind]}"); check('5 적어 둔 환급은 다시 열어 저장해도 그대로',r==['2027-03','c_trans','2027-03','c_trans','refund'],r); c.close()
    # 6 기록 찾기
    c,p=ctx('2031-07-01'); setup(p,AC+";for(let y=2027;y<=2031;y++)for(let i=0;i<150;i++){const d=U.addDays(y+'-01-05',i);Store.addTx({date:d,accountId:a.id,amount:10000+i,categoryId:'c_food',memo:'이마트'})}Store.addTx({date:'2030-06-15',accountId:a.id,amount:50000,categoryId:'c_etc',memo:'친구 축의금'});Store.addTx({date:'2031-06-02',accountId:a.id,amount:2030,categoryId:'c_etc',memo:'껌'})")
    p.evaluate("()=>{home('list')}"); p.click('[data-v="find"]'); cnt=lambda q:(p.fill('#find',q),p.locator('#found').inner_text().replace('\n',' '),p.locator('#found .tx').count())[1:]
    r=[cnt(q)[1] for q in ('2030년 6월 축의금','2030.6.15','6월 축의금','2030년6월 축의금','2029년 축의금','2030-06')]; check('6 날짜로 찾기',r[:5]==[1,1,1,1,0] and r[5]>=1,r)
    t,n=cnt('이마트'); check('6 모두 셈',"750건" in t and n==200,(t[:60],n)); m=[]
    while p.locator('[data-act="findMore"]').count(): p.click('[data-act="findMore"]'); m.append(p.locator('#found .tx').count())
    check('6 더 보기로 끝까지',m==[400,600,750],m)
    p.select_option('#findYear','2028'); r=p.evaluate("()=>[document.querySelectorAll('#found .tx').length,document.querySelector('#found .between b').innerText,[...document.querySelectorAll('#found h3')].every(h=>h.innerText.startsWith('2028년')),document.querySelector('#findYear').value]"); check('6 연도로 좁히기',r==[150,'150건',True,'2028'],r)
    n=cnt('축의금')[1]; r=[n,p.locator('#findYear').count(),p.evaluate("()=>App.findYear")]; check('6 다른 말을 찾으면 연도가 풀림',r==[1,0,''],r); r=[cnt('2030')[1],cnt('9999999')[0]]; check('6 금액도 그대로 찾음',r[0]==152 and '없어요' in r[1],r); c.close()
    # 7 밀린 고정 기록
    c,p=ctx('2030-01-20'); setup(p,AC+";Store.saveRule({kind:'expense',name:'월세',amount:500000,day:15,every:'month',accountId:a.id,categoryId:'c_home',on:true,lastRun:'2027-03-14'});const r=Store.get().recurring[0];r.lastRun='2027-03-14'"); p.wait_for_timeout(300)
    r=p.locator('.sheet').last.inner_text() if p.locator('.sheet').count() else ''; check('7 밀린 기록 안내에 연도','2027년 3월 15일부터' in r,r)
    p.evaluate("()=>closeSheets()")
    # 8 도움말
    p.evaluate("()=>go('help')"); check('8 도움말에 옛 버전 이야기가 없음','2.0에서' not in p.inner_text('#view') and '환급은 어떻게' in p.inner_text('#view')); c.close(); b.close()
check('화면 오류 없음',not errs,errs[:3]); print(f'{ok}/{ok+bad} 통과'); sys.exit(bad>0)
