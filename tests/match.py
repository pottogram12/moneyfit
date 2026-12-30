"""이미 적은 기록 빼기 테스트: 한 달 거래를 지어내 일부만 장부에 적은 뒤 은행 표를 가져와, 놓친 것과 두 번 적힐 것을 센다.
사용법: python3 tests/match.py <폴더> [장부 수]"""
import sys,os,functools,http.server,threading
from playwright.sync_api import sync_playwright; from through import through
D=os.path.abspath(sys.argv[1]); N=int(sys.argv[2]) if len(sys.argv)>2 else 60; H=functools.partial(type('H',(http.server.SimpleHTTPRequestHandler,),{'log_message':lambda *a:None}),directory=D); s=http.server.ThreadingHTTPServer(('127.0.0.1',0),H); threading.Thread(target=s.serve_forever,daemon=True).start()
JS=r"""([seed,mode])=>{ let z=seed*7919+1; const R=()=>{z=(z*1103515245+12345)&0x7fffffff;return z/0x7fffffff}, pick=a=>a[Math.floor(R()*a.length)];
 Store.reset(); S=Store.get(); closeSheets(); const A=Store.addAccount({name:'카카오뱅크',opening:0}),B=Store.addAccount({name:'현금',opening:0}),C=Store.addAccount({name:'저축통장',opening:0});
 const shops=[['스타벅스별빛점','커피',[4500,5000]],['GS25구름점','편의점',[1500,3000,4500]],['김밥천국별빛점','점심',[7000,8000,9000]],['구름마트','장보기',[32000,18500]],['택시','택시',[9800,12400]],['쿠팡','쿠팡',[15900,29000]],['구름약국','약국',[4500,8000]]];
 const day=n=>U.addDays('2026-12-30',-n), truth=[]; for(let d=0;d<30;d++){const k=Math.floor(R()*5);for(let i=0;i<k;i++){const h=pick(shops);truth.push({date:day(d),time:`${String(8+i*3).padStart(2,'0')}:${String(Math.floor(R()*60)).padStart(2,'0')}`,name:h[0],word:h[1],amount:pick(h[2]),kind:'expense'})}} truth.push({date:day(20),time:'09:00',name:'구름상사',word:'월급',amount:2500000,kind:'income'}); truth.push({date:day(19),time:'09:00',name:'홍길동',word:'저축',amount:300000,kind:'transfer'});
 const W=Quick.learn([], 'expense', catList('expense')), cat=n=>{const g=R()<.9&&Quick.guess(n,'expense',catList('expense'),W);return g?g.id:'c_etc_e'}; const rate=[.3,.7,.95][seed%3]; let want=0,cash=0; truth.forEach(t=>{t.rec=R()<rate; if(!t.rec)return; const memo=R()<.5?t.word:R()<.7?t.name:''; const late=mode.late&&R()<.05; const other=mode.other&&R()<.08; Store.addTx({date:late?U.addDays(t.date,1)>'2026-12-30'?t.date:U.addDays(t.date,1):t.date,kind:t.kind,amount:t.amount,accountId:other?B.id:A.id,toAccountId:t.kind==='transfer'?C.id:null,categoryId:t.kind==='transfer'?null:t.kind==='income'?'i_salary':cat(t.name),memo})});
 if(mode.cash)for(let i=0;i<12;i++){const h=pick(shops);cash++;Store.addTx({date:day(Math.floor(R()*30)),kind:'expense',amount:pick(h[2]),accountId:B.id,categoryId:pick(['c_food','c_cafe','c_etc_e','c_life']),memo:pick(['떡볶이','용돈','간식',''])})}
 S=Store.get(); const T=[['카카오뱅크 거래내역'],['성명','홍길동'],['계좌번호','3333-00-0001234'],['거래일시','구분','거래금액','거래구분','내용']].concat(truth.slice().sort((a,b)=>a.date+a.time<b.date+b.time?1:-1).map(t=>[t.date.replace(/-/g,'.')+' '+t.time+':00',t.kind==='income'?'입금':'출금',(t.kind==='income'?'':'-')+U.comma(t.amount),'체크카드결제',t.name])).map(r=>r.join('\t')).join('\n');
 const list=Quick.any(T), P=prepare(list); if(list.length!==truth.length)return {bad:'len'}; const fr=list[0].from; if(P.acct[fr]!==A.id)return {bad:'acct'};
 // 날짜, 금액이 같은 것끼리는 서로 바꿔도 되므로 (날짜,금액,이름)별 개수로 비교
 const key=x=>x.date+x.amount+x.name, a={}; truth.forEach(t=>{const k=key(t);a[k]=a[k]||[0,0];if(!t.rec)a[k][0]++}); P.rows.forEach(r=>{if(r.on)a[key(r)][1]++}); let miss=0,twice=0; Object.values(a).forEach(([w,g])=>{if(g<w)miss+=w-g;if(g>w)twice+=g-w});
 return {n:truth.length,need:truth.filter(t=>!t.rec).length,miss,twice} }"""
with sync_playwright() as p:
    b=through(p.chromium.launch(executable_path='/usr/bin/google-chrome')); c=b.new_context(service_workers='block',timezone_id='Asia/Seoul',locale='ko-KR'); g=c.new_page(); g.clock.set_fixed_time('2026-12-30T12:00:00+09:00'); g.goto(f'http://localhost:{s.server_port}/'); g.wait_for_timeout(700)
    bad=0
    for nm,lim,m in (('은행 계좌 기록만',.004,{}),('현금 기록 12건 섞임',.01,{'cash':1}),('날짜를 하루 늦게 적음 5%',.02,{'late':1}),('다른 계좌로 적음 8%',.02,{'other':1}),('모두 섞임',.03,{'cash':1,'late':1,'other':1})):
        t={'n':0,'need':0,'miss':0,'twice':0}
        for i in range(N):
            r=g.evaluate(JS,[i,m]); assert 'bad' not in r,r
            for k in t: t[k]+=r[k]
        w=t['miss']+t['twice']; bad+=w>t['n']*lim; print(f"{nm}: 거래 {t['n']}건, 놓침 {t['miss']}건, 두 번 {t['twice']}건",flush=True)
    b.close()
print('통과' if not bad else '실패'); sys.exit(bad>0)
