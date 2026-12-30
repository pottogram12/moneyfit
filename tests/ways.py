"""2.4.4 화면 테스트: 계좌 종류마다 적는 방식, 카테고리를 고치면 예산과 다른 장부에 바로 나오는지.
사용법: python3 tests/ways.py <폴더>"""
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

    # 통장, 달러 통장, 페이, 예금, 주식, 달러 주식, 종목 주식, 채권, 집, 전세, 연금, 금, 카드, 대출
    ALL="""const A=o=>Store.addAccount({openingDate:'2027-01-01',...o});window.a={cash:A({name:'통장',opening:10000000}),usd:A({name:'달러 통장',currency:'USD',opening:5000}),point:A({name:'페이',type:'point',opening:10000}),save:A({name:'예금',type:'save',opening:1000000}),inv:A({name:'주식',type:'invest',opening:2000000}),us:A({name:'미국 주식',type:'invest',currency:'USD',opening:1000}),lot:A({name:'종목 주식',type:'invest',opening:1000000}),bond:A({name:'채권',type:'bond',opening:3000000}),home:A({name:'우리 집',type:'estate',opening:300000000}),rent:A({name:'전세',type:'estate',opening:100000000}),pen:A({name:'연금',type:'pension',opening:5000000}),gold:A({name:'금',type:'other',opening:1000000}),card:A({name:'카드',type:'debt',opening:-300000}),loan:A({name:'대출',type:'debt',opening:-10000000})};Store.updateAccount(a.rent.id,{est:{kind:'deposit',end:null,loans:[]}});window.sid=Store.addStock(a.lot.id,'별빛전자');Store.addTx({kind:'buy',accountId:a.lot.id,sid,qty:10,price:50000,fee:0,amount:500000,date:'2027-02-01'});Store.setRate('USD',1400)"""
    c,p=ctx(); setup(p,ALL)
    seg=lambda:p.locator('.sheet').last.locator('#f_kind button').all_inner_texts(); on=lambda:p.inner_text('.sheet:last-child #f_kind .on')
    def way(k,w=None): p.evaluate("([k,w])=>{closeSheets();txForm({accountId:a[k].id,way:w})}",[k,w]); p.wait_for_timeout(60)
    last=lambda n=1:p.evaluate("n=>S.txs.slice(-n).map(t=>({kind:t.kind,amount:t.amount,to:t.toAmount,from:(Object.entries(a).find(([k,x])=>x.id===t.accountId)||[])[0]||null,into:(Object.entries(a).find(([k,x])=>x.id===t.toAccountId)||[])[0]||null,cat:t.categoryId,memo:t.memo,asset:(Object.entries(a).find(([k,x])=>x.id===t.asset)||[])[0]||null,sid:!!t.sid,fee:!!t.feeOf}))",n)
    B=lambda k:p.evaluate("k=>{const b=Store.balances()[a[k].id];return [+b.bal.toFixed(2),+b.basis.toFixed(2),+(b.sold||0).toFixed(2)]}",k)
    month=lambda:p.evaluate("()=>{const f=Store.flow('2027-03-01','2027-03-31');return [f.income,f.expense]}")
    r={}
    for k in ('cash','point','save','inv','us','lot','bond','home','rent','pen','gold','card'): way(k); r[k]=' '.join(seg())
    want=dict(cash='지출 수입 이체',point='지출 적립 충전 이체',save='입금 출금 이자',inv='매수 매도 배당',us='매수 매도 배당',lot='매수 매도 배당 입금 출금',bond='매수 매도 이자',home='매수 매도 지출 수입',rent='보증금 반환 지출',pen='납입 수령',gold='구입 판매',card='지출 갚기 빌리기 환급'); check('계좌 종류마다 적는 방식이 다름',r==want,{k:(r[k],want[k]) for k in r if r[k]!=want[k]})
    # 예금
    way('save','in'); p.fill('#f_amt','200000'); lab=p.inner_text('#f_tol'); opt=p.input_value('#f_to')==p.evaluate('()=>a.cash.id'); save(p); check('예금 입금: 통장에서 이체',lab=='보낸 계좌' and opt and last()[0]=={**last()[0],'kind':'transfer','amount':200000,'from':'cash','into':'save'} and B('save')[0]==1200000 and month()==[0,0],last())
    way('save','out'); p.fill('#f_amt','50000'); check('예금 출금: 수수료와 카테고리 칸이 없음',p.locator('#f_feebox').is_hidden() and p.locator('#f_catbox').is_hidden()); save(p); check('예금 출금',B('save')[0]==1150000 and B('cash')[0]==9850000,(B('save'),B('cash')))
    way('save','interest'); p.fill('#f_amt','1234'); save(p); check('예금 이자: 수입, 이자·배당',last()[0]['cat']=='i_interest' and last()[0]['from']=='save' and month()==[1234,0],last())
    # 주식 (종목 없이)
    way('inv','in'); check('주식 매수: 금액 칸과 수수료 칸',p.get_attribute('#f_amt','placeholder')=='매수 금액' and p.inner_text('#f_tol')=='돈을 낸 통장' and p.inner_text('#f_feel')=='수수료' and p.get_attribute('#f_memo','placeholder')=='종목 이름'); p.fill('#f_amt','300000'); p.fill('#f_fee','450'); r=p.inner_text('#f_feeh'); p.fill('#f_memo','구름상사'); save(p); check('주식 매수: 원금은 구매 금액만, 수수료는 지출',B('inv')==[2300000,2300000,0] and '300,450원 나가요' in r and month()==[1234,450] and last()[0]['memo']=='구름상사 수수료',(B('inv'),r,last(2)))
    way('inv','sell'); check('주식 매도 창: 같은 머리, 이익과 손실',on()=='매도' and p.locator('#s_kind button').all_inner_texts()==['이익','손실'] and p.input_value('#s_to')==''); p.fill('#s_got','400000'); p.select_option('#s_to',label='통장'); p.fill('#s_amt','60000'); n0=B('cash')[0]; g=p.input_value('#s_now'); save(p); r=[B('inv'),B('cash')[0]-n0,month(),last(2)]; check('주식 매도: 판 돈은 통장으로, 이익은 투자수익으로',r[0][0]==1960000 and g=='1,960,000' and r[1]==400000 and r[2]==[1234,450] and [x['kind'] for x in r[3]]==['sell','transfer'] and B('inv')[2]==60000,(g,r))
    way('inv','sell'); p.click('#s_kind [data-k="0"]'); p.fill('#s_amt','10000'); save(p); check('판 돈을 계좌에 남기고 손실만 적기',last()[0]['kind']=='sell' and last()[0]['amount']==-10000 and B('inv')[2]==50000,(last(),B('inv')))
    way('inv','sell'); save(p); check('빈칸이면 저장하지 않음','금액을 적어 주세요' in toast(p)); p.fill('#s_got','1000'); save(p); check('계좌에 남기면 이익이나 손실은 꼭 적음','이익이나 손실' in toast(p))
    way('inv','dividend'); p.fill('#f_amt','7000'); p.fill('#f_memo','구름상사'); save(p); r=p.inner_text('.sheet:last-child h2'); p.click('.sheet:last-child [data-x="n"]'); p.wait_for_timeout(200); check('같은 날 평가금액을 적었으면 물어봄','이미 평가금액에' in r,r); check('주식 배당: 수입',month()==[8234,450] and last()[0]['from']=='inv',(month(),last(3)))
    way('inv','in'); r=p.inner_text('#f_freq'); check('자주 적는 이름은 이 계좌의 것만','구름상사' in r and '저축' not in r,r); p.locator('#f_freq button').first.click(); check('고르면 메모와 통장이 채워짐',p.input_value('#f_memo')=='구름상사' and p.input_value('#f_to')==p.evaluate('()=>a.cash.id'))
    # 통화가 다른 매수
    way('us','in'); r=[p.input_value('#f_to')==p.evaluate('()=>a.usd.id'),p.inner_text('#f_unit'),p.locator('#f_toamtbox').is_hidden()]; p.fill('#f_amt','100.25'); p.fill('#f_fee','0.1'); save(p); check('달러 주식은 달러 통장부터',r==[True,'USD',True] and B('us')[0]==1100.25 and B('usd')[0]==4899.65,(r,B('us'),B('usd')))
    way('us','in'); p.select_option('#f_to',label='통장'); r=[p.inner_text('#f_unit'),p.inner_text('#f_toamtl'),p.inner_text('#f_tounit'),p.inner_text('#f_feeu')]; p.fill('#f_amt','100'); ph=p.get_attribute('#f_toamt','placeholder'); p.fill('#f_toamt','141000'); p.fill('#f_fee','300'); t=p.inner_text('#f_feeh'); n0=B('cash')[0]; save(p); x=last(2)[0]; check('원화 통장으로 살 때: 큰 금액은 달러, 나간 원화는 따로',r==['USD','통장에서 나간 금액','원','원'] and ph=='약 140,000' and '141,300원 나가요' in t and x['amount']==141000 and x['to']==100 and n0-B('cash')[0]==141300 and B('us')[0]==1200.25,(r,ph,t,x))
    way('us','in'); p.select_option('#f_to',label='통장'); p.fill('#f_amt','10'); n0=B('cash')[0]; save(p); check('비워 두면 환율로 계산',n0-B('cash')[0]==14000 and B('us')[0]==1210.25)
    # 종목 주식
    way('lot'); check('종목 매수 창: 낸 돈은 예수금',on()=='매수' and p.input_value('#k_from')=='' and '이 계좌의 예수금' in p.inner_text('#k_from')); p.fill('#k_qty','2'); p.fill('#k_price','60000'); p.fill('#k_fee','100'); t1=p.inner_text('#k_sum'); p.select_option('#k_from',label='통장'); t2=p.inner_text('#k_sum'); n0=B('cash')[0]; L0=B('lot')[0]; save(p); x=last(2); check('통장에서 바로 사면 이체도 함께','예수금' in t1 and '통장에서 나간 돈도' in t2 and [y['kind'] for y in x]==['transfer','buy'] and n0-B('cash')[0]==120100 and p.evaluate("()=>{const b=Store.balances()[a.lot.id];return [b.h[sid].qty,b.bal-Store.worth(b)]}")==[12,500000],(t1,t2,x))
    way('lot','lotSell'); p.fill('#k_qty','2'); p.fill('#k_price','70000'); p.fill('#k_fee','200'); p.select_option('#k_to',label='통장'); t=p.inner_text('#k_sum'); n0=B('cash')[0]; save(p); x=last(2); check('팔아서 통장으로 받기','통장에 넣어요' in t and [y['kind'] for y in x]==['sell','transfer'] and B('cash')[0]-n0==139800 and p.evaluate("()=>{const b=Store.balances()[a.lot.id];return b.bal-Store.worth(b)}")==500000,(t,x))
    way('lot','in'); check('종목 계좌의 입금',p.get_attribute('#f_amt','placeholder')=='입금 금액'); p.click('.sheet:last-child #f_kind [data-k="buy"]'); p.wait_for_timeout(80); check('방식을 바꾸면 창이 바뀜 (하나만 열림)',on()=='매수' and p.locator('.sheet').count()==1 and p.locator('#k_qty').count()==1); p.click('.sheet:last-child #f_kind [data-k="dividend"]'); p.wait_for_timeout(80); p.fill('#k_amt','900'); save(p); check('종목 배당',last()[0]['sid'] and last()[0]['amount']==900,last())
    p.evaluate("()=>{window.e=Store.addAccount({name:'빈 종목',type:'invest'});Store.addStock(e.id,'없음');txForm({accountId:e.id,way:'lotSell'})}"); p.wait_for_timeout(60); check('팔 종목이 없으면 창 안에서 알려 줌','가지고 있는 종목이 없어요' in p.inner_text('.sheet') and p.locator('.sheet [data-x="save"]').count()==0); p.click('.sheet #f_kind [data-k="buy"]'); check('거기서 매수로 갈 수 있음',p.locator('#k_qty').is_visible())
    # 채권, 부동산, 연금, 기타
    way('bond','coupon'); lab=p.inner_text('#f_tol'); p.fill('#f_amt','30000'); n0=B('cash')[0]; b0=B('bond'); save(p); x=last()[0]; check('채권 이자: 통장의 수입, 관련 자산은 채권',lab=='돈을 받은 통장' and x=={**x,'kind':'income','from':'cash','asset':'bond','cat':'i_interest','memo':'채권 이자'} and B('cash')[0]-n0==30000 and B('bond')==b0,(lab,x))
    way('home','aout'); check('집에 든 지출: 카테고리가 보이고 관련 자산 칸은 없음',p.locator('#f_catbox').is_visible() and p.locator('#f_asset_box').is_hidden()); p.fill('#f_amt','180000'); p.fill('#f_memo','재산세'); save(p); x=last()[0]; check('집에 든 지출은 통장에서',x['kind']=='expense' and x['from']=='cash' and x['asset']=='home' and x['cat']=='c_insu' and B('home')[0]==300000000,x)
    way('home','ain'); p.fill('#f_amt','500000'); save(p); check('월세는 수입',last()[0]['kind']=='income' and last()[0]['asset']=='home')
    way('rent','sell'); check('전세는 반환, 이익 칸은 숨김',on()=='반환' and p.locator('#s_winbox').is_hidden() and p.get_attribute('#s_got','placeholder')=='돌려받은 금액'); p.fill('#s_got','100000000'); n0=B('cash')[0]; save(p); check('전세 보증금 돌려받기',B('cash')[0]-n0==100000000 and p.evaluate('()=>Store.account(a.rent.id).archived') and last()[0]['kind']=='transfer',last(2))
    way('pen','in'); p.fill('#f_amt','100000'); save(p); way('pen','out'); p.fill('#f_amt','40000'); save(p); check('연금 납입과 수령',B('pen')[0]==5060000); way('gold','in'); p.fill('#f_amt','10000'); save(p); check('기타 자산 구입',B('gold')[0]==1010000)
    # 카드, 대출, 페이
    m0=month(); way('card','expense'); p.fill('#f_amt','20000'); p.fill('#f_memo','점심'); save(p); way('card','in'); p.fill('#f_amt','100000'); save(p); check('카드: 지출은 빚이 늘고 갚으면 줄어듦',B('card')[0]==-220000 and month()[1]-m0[1]==20000,(B('card'),month()))
    way('loan','in'); check('대출 갚기: 수수료 대신 이자',p.inner_text('#f_feel')=='이자' and p.get_attribute('#f_amt','placeholder')=='갚은 금액'); p.fill('#f_amt','620000'); p.fill('#f_fee','35000'); t=p.inner_text('#f_feeh'); m0=month(); n0=B('cash')[0]; save(p); check('원금은 빚에서, 이자는 지출로','655,000원 나가요. 이자는 지출로' in t and B('loan')[0]==-9380000 and month()[1]-m0[1]==35000 and n0-B('cash')[0]==655000 and last()[0]['memo']=='대출 이자',(t,B('loan'),last(2)))
    way('loan','out'); p.fill('#f_amt','1000000'); m0=month(); save(p); check('더 빌리기: 수입이 아님',B('loan')[0]==-10380000 and month()==m0)
    way('card','refund'); check('카드 환급: 돈을 쓴 달에서 빼기',p.locator('#f_backbox').is_visible() and p.locator('#f_catbox').is_hidden()); p.fill('#f_amt','5000'); m0=month(); save(p); check('카드 환급은 지출에서 빠짐',last()[0]['kind']=='refund' and B('card')[0]==-215000 and m0[1]-month()[1]==5000,(last(),month()))
    way('point','in'); p.fill('#f_amt','30000'); save(p); way('point','income'); p.fill('#f_amt','150'); save(p); check('페이 충전과 적립',B('point')[0]==40150 and last()[0]['kind']=='income')
    # 목록에서 부르는 말
    p.evaluate("()=>{closeSheets();home('list')}"); t=p.inner_text('.list'); check('내역에서도 매수·갚음·충전으로 부름',all(x in t for x in ('매수','갚음','빌림','충전','입금','출금','납입','수령')),t[:400]); p.evaluate("()=>go('acct',{id:a.save.id})"); t=p.inner_text('.led'); check('통장 내역: 입금, 통장에서','입금' in t and '통장에서' in t,t)
    # 계좌 화면의 단추
    r={}
    for k in ('cash','save','inv','lot','bond','pen','gold','card'): p.evaluate("k=>{home('assets');go('acct',{id:a[k].id})}",k); r[k]=' '.join(p.locator('.acts button').all_inner_texts())
    check('계좌 화면의 단추',r==dict(cash='지출 수입 이체',save='입금 출금 이자',inv='매수 매도 배당',lot='매수 매도 배당',bond='매수 매도 이자',pen='납입 수령',gold='구입 판매',card='지출 갚기 빌리기'),r); p.evaluate("()=>{home('assets');go('acct',{id:a.inv.id})}"); p.click('.acts [data-v="sell"]'); check('단추를 누르면 그 방식으로',on()=='매도'); p.go_back(); p.wait_for_timeout(150); check('뒤로 가면 창만 닫힘',p.locator('.sheet').count()==0 and p.inner_text('h1')=='주식'); p.click('.htop [data-act="value"]'); check('평가금액 갱신은 금액 옆에','평가금액 갱신' in p.inner_text('.sheet')); p.evaluate("()=>closeSheets()")
    # 아래 '기록' 단추
    p.evaluate("()=>home('cal')"); p.click('#fab'); r=[seg(),p.locator('#f_acct option:checked').inner_text()]; check('기록 단추는 늘 지출·수입·이체로 열림',r[0]==['지출','수입','이체'] and on()=='지출',r); p.fill('#f_amt','12345'); p.fill('#f_memo','메모'); p.select_option('#f_acct',label='주식'); r=[seg(),p.input_value('#f_amt'),p.input_value('#f_memo')]; check('위에서 주식 계좌를 고르면 매수·매도·배당으로 바뀌고 적던 것은 그대로',r==[['매수','매도','배당'],'12,345','메모'],r); p.select_option('#f_acct',label='카드'); check('카드로 바꾸면 다시 지출·수입·이체',seg()==['지출','수입','이체'],seg()); p.select_option('#f_acct',label='종목 주식'); p.wait_for_timeout(80); check('종목 계좌를 고르면 종목 매수 창',p.locator('#k_qty').count()==1); p.select_option('#f_acct',label='통장'); p.wait_for_timeout(80); check('다시 통장',p.locator('#f_amt').count()==1 and p.locator('#f_acct option:checked').inner_text()=='통장' and p.locator('.sheet').count()==1); p.evaluate("()=>closeSheets()")
    p.click('#fab'); p.click('#f_kind [data-k="transfer"]'); p.select_option('#f_acct',label='통장'); r=[]
    for k in ('주식','대출','예금','채권'): p.select_option('#f_to',label=k); r.append((p.get_attribute('#f_amt','placeholder'),p.inner_text('#f_feel')))
    check('이체로 적어도 받는 계좌에 맞는 말',r==[('매수 금액','수수료'),('갚은 금액','이자'),('입금 금액','수수료'),('매수 금액','수수료')],r); p.evaluate("()=>closeSheets()")
    d0=p.evaluate("()=>S.txs.length"); p.evaluate("()=>openTx(S.txs.find(x=>x.kind==='transfer'&&x.toAccountId===a.loan.id).id)"); r=[seg(),p.input_value('#f_fee'),p.inner_text('#f_feel')]; p.fill('#f_fee','36000'); save(p); check('고칠 때는 지출·수입·이체로 두고 이자도 함께 고침',r==[['지출','수입','이체'],'35,000','이자'] and p.evaluate("()=>S.txs.find(x=>x.feeOf&&x.memo==='대출 이자').amount")==36000 and p.evaluate("()=>S.txs.length")==d0,r)
    r=p.evaluate("async()=>{const T=()=>[Math.round(Store.totalKRWAt(U.today()).total),S.txs.length];const a=T();await Store.flush();return a}"); p.reload(); p.wait_for_timeout(500); check('다시 열어도 그대로',p.evaluate("()=>[Math.round(Store.totalKRWAt(U.today()).total),S.txs.length]")==r,r); c.close()

    # ---- 통장이 없을 때, 생활비를 쓰던 예금
    c,p=ctx(); setup(p,"window.k=Store.addAccount({name:'증권',type:'invest',opening:100000});home('cal')"); p.click('#fab'); r=[seg(),p.locator('#f_to option').all_inner_texts()]; p.fill('#f_amt','5000'); save(p); check('통장을 등록하지 않아도 매수를 적음',r==[['매수','매도','배당'],['머니핏에 없는 계좌']] and p.evaluate("()=>[S.txs[0].kind,S.txs[0].amount,Store.balances()[k.id].bal,Store.balances()[k.id].gain]")==['move',5000,105000,0],r); c.close()
    c,p=ctx(); setup(p,"window.k=Store.addAccount({name:'파킹통장',type:'save',opening:100000});for(let i=0;i<3;i++)Store.addTx({accountId:k.id,amount:1000,categoryId:'c_food',memo:'김밥'})"); p.click('#fab'); check('생활비를 쓰던 예금 계좌에는 지출이 남아 있음',seg()==['입금','출금','이자','지출'] and on()=='지출',(seg(),on())); c.close()

    # ---- 카테고리 → 예산
    c,p=ctx(); setup(p,"window.k=Store.addAccount({name:'통장',opening:100000});for(let i=0;i<9;i++)Store.addTx({accountId:k.id,amount:1000,categoryId:'c_cafe'})"); names=lambda:p.evaluate("()=>S.categories.filter(c=>c.type==='expense').map(c=>c.name)")
    p.evaluate("()=>go('cats')"); p.locator('[data-act="cat"]',has_text='카페').click(); p.fill('#c_name','카페/음료'); save(p); p.click('[data-act="catNew"][data-v="expense"]'); p.fill('#c_name','간식'); save(p); t=toast(p); n=names(); check('새 카테고리는 비슷한 것 바로 아래에',n[:3]==['식비','카페/음료','간식'] and '카페·음료 아래에 넣었어요' in t,(n[:4],t))
    p.evaluate("()=>home('budget')"); t=p.inner_text('#view'); check('예산 화면에 바로 나옴','간식' in t and '카페·음료' in t and '카페·간식' not in t,t[-400:]); p.locator('.chip',has_text='간식').click(); p.wait_for_timeout(100); r=[p.evaluate("()=>document.activeElement.id.slice(0,2)"),p.locator('.sheet label').all_inner_texts()[1:4]]; check('누르면 예산 창에서 그 칸으로',r==['b_',['식비','카페·음료','간식']],r)
    p.keyboard.type('30000'); p.click('[data-x="new"]'); p.fill('#c_name','빵'); save(p); r=[p.locator('.sheet').count(),p.locator('.sheet label').all_inner_texts()[1:5],p.locator('#b_list input').nth(2).input_value()]; check('예산 창에서 만든 카테고리도 바로, 적던 금액은 그대로',r==[1,['식비','카페·음료','간식','빵'],'30,000'],r); save(p); t=p.inner_text('#view'); check('정한 예산이 화면에','간식' in t and '30,000원 남음' in t,t[:500])
    p.evaluate("()=>txForm()"); r=[x for x in p.locator('#f_cats button span:last-child').all_inner_texts()]; check('기록 창에서도 새 카테고리가 앞쪽에',r[:3]==['카페·음료','간식','빵'],r); p.evaluate("()=>{closeSheets();go('cats')}"); p.locator('[data-act="cat"]',has_text='빵').click(); p.click('[data-x="del"]'); p.click('[data-x="yes"]'); p.wait_for_timeout(150); p.evaluate("()=>{home('budget')}"); check('지우면 예산에서도 사라짐','빵' not in p.inner_text('#view'))
    # 예전 버전에서 맨 끝에 붙어 있던 것
    r=p.evaluate("async()=>{S.categories=S.categories.filter(c=>c.name!=='간식');S.categories.push({id:'c_old1234567',type:'expense',name:'간식',ic:'cookie'});S.settings.catSet=false;Store.save(true);await Store.flush();return 1}"); p.reload(); p.wait_for_timeout(500); check('맨 끝에 붙어 있던 카테고리를 한 번 제자리로',names()[:3]==['식비','카페/음료','간식'],names()); p.evaluate("()=>{const i=S.categories.findIndex(c=>c.name==='간식'),x=S.categories.splice(i,1)[0];S.categories.push(x);Store.save(true);return Store.flush()}"); p.reload(); p.wait_for_timeout(400); check('두 번은 옮기지 않음',names()[-1]=='간식'); c.close()
    # 여러 장부
    c,p=ctx(); setup(p,"window.k=Store.addAccount({name:'통장',opening:100000})"); p.evaluate("async()=>{await Store.createBook({name:'개인 통합',first:'생활',categories:S.categories});await Store.createBook({name:'가게',categories:kindCats('biz' in BOOK_KINDS?'biz':Object.keys(BOOK_KINDS).find(k=>BOOK_KINDS[k].cats))});await openBook('main')}"); p.wait_for_timeout(500); p.evaluate("()=>go('cats')"); check('카테고리 화면에 장부 이름이 나옴','생활' in p.inner_text('.bar1'),p.inner_text('.bar1'))
    p.locator('[data-act="cat"]',has_text='카페').click(); t=p.inner_text('.sheet .set'); check('함께 바꿀 장부를 보여 줌: 카테고리가 다른 가게 장부는 뺌','개인 통합' in t and '가게' not in t,t); p.fill('#c_name','카페/음료'); save(p); p.click('[data-act="catNew"][data-v="expense"]'); p.fill('#c_name','간식'); save(p); p.click('[data-act="catNew"][data-v="expense"]'); p.fill('#c_name','비밀'); p.click('#c_share'); save(p); p.wait_for_timeout(200)
    p.evaluate("async()=>{await Store.flush();await openBook(Store.bookList().find(b=>b.name==='개인 통합').id)}"); p.wait_for_timeout(500); n=names(); p.evaluate("()=>{home('budget');budgetForm()}"); r=p.locator('.sheet label').all_inner_texts()[1:4]; check('다른 장부의 예산에도 바로 나옴',n[:3]==['식비','카페/음료','간식'] and '비밀' not in n and r==['식비','카페·음료','간식'],(n,r)); p.evaluate("async()=>{closeSheets();await openBook(Store.bookList().find(b=>b.name==='가게').id)}"); p.wait_for_timeout(400); check('가게 장부는 그대로','간식' not in names(),names()); c.close()

    # ---- 화면을 넘치지 않는지 (가장 작은 폭, 아주 큰 글자)
    r=[]
    for fs in ('m','xl'):
        c,p=ctx(w=320,h=640); setup(p,ALL+";S.settings.fs='"+fs+"'")
        for k in ('cash','point','save','inv','us','lot','bond','home','rent','pen','gold','card'):
            for i in range(p.evaluate("k=>waysOf(a[k],true).length",k)):
                p.evaluate("([k,i])=>{closeSheets();txForm({accountId:a[k].id,way:waysOf(a[k],true)[i].k})}",[k,i]); o=p.evaluate("()=>{const W=innerWidth,b=document.querySelector('.sheet:last-child');return [...b.querySelectorAll('button,select,label,input:not([type=date]),p,h1,b')].filter(e=>e.offsetParent&&!e.closest('.freq')&&(e.getBoundingClientRect().right>W+1||(e.tagName==='BUTTON'&&e.scrollWidth>e.clientWidth+1))).map(e=>(e.id||e.textContent).slice(0,20))}"); r+=[(fs,k,i,x) for x in o]
            p.evaluate("k=>{closeSheets();home('assets');go('acct',{id:a[k].id})}",k); w=p.evaluate("()=>document.documentElement.scrollWidth-innerWidth"); r+=[(fs,k,'화면',w)] if w>0 else []
        c.close()
    check('320픽셀, 아주 큰 글자에서도 넘치지 않음',r==[],r[:8])
    br.close()
check('화면 오류 없음',not errs,errs[:3]); print(f'2.4.4 화면 {ok}개 통과, {bad}개 실패'); sys.exit(bool(bad))
