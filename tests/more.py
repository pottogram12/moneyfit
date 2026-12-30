"""2.4.3 화면 테스트: 이체 수수료, 통장 이어서 등록, 시작 화면, 만기와 이율이 없거나 바뀌는 예금, 테마.
사용법: python3 tests/more.py <폴더>"""
import sys, os, json, threading, http.server, functools
from playwright.sync_api import sync_playwright
D=os.path.abspath(sys.argv[1] if len(sys.argv)>1 else '.')
H=functools.partial(type('H',(http.server.SimpleHTTPRequestHandler,),{'log_message':lambda *a:None}),directory=D); srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),H); threading.Thread(target=srv.serve_forever,daemon=True).start(); URL=f'http://localhost:{srv.server_port}/'
ok=bad=0; errs=[]
def check(n,v,x=None):
    global ok,bad
    if v: ok+=1
    else: bad+=1; print('실패',n,x,flush=True)
near=lambda a,b:abs(a-b)<1e-6
with sync_playwright() as pw:
    br=pw.chromium.launch(executable_path='/usr/bin/google-chrome')
    def ctx(day='2027-03-10',w=360,h=780):
        c=br.new_context(viewport={'width':w,'height':h},has_touch=True,is_mobile=True,service_workers='block',timezone_id='Asia/Seoul',locale='ko-KR'); p=c.new_page(); p.set_default_timeout(5000); p.on('pageerror',lambda e:errs.append(str(e)[:300]))
        p.clock.install(time=f'{day}T09:00:00+09:00'); p.goto(URL); p.wait_for_function("()=>window.S||typeof S!=='undefined'&&S"); p.wait_for_timeout(250); return c,p
    def setup(p,js): p.evaluate("()=>{Store.reset();S=Store.get();closeSheets();"+js+";S=Store.get();S.settings.backupSnooze='2099-01-01';boot()}"); p.wait_for_timeout(150)
    save=lambda p:(p.locator('.sheet').last.locator('[data-x="save"]').click(),p.wait_for_timeout(200))
    toast=lambda p:p.inner_text('#toast')
    bal=lambda p,n:p.evaluate("n=>{const a=S.accounts.find(x=>x.name===n);return Store.balances()[a.id].bal}",n)

    # ---- 이체 수수료
    c,p=ctx(); setup(p,"Store.setRate('USD',1400);window.d=Store.addAccount({name:'달러',currency:'USD',opening:1000}),window.k=Store.addAccount({name:'해외 주식',type:'invest',currency:'USD',opening:2000,openingBasis:1800}),window.w=Store.addAccount({name:'생활비',opening:1000000}),window.v=Store.addAccount({name:'국내 주식',type:'invest',opening:500000})")
    n=lambda:p.evaluate("()=>S.txs.length")
    def transfer(a,b,amt,fee,to=None):
        p.evaluate("()=>{closeSheets();home('cal');txForm({kind:'transfer'})}"); p.select_option('#f_acct',label=a); p.select_option('#f_to',label=b); p.fill('#f_amt',amt); 
        if to: p.fill('#f_toamt',to)
        p.fill('#f_fee',fee)
    transfer('달러 (USD)','해외 주식 (USD)','200.1296','0.2'); r=[p.inner_text('#f_label'),p.inner_text('#f_feeh'),p.inner_text('#f_feeu')]; check('매수 금액과 수수료를 앱이 더해 보여 줌',r[0]=='이체·매수 금액' and '$200.33 나가요' in r[1] and '달러에서' in r[1] and r[2]=='USD',r)
    save(p); r=p.evaluate("()=>{const [t,f]=[S.txs.find(x=>x.kind==='transfer'),S.txs.find(x=>x.feeOf)];return [S.txs.length,t.amount,f.kind,f.amount,f.categoryId,f.memo,f.feeOf===t.id,f.accountId===d.id,f.date===t.date]}"); check('이체 하나와 수수료 지출 하나로 적힘',r==[2,200.1296,'expense',.2,'c_fee','해외 주식 수수료',True,True,True],r)
    r=p.evaluate("()=>{const b=Store.balances(),f=Store.flow('2027-03-01','2027-03-31');return [b[d.id].bal,b[k.id].bal,b[k.id].basis,b[k.id].gain,f.expense,f.income]}"); check('원금에는 매수 금액만, 수수료는 지출로',near(r[0],799.6704) and near(r[1],2200.1296) and near(r[2],2000.1296) and near(r[3],200) and near(r[4],280) and r[5]==0,r)
    rows=p.locator('.tx').all_inner_texts(); check('날짜 아래에 이체와 수수료가 나란히',len(rows)==2 and '이체' in rows[0] and '해외 주식 수수료' in rows[1],rows)
    p.locator('.tx',has_text='수수료').click(); r=[p.inner_text('.sheet h2') if False else p.input_value('#f_amt'),p.input_value('#f_fee')]; check('수수료를 눌러도 그 이체가 열림',r==['200.1296','0.2'],r)
    p.fill('#f_fee','0.5'); p.fill('#f_date','2027-03-08'); p.fill('#f_memo','두 주'); save(p); r=p.evaluate("()=>{const f=S.txs.find(x=>x.feeOf);return [S.txs.length,f.amount,f.krw,f.date,f.memo]}"); check('고치면 수수료의 금액·날짜·메모도 함께',r==[2,.5,700,'2027-03-08','두 주 수수료'],r)
    p.evaluate("()=>openTx(S.txs.find(x=>x.kind==='transfer').id)"); p.fill('#f_fee',''); save(p); check('비우면 수수료 기록만 지워짐',p.evaluate("()=>[S.txs.length,S.txs[0].kind]")==[1,'transfer'])
    p.evaluate("()=>openTx(S.txs[0].id)"); p.fill('#f_fee','1'); save(p); p.evaluate("()=>openTx(S.txs.find(x=>x.kind==='transfer').id)"); p.click('[data-x="del"]'); p.click('[data-x="yes"]'); p.wait_for_timeout(200); check('이체를 지우면 수수료도 함께',n()==0,n())
    transfer('해외 주식 (USD)','달러 (USD)','500','0.7'); r=[p.inner_text('#f_label'),p.inner_text('#f_feeh')]; save(p); q=[bal(p,'달러'),bal(p,'해외 주식')]; check('팔 때는 받는 계좌에서 빠짐',r[0]=='이체·매도 금액' and '달러에 모두 $499.30 들어와요' in r[1] and near(q[0],1499.3) and near(q[1],1500),(r,q))
    transfer('생활비','해외 주식 (USD)','140000','500','100'); r=p.inner_text('#f_feeh'); save(p); q=[bal(p,'생활비'),bal(p,'해외 주식')]; check('통화가 달라도 보내는 돈으로 수수료',  '140,500원 나가요' in r and q==[859500,1600],(r,q))
    transfer('생활비','국내 주식','100000','300'); p.click('[data-x="more"]'); p.wait_for_timeout(200); r=[p.input_value('#f_fee'),p.input_value('#f_amt'),bal(p,'생활비')]; check('하나 더: 수수료 칸도 비워짐',r==['','',759200],r)
    p.click('#f_kind [data-k="expense"]'); check('지출에는 수수료 칸이 없음',p.locator('#f_feebox').is_hidden()); p.evaluate("()=>closeSheets()")
    p.evaluate("()=>{for(let i=0;i<4;i++){const t=Store.addTx({kind:'transfer',date:'2027-03-0'+(i+1),accountId:w.id,toAccountId:v.id,amount:1000,memo:'적립'});Store.setFee(t.id,10,w.id)}S=Store.get();txForm()}"); check('수수료는 자주 적는 이름에 나오지 않음','수수료' not in p.inner_text('#f_freq')); p.evaluate("()=>closeSheets()")
    r=p.evaluate("()=>{const t=Store.addTx({kind:'transfer',date:'2027-03-09',accountId:w.id,toAccountId:v.id,amount:54321,memo:'매수'});Store.setFee(t.id,9,w.id);S=Store.get();const rows=[{on:true,date:'2027-03-09',dir:'out',amount:54330,from:'x',name:'증권',kind:'transfer'}];overlap(rows,{x:w.id});return [rows[0].dup,rows[0].on]}"); check('은행 내역에 합쳐 나온 금액도 이미 적은 기록으로 앎',r==[True,False],r)
    p.evaluate("()=>{S.txs.slice().forEach(t=>Store.removeTx(t.id));Store.addTx({kind:'valuation',accountId:v.id,amount:700000,date:'2027-03-10'});S=Store.get();render()}"); transfer('생활비','국내 주식','50000','100'); save(p); p.click('[data-x="y"]'); p.wait_for_timeout(200); r=[bal(p,'국내 주식'),bal(p,'생활비')]; check('평가금액에 들어 있다고 하면 수수료만 따로',r==[700000,949900],r)
    r=p.evaluate("async()=>{await Store.flush();const j=JSON.parse(Store.exportJSON());const d=Store.parseBackup(JSON.stringify(j));return d.txs.filter(t=>t.feeOf).length}"); check('백업에 수수료 연결이 남음',r==1,r)
    p.evaluate("()=>{Store.updateAccount(w.id,{});S.categories=S.categories.filter(x=>x.id!=='c_fee');const t=Store.addTx({kind:'transfer',accountId:w.id,toAccountId:v.id,amount:10});window.f=Store.setFee(t.id,1,w.id)}"); check('수수료 카테고리를 지웠으면 기타 지출로',p.evaluate("()=>f.categoryId")=='c_etc_e'); c.close()

    # ---- 처음 등록: 통장을 이어서 등록하고 첫 화면으로
    c,p=ctx(); p.click('[data-act="begin"]'); p.fill('#a_name','월급 통장'); p.fill('#a_bal','1000000'); save(p); r=p.inner_text('.sheet .sh h2'); q=p.inner_text('.sheet .body'); check('저장하면 또 다른 통장을 물어봄',r=='또 다른 통장을 등록할까요?' and '월급 통장' in q and '1,000,000원' in q and p.locator('.rec').count()==0,(r,q))
    p.click('[data-x="yes"]'); check('예: 등록 창이 다시',p.locator('#a_name').count()==1); p.click('[data-t="save"]'); p.fill('#a_name','주택청약종합저축'); p.fill('#a_bal','2400000'); save(p); check('예금·적금은 만기와 이자를 먼저',p.inner_text('.sheet:last-child .sh h2')=='만기와 이자')
    r=p.evaluate("()=>[...document.querySelectorAll('.sheet:last-child .seg .on')].map(x=>x.textContent)"); check('청약은 나눠서 넣음, 만기 없음으로 시작',r==['나눠서 넣음','없음','날짜 적기'],r); p.locator('.sheet').last.locator('[data-close]:visible',has_text='나중에').click(); check('나중에를 누르면 다시 물어봄',p.inner_text('.sheet .sh h2')=='또 다른 통장을 등록할까요?')
    p.click('[data-x="yes"]'); p.fill('#a_name','지갑'); save(p); p.click('[data-x="no"]'); p.wait_for_timeout(150); r=p.evaluate("()=>[S.accounts.length,Sheets.length,App.tab,App.pages.length]"); check('아니요: 첫 화면으로',r==[3,0,'cal',0] and '3개' in toast(p),(r,toast(p)))
    p.evaluate("()=>home('assets')"); p.click('[data-act="addAccount"]'); p.fill('#a_name','비상금'); save(p); check('그 뒤에 더하는 계좌는 묻지 않음',p.locator('.sheet').count()==0); p.go_back(); c.close()
    c,p=ctx(); p.click('[data-act="begin"]'); p.fill('#a_name','통장'); save(p); p.go_back(); p.wait_for_timeout(150); r=p.evaluate("()=>[S.accounts.length,Sheets.length,App.tab]"); check('묻는 창에서 뒤로 가도 첫 화면',r==[1,0,'cal'],r); c.close()

    # ---- 시작 화면
    c,p=ctx(); setup(p,"const a=Store.addAccount({name:'통장',opening:100000,openingDate:'2027-01-01'}),b=Store.addAccount({name:'증권',type:'invest'});for(let i=0;i<5;i++)Store.addTx({date:'2027-03-0'+(i%3+1),amount:1000,accountId:a.id,categoryId:'c_food',createdAt:Date.parse('2027-03-08T10:00:00+09:00')});const t=Store.addTx({kind:'transfer',date:'2027-03-03',amount:100,accountId:a.id,toAccountId:b.id,createdAt:Date.parse('2027-03-08T10:00:00+09:00')});Store.setFee(t.id,3,a.id)"); p.evaluate("()=>Store.flush()"); p.reload(); p.wait_for_timeout(500)
    r=p.inner_text('#view'); check('열면 날짜와 누적 기록부터',all(x in r for x in ('2027년','3월 10일 수요일','6건','3일','마지막 기록 이틀 전' if '이틀 전' in r else '마지막 기록 2일 전','시작하기','바로 기록')),r); check('금액은 보이지 않음','원' not in r.replace('기록','') ,r); check('아래 메뉴와 기록 단추는 숨김',p.locator('#tabbar').is_hidden() and p.locator('#fab').is_hidden())
    p.click('[data-act="page"][data-v="settings"]'); check('설정으로',p.inner_text('h1')=='설정'); p.go_back(); p.wait_for_timeout(150); check('설정에서 뒤로 가면 시작 화면',p.locator('.cover').count()==1); p.click('[data-act="enter"]'); check('시작하기: 달력',p.evaluate("()=>[App.tab,App.pages.length]")==['cal',0] and p.locator('#tabbar').is_visible())
    p.reload(); p.wait_for_timeout(400); p.click('[data-act="enterAdd"]'); check('바로 기록: 지출 창',p.locator('.rec').count()==1 and p.evaluate("()=>document.activeElement.id")=='f_amt'); p.keyboard.type('5000'); save(p); r=p.evaluate("()=>[S.txs.length,App.pages.length]"); check('적고 나면 달력',r==[8,0],r)
    p.goto(URL+'index.html#new'); p.reload(); p.wait_for_timeout(500); check('아이콘에서 지출 적기로 들어오면 건너뜀',p.locator('.rec').count()==1 and p.evaluate("()=>App.pages.length")==0); p.goto(URL); p.wait_for_timeout(500)
    def mode(v): p.evaluate(f"async()=>{{S.settings.hello={v};Store.save(true);await Store.flush()}}")
    seen=[]
    mode(1)
    for _ in range(2): p.reload(); p.wait_for_timeout(400); seen.append(p.locator('.cover').count())
    p.clock.set_system_time('2027-03-11T09:00:00+09:00'); p.reload(); p.wait_for_timeout(400); seen.append(p.locator('.cover').count()); mode(0); p.reload(); p.wait_for_timeout(400); seen.append(p.locator('.cover').count()); check('하루에 한 번, 보지 않기',seen==[1,0,1,0],seen)
    p.evaluate("()=>go('settings')"); p.select_option('[data-set="hello"]','2'); check('설정에서 바꾸기',p.evaluate("()=>S.settings.hello")==2)
    for w,h,fs in ((320,568,'xl'),(360,640,'xl'),(412,915,'m'),(800,1200,'m'),(740,360,'l')):
        p.set_viewport_size({'width':w,'height':h}); r=p.evaluate(f"()=>{{S.settings.fs='{fs}';App.pages=[{{name:'hello'}}];render();window.scrollTo(0,99999);const b=document.querySelector('[data-act=enterAdd]').getBoundingClientRect();return [document.documentElement.scrollWidth<=innerWidth,b.bottom<=innerHeight+1,document.querySelector('.cover').offsetHeight>=130]}}"); check(f'시작 화면 {w}x{h} {fs}',all(r),r)
    c.close()

    # ---- 만기가 없거나, 이율을 모르거나, 이율이 바뀌는 예금
    c,p=ctx(); setup(p,"window.a=Store.addAccount({name:'통장',opening:1000000}),window.t=Store.addAccount({name:'예금',type:'save',opening:10000000,openingDate:'2027-01-01'}),window.y=Store.addAccount({name:'주택청약종합저축',type:'save',opening:3000000,openingDate:'2020-01-01'})")
    p.evaluate("()=>{go('acct',{id:t.id});termForm(t.id)}"); save(p); r=p.evaluate("()=>S.accounts[1].term"); check('이율 없이도 저장됨',p.locator('.sheet').count()==0 and r['rate'] is None and r['end']=='2028-01-01' and r['auto'] is False,r); r=p.inner_text('#view'); check('이율이 없으면 만기일만',"2028년 1월 1일" in r and '만기에 받을 돈' not in r and 'NaN' not in r,r)
    p.evaluate("()=>termForm(t.id)"); p.click('#t_auto'); check('이율이 없으면 저절로 기록을 켤 수 없음','이율을 적어야' in toast(p) and p.get_attribute('#t_auto','aria-checked')=='false'); p.fill('#t_rate','3'); check('처음 적는 이율은 바뀐 날을 묻지 않음',p.locator('#t_chg').is_hidden()); r=p.inner_text('#t_sum'); check('적으면 만기 금액을 계산',"10,253,800원" in r,r); p.click('#t_auto'); save(p)
    p.evaluate("()=>termForm(t.id)"); p.fill('#t_rate','4'); check('이율을 바꾸면 언제부터인지 물음',p.locator('#t_chg').is_visible()); p.fill('#t_from','2027-07-02'); r=p.inner_text('#t_sum'); save(p); q=p.evaluate("()=>{const x=S.accounts[1].term,c=Term.calc(x,10000000);return [x.rate,x.rates,c.gross]}"); exp=10000000*(3*182+4*183)/365/100; check('바뀐 날 앞뒤로 나눠 계산',q[0]==4 and q[1]==[{'from':'2027-01-01','rate':3},{'from':'2027-07-02','rate':4}] and abs(q[2]-exp)<1,(q,exp)); 
    r=p.evaluate("()=>[Term.rateOn(S.accounts[1].term,'2027-03-10'),Term.rateOn(S.accounts[1].term,'2027-07-02')]"); check('그날의 이율',r==[3,4],r)
    p.evaluate("()=>termForm(t.id)"); p.fill('#t_rate','4.2'); p.click('[data-f="1"]'); save(p); r=p.evaluate("()=>S.accounts[1].term.rates.map(x=>x.rate)"); check('잘못 적은 이율은 그 자리에서 고침',r==[3,4.2],r); p.evaluate("()=>termForm(t.id)"); p.click('[data-r="1"]'); r=[p.input_value('#t_rate'),p.locator('#t_chg').is_hidden()]; save(p); q=p.evaluate("()=>[S.accounts[1].term.rate,S.accounts[1].term.rates]"); check('바뀐 기록 지우기',r==['3',True] and q[0]==3 and not q[1],(r,q))
    p.evaluate("()=>termForm(t.id)"); p.fill('#t_rate','5'); p.fill('#t_from','2026-12-31'); save(p); q=p.evaluate("()=>[S.accounts[1].term.rate,S.accounts[1].term.rates]"); check('시작한 날보다 앞서 바뀌었으면 처음부터 그 이율',q[0]==5 and not q[1],q)
    p.evaluate("()=>termForm(t.id)"); p.fill('#t_end','2026-01-01'); p.locator('.sheet').last.locator('[data-x="save"]').click(); check('만기일이 앞서면 막음','날짜를 확인' in toast(p) and p.locator('.sheet').count()==1); p.evaluate("()=>closeSheets()")
    p.evaluate("()=>{App.pages=[];go('acct',{id:y.id});termForm(y.id)}"); check('청약은 만기 없음이 먼저 골라짐',p.locator('#t_endbox').is_hidden() and p.locator('#t_tobox').is_hidden()); p.fill('#t_rate','3.1'); r=p.inner_text('#t_sum'); save(p); q=p.inner_text('#view'); check('만기 없는 통장: 1년 이자만 어림',"1년에 이자 약 78,680원" in r and '없음' in q and '연 3.1%' in q and '남음' not in q,(r,q))
    p.evaluate("()=>home('assets')"); r=p.inner_text('#view'); check('자산 목록에 만기 날짜 대신 이율','연 3.1%' in r and '전' not in r.split('주택청약종합저축')[1].split('3,000,000')[0],r); r=p.evaluate("()=>[Term.isDue(S.accounts[2],3000000),Term.plan(S.accounts[2],3000000)]"); check('만기가 됐다고 하지 않음',r==[False,None],r)
    p.evaluate("()=>{App.g='예금·적금';go('group',{g:'예금·적금'})}"); r=p.inner_text('#view'); check('모아 보기: 만기 있는 것만 다가오는 날에','다가오는 날' in r and '주택청약종합저축 만기' not in r and 'null' not in r,r)
    p.evaluate("()=>{App.pages=[];go('acct',{id:y.id})}"); p.click('[data-act="mature"]'); r=p.inner_text('.sheet'); check('해지 기록 창','해지' in r and '다시 맡기기' not in r,r); p.fill('#m_net','123000'); save(p); r=p.evaluate("()=>[Store.balances()[y.id].bal,Store.balances()[a.id].bal,S.accounts[2].archived,S.txs.map(x=>x.memo).sort()]"); check('해지: 이자는 수입, 돈은 통장으로',r==[0,4123000,True,['주택청약종합저축 이자','주택청약종합저축 해지']],r)
    p.evaluate("()=>{window.z=Store.addAccount({name:'적금',type:'save',opening:500000,openingDate:'2026-03-10'});Store.updateAccount(z.id,{term:Term.clean({mode:'saving',start:'2026-03-10',end:'2027-03-10',rate:null,tax:15.4,comp:'simple',monthly:0,auto:true,to:a.id})});S=Store.get();home('assets')}"); r=p.inner_text('#view'); p.evaluate("()=>autoMature()"); q=p.evaluate("()=>Store.balances()[z.id].bal"); check('이율을 모르는 만기는 저절로 옮기지 않고 알려 줌','적금 만기가 됐어요' in r and q==500000,(r[:200],q))
    p.click('[data-act="mature"]'); r=p.inner_text('.sheet'); p.fill('#m_net','9000'); p.click('[data-k="1"]'); p.fill('#m_rate',''); save(p); q=p.evaluate("()=>[S.accounts[3].term,Store.balances()[z.id].bal]"); check('이율 없이 다시 맡기기','은행에서 받은 이자를' in r and q[0]['start']=='2027-03-10' and q[0]['end']=='2028-03-10' and not q[0]['rate'] and q[1]==509000,(r,q))
    r=p.evaluate("()=>{const f=t=>JSON.stringify(Term.clean(t)),b={mode:'deposit',start:'2027-01-01',end:'2028-01-01',rate:3,tax:15.4,monthly:0};return [f({...b,rates:'x'}),f({...b,rates:[{from:'bad',rate:1}]}),f({...b,rate:-1}),f({...b,end:'2026-01-01'}),f({...b,start:null}),f({...b,rates:[{from:'2027-05-01',rate:4},{from:'2027-01-01',rate:3}]})]}"); check('이상한 만기 정보는 버림','rates' not in r[0] and 'rates' not in r[1] and r[2]==r[3]==r[4]=='null' and '"rate":4' in r[5],r)
    r=p.evaluate("()=>{const b={mode:'saving',start:'2027-01-15',end:'2028-01-15',rate:3.5,tax:15.4,comp:'simple',monthly:300000},same=Term.calc(b,0),two=Term.calc({...b,rates:[{from:'2027-01-15',rate:3.5},{from:'2027-06-01',rate:3.5}]},0);return [same.gross,two.gross,same.count]}"); check('같은 이율로 바뀌면 계산도 같음',abs(r[0]-r[1])<=1 and r[2]==12,r); c.close()

    # ---- 테마
    c,p=ctx(); setup(p,"const a=Store.addAccount({name:'통장',opening:100000});Store.addTx({amount:1000,accountId:a.id,categoryId:'c_food',memo:'김밥'})"); ids=p.evaluate("()=>ALL_THEMES.map(x=>x[0])"); check('테마 32가지, 번호가 겹치지 않음',len(ids)==len(set(ids))==32,len(ids)); miss=[]; low=[]
    p.on('response',lambda r:miss.append(r.url) if r.status>=400 else None)
    LUM="const L=s=>{const [r,g,b]=s.match(/[\\d.]+/g).map(Number).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return .2126*r+.7152*g+.0722*b},CR=(a,b)=>{const [x,y]=[L(a),L(b)].sort((m,n)=>n-m);return (x+.05)/(y+.05)},V=k=>{const e=document.createElement('i');e.style.color='var('+k+')';document.body.appendChild(e);const v=getComputedStyle(e).color;e.remove();return v}"
    for k in ids:
        r=p.evaluate("k=>{"+LUM+";S.settings.wood=k;home('cal');const h=getComputedStyle(document.querySelector('.top h1')).color,b=getComputedStyle(document.querySelector('#fab')),t=getComputedStyle(document.querySelector('.top')),ic=getComputedStyle(document.querySelector('.top .ib')).color;return [CR(h,t.backgroundColor),CR(b.color,b.backgroundColor),CR(V('--dim'),V('--tint')),CR(V('--ink'),V('--m1')),CR(V('--red'),'rgb(255,255,255)'),h===ic,document.querySelector('meta[name=theme-color]').content.length]}",k)
        if min(r[0],r[1],r[2])<4.5 or r[3]<6.5 or r[4]<5 or not r[5] or r[6]!=7: low.append((k,r))
        p.evaluate("()=>{App.pages=[{name:'hello'}];render()}"); p.wait_for_timeout(30)
    check('모든 테마에서 글씨가 읽힘',not low,low); p.wait_for_timeout(300); check('테마 그림이 모두 있음',not miss,miss)
    p.evaluate("()=>{home('cal');go('settings')}"); p.click('[data-act="wood"]'); check('테마 고르기: 세 묶음',p.locator('.sheet .thh').all_inner_texts()==['사진','단색','나무']); p.click('[data-w="p-moon"]'); r=p.evaluate("()=>[S.settings.wood,document.documentElement.dataset.wood]"); check('누르면 바로 바뀜',r==['p-moon']*2 and p.get_attribute('[data-w="p-moon"]','aria-pressed')=='true',r)
    r=p.evaluate("()=>{const g=k=>getComputedStyle(document.querySelector('[data-w=\"'+k+'\"] i')).backgroundImage;return [g('birch'),g('c-sky'),g('p-sea')]}"); check('사진 테마를 쓰는 중에도 견본은 제 무늬',['grain' in r[0],r[1],'t-sea' in r[2]]==[True,'none',True],r); p.evaluate("()=>closeSheets()")
    p.evaluate("()=>{S.settings.wood='없는것';render()}"); check('모르는 테마면 자작나무',p.evaluate("()=>document.documentElement.dataset.wood")=='birch')
    p.evaluate("()=>bookForm()"); p.click('[data-x="theme"]'); p.click('[data-w="c-plum"]'); p.go_back(); p.wait_for_timeout(120); r=[p.inner_text('#b_theme'),p.evaluate("()=>S.settings.wood")]; check('장부의 테마를 골라도 지금 장부는 그대로',r==['자두','없는것'],r); p.evaluate("()=>closeSheets()")
    r=p.evaluate("()=>getComputedStyle(document.querySelector('#tabbar button')).userSelect"); check('메뉴 글자가 선택되지 않음',r=='none',r); c.close()

    # ---- 설치한 앱: 테마 사진을 받아 두고 인터넷 없이도
    c=br.new_context(viewport={'width':360,'height':780},timezone_id='Asia/Seoul',locale='ko-KR'); p=c.new_page(); p.on('pageerror',lambda e:errs.append(str(e)[:300])); p.goto(URL); p.wait_for_timeout(1500); p.reload(); p.wait_for_timeout(6500); r=p.evaluate("async()=>{const k=await caches.keys();return [k.sort(),(await (await caches.open('moneyfit-pics-1')).keys()).length]}"); check('사진은 따로 모아 둠',len(r[0])==2 and r[1]==30,r)
    c.set_offline(True); p.reload(); p.wait_for_timeout(600); r=p.evaluate("async()=>(await Promise.all(['t-moon','h-moon','t-xmas'].map(n=>fetch('img/'+n+'.webp').then(r=>r.ok,()=>false))))"); check('인터넷이 없어도 테마 사진이 나옴',r==[True]*3,r); c.close(); br.close()
check('화면 오류 없음',not errs,errs[:3]); print(f'2.4.3 화면 {ok}개 통과, {bad}개 실패'); sys.exit(bool(bad))
