// 앱의 실제 util.js/store.js/app.js 를 그대로 불러 100명 x 10년을 돌리고, 별도 정수 장부와 대조한다.
const fs=require('fs'),vm=require('vm');
const path=require('path');const D=path.join(process.env.APP||path.join(__dirname,'..'),'js')+'/';const OUT=process.env.OUT||path.join(require('os').tmpdir(),'moneyfit-sim');fs.mkdirSync(OUT,{recursive:true});process.env.TZ='Asia/Seoul';
const [,, a0,a1]=process.argv; const START='2027-01-01', END='2036-12-31';
const src=['lang','util','holiday','term','quick','store','icons','charts','xlsx','gdrive','app','forms','assets','ways','mile'].map(f=>fs.readFileSync(D+f+'.js','utf8')).join('\n;\n')+'\n;Store.load(); S=Store.get();'
 +'\n;globalThis.X={U,Store,App,XLSX,PAGES,TABS,periodRange,buildExportRows,autoMature,setS:()=>{S=Store.get()}};';
const script=new vm.Script(src);
function rng(seed){let s=seed>>>0;return()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const DAY=864e5; const toMs=d=>Date.parse(d+'T00:00:00Z'); const addD=(d,n)=>new Date(toMs(d)+n*DAY).toISOString().slice(0,10);
const DAYS=[];for(let d=START;d<=END;d=addD(d,1))DAYS.push(d);
const mEnd=m=>{const [y,mm]=m.split('-').map(Number);return new Date(Date.UTC(y,mm,0)).toISOString().slice(0,10)};
const P=[ // 생활 패턴 10종
 {n:'기록을 거의 안 함',tx:.35,inc:1.2e6,miss:.4},
 {n:'대학생',tx:2.2,inc:9e5,refund:1},
 {n:'직장인·카드 위주',tx:3,inc:3.2e6,card:.7,refund:1},
 {n:'프리랜서(수입 불규칙)',tx:2.5,inc:2.8e6,irr:1},
 {n:'가족 가계부',tx:6,inc:5.5e6,card:.6,refund:1},
 {n:'국내주식 투자',tx:2.5,inc:3.5e6,kr:1,val:14},
 {n:'미국주식 투자',tx:2.5,inc:3e6,us:1,val:14,refund:1},
 {n:'여행·외화 사용',tx:3,inc:3.3e6,jp:1,us:1,val:30,card:.4},
 {n:'월급날 25일 기준',tx:2.8,inc:3e6,sd:25,us:1,val:30},
 {n:'모든 것을 기록',tx:11,inc:4.5e6,card:.5,us:1,kr:1,jp:1,val:7,refund:1}];
const CAT=[['c_food',.36,[3500,28000]],['c_cafe',.2,[1500,9000]],['c_trans',.14,[1400,18000]],['c_life',.09,[2000,40000]],['c_shop',.06,[9000,120000]],['c_fun',.05,[8000,60000]],['c_health',.04,[3000,50000]],['c_edu',.02,[10000,90000]],['c_gift',.02,[20000,100000]],['c_etc_e',.02,[1000,50000]]];
const MEMO=['점심','저녁','편의점','카페','장보기','택시','','','','친구랑','배달','약속 (강남)'];

function runUser(idx){
 const p=P[idx%10],R=rng(1000+idx*7919); const ri=(a,b)=>a+Math.floor(R()*(b-a+1)), pick=a=>a[ri(0,a.length-1)];
 let nowMs=toMs(START)-9*36e5+8*36e5; const mem={};
 class FD extends Date{constructor(...a){a.length?super(...a):super(nowMs)}static now(){return nowMs}}
 const el={setAttribute(){},dataset:{},style:{},addEventListener(){},classList:{toggle(){},add(){},remove(){}}};
 const ctx={localStorage:{getItem:k=>k in mem?mem[k]:null,setItem:(k,v)=>{mem[k]=v}},alert(){},setTimeout(){return 0},clearTimeout(){},console,Intl,document:{addEventListener(){},querySelector:()=>el,querySelectorAll:()=>[],documentElement:el,body:el},window:{addEventListener(){}},navigator:{},history:{pushState(){}},location:{href:''},fetch:()=>Promise.reject(),setInterval(){},Blob,TextEncoder,URL};
 vm.createContext(ctx); vm.runInContext('0',ctx); ctx.Date=FD; script.runInContext(ctx);
 let {U,Store,App,PAGES,TABS,buildExportRows,periodRange,autoMature,setS}=ctx.X;
 // ---- 정답 장부: 최소 화폐단위 정수 ----
 const dec={KRW:0,USD:2,JPY:0}; const mu=(v,c)=>Math.round(v*10**dec[c]);
 const acc={},ev=[];let seq=0; const rateLog={KRW:[],USD:[],JPY:[]};
 const rateNow={KRW:1};
 const mkAcc=(name,type,cur,opening,date)=>{const a=Store.addAccount({name,type,currency:cur,opening,openingBasis:null,bank:'',include:true});acc[a.id]={id:a.id,cur,type,opening:mu(opening,cur),date,name};return a.id};
 const setR=(c,v,d)=>{const per=c==='JPY'?100:1;const perUnit=v/per;if(Math.abs(perUnit-Store.rate(c))>1e-9){Store.setRate(c,perUnit);const L=rateLog[c];if(L.length&&L[L.length-1][0]===d)L[L.length-1][1]=perUnit;else L.push([d,perUnit]);rateNow[c]=perUnit;}};
 const add=(o)=>{nowMs+=ri(5e3,6e5);const cur=acc[o.accountId].cur;const pl={date:o.date,kind:o.kind,amount:o.amount,currency:cur,rate:Store.rate(cur)||1,accountId:o.accountId,memo:o.memo||'',categoryId:['expense','income','refund'].includes(o.kind)?o.categoryId:null,refMonth:o.refMonth||null,toAccountId:o.toAccountId||null,toAmount:o.toAmount??null};
  const t=Store.addTx(pl);
  const e={id:t.id,s:seq++,d:o.date,k:o.kind,a:o.accountId,to:pl.toAccountId,m:mu(o.amount,cur),tm:pl.toAccountId?mu(pl.toAmount??o.amount,acc[pl.toAccountId].cur):0,r:pl.rate,c:pl.categoryId,rm:o.refMonth};ev.push(e);return e};
 const fee=(e,amt)=>{const f=Store.setFee(e.id,amt,e.a,'주식');ev.push({id:f.id,s:seq++,d:e.d,k:'expense',a:e.a,to:null,m:mu(amt,acc[e.a].cur),tm:0,r:f.rate,c:'c_fee',up:e.id});act('이체 수수료')};
 // 계좌
 const main=mkAcc('주거래 통장','cash','KRW',ri(1,60)*1e5,START), cash=mkAcc('현금','cash','KRW',ri(1,30)*1e4,START), save=mkAcc('적금','save','KRW',ri(0,80)*1e5,START);
 const card=p.card?mkAcc('신용카드','debt','KRW',0,START):null; let kr=null,us=null,jp=null,cma=null; let usd=ri(1300,1450),jpy=ri(880,960);
 const H={}; // 실제 시세
 if(p.kr){const o=ri(5,300)*1e5;kr=mkAcc('국내주식','invest','KRW',idx%20>=10?0:o,START);H[kr]=o}      // 절반은 잔액을 비워 두고 등록한다 (1-1)
 if(p.us){setR('USD',usd,START);const o=ri(5,150)*1e4/100;us=mkAcc('해외주식','invest','USD',o,START);H[us]=o}
 if(p.jp){setR('JPY',jpy,START);jp=mkAcc('엔화 지갑','point','JPY',ri(1,9)*1e4,START)}
 if(p.sd){Store.get().settings.monthStartDay=p.sd}
 const budget=Math.round(p.inc*.6/1e4)*1e4;Store.get().settings.budgetTotal=budget;Store.save(true);
 // 고정 지출·수입 규칙 (1-4). 정답 날짜는 여기서 따로 계산한다
 const RU=[];const rule=(name,amount,freq,day,o={})=>{Store.saveRule({name,kind:'expense',amount,accountId:main,toAccountId:null,categoryId:'c_home',freq,day,weekday:o.wd??0,month:o.mo??1,start:START,...o.x});const r=Store.get().recurring.slice(-1)[0];RU.push({r,name,amount,freq,day,wd:o.wd,mo:o.mo,on:true,from:START,done:addD(START,-1),k:(o.x||{}).kind||'expense',c:'c_home',to:(o.x||{}).toAccountId})};
 rule('월세/관리비',ri(30,60)*1e4,'month',5);rule('통신비',ri(25,70)*1e3,'month',30);rule('구독료',14900,'month',31);if(p.tx>=6)rule('학원비',ri(3,9)*1e4,'week',0,{wd:ri(0,6)});rule('자동차 보험',ri(30,90)*1e4,'year',ri(1,28),{mo:ri(1,12)});if(idx%3===0)rule('적금',1e5,'month',28,{x:{kind:'transfer',toAccountId:save,categoryId:null}});
 const isDue=(q,d)=>q.freq==='week'?new Date(toMs(d)).getUTCDay()===q.wd:(q.freq==='month'||+d.slice(5,7)===q.mo)&&+d.slice(8)===Math.min(q.day,+mEnd(d.slice(0,7)).slice(8));
 const st={n:p.n,idx,actions:{},balChecks:0,balWrong:0,balWorst:0,flowChecks:0,flowWrong:0,nan:0,errors:[],restores:0,restoreBad:0,sameDayVal:0,vals:0,dblVal:0,transp:{},size:[],negZero:0};
 const sold={},deposits=[];const act=k=>st.actions[k]=(st.actions[k]||0)+1;
 function replay(until){ // 독립 재계산
  const L=ev.filter(e=>e.d<=until).sort((x,y)=>x.d<y.d?-1:x.d>y.d?1:x.s-y.s);const b={};for(const i in acc)b[i]=acc[i].opening;
  for(const e of L){if(e.k==='expense')b[e.a]-=e.m;else if(e.k==='income'||e.k==='refund')b[e.a]+=e.m;else if(e.k==='transfer'){b[e.a]-=e.m;b[e.to]+=e.tm}else if(e.k!=='sell')b[e.a]=e.m}
  return b}
 function checkBal(d,tag){const b=replay('9999'),s=Store.balances();for(const i in acc){st.balChecks++;const got=s[i].bal,t=b[i]/10**dec[acc[i].cur];const diff=Math.abs(got-t);if(!(diff<=1e18))st.nan++;if(diff>=.5/10**dec[acc[i].cur]){st.balWrong++;if(st.errors.length<5)st.errors.push([tag,d,acc[i].name,got,t])}st.balWorst=Math.max(st.balWorst,diff);if(U.fx(got,acc[i].cur).match(/-0(\.0+)?$/))st.negZero++}}
 let lastVal=START,refundDue=null; const monthTrans={};
 for(const d of DAYS){
  nowMs=toMs(d)-9*36e5+ri(8,14)*36e5; const day=+d.slice(8),mon=+d.slice(5,7),yr=+d.slice(0,4),T=(yr-2027)/10;
  usd=Math.min(1900,Math.max(1050,usd*(1+(R()-.5)*.011)));jpy=Math.min(1200,Math.max(800,jpy*(1+(R()-.5)*.011)));
  if(kr)H[kr]*=1+(R()-.488)*.026; if(us)H[us]*=1+(R()-.486)*.028;
  const last=d===mEnd(d.slice(0,7)); const pay=p.sd||25;
  const opens=!(p.miss&&R()<.4);
  if(opens)for(const q of deposits.filter(q=>!q.done&&q.end<=d)){const g=Math.floor(q.p*q.r/1000),t1=Math.floor(g*14/1000)*10,t2=Math.floor(t1/100)*10,net=g-t1-t2;autoMature();setS();const L=Store.get().txs.slice(-2);     // 만기: 이자 수입 + 원금 이체 (정답은 정수로 따로 계산)
   if(L[0].kind!=='income'||L[0].amount!==net||L[1].kind!=='transfer'||L[1].amount!==q.p+net||L[1].date!==q.end)st.depBad=(st.depBad||0)+1;
   ev.push({id:L[0].id,s:seq++,d:q.end,k:'income',a:q.id,to:null,m:net,tm:0,r:1,c:'i_interest'},{id:L[1].id,s:seq++,d:q.end,k:'transfer',a:q.id,to:main,m:q.p+net,tm:q.p+net,r:1,c:null});q.done=true;act('예금 만기')}
  if(idx%5===2&&day===15&&mon===1&&yr<2036){const end=(yr+1)+'-01-15',p0=ri(10,90)*1e5,r=ri(20,45),id=mkAcc('정기예금 '+yr,'save','KRW',0,d);Store.updateAccount(id,{term:{mode:'deposit',start:d,end,rate:r/10,comp:'simple',tax:15.4,monthly:0,to:main,auto:true}});add({date:d,kind:'transfer',amount:p0,accountId:main,toAccountId:id,memo:'예금'});deposits.push({id,p:p0,r,end});act('예금 가입')}
  if(opens){const made=Store.runRules(),want=[];for(const q of RU){if(!q.on)continue;for(let x=addD(q.done,1);x<=d;x=addD(x,1))if(isDue(q,x))want.push([q,x]);q.done=d}
   for(const [q,x] of want){const e={id:`r_${q.r.id}_${x}`,s:seq++,d:x,k:q.k,a:main,to:q.to||null,m:q.amount,tm:q.to?q.amount:0,r:1,c:q.to?null:q.c};ev.push(e);act('자동 기록')}
   if(made.length!==want.length||want.some(([q,x])=>!Store.tx(`r_${q.r.id}_${x}`)))st.ruleBad=(st.ruleBad||0)+1}
  if(opens&&R()<.004){const q=pick(RU);q.on=!q.on;Store.toggleRule(q.r.id,q.on);if(q.on){q.done=addD(d,-1);if(isDue(q,d)&&!ev.some(e=>e.id===`r_${q.r.id}_${d}`)){const n=Store.runRules().length;ev.push({id:`r_${q.r.id}_${d}`,s:seq++,d,k:q.k,a:main,to:q.to||null,m:q.amount,tm:q.to?q.amount:0,r:1,c:q.to?null:q.c});if(n!==1)st.ruleBad=(st.ruleBad||0)+1}q.done=d}act('고정 기록 켜고 끄기')}
  if(opens&&R()<.002){const q=pick(RU);q.amount=q.amount+1000;Store.saveRule({id:q.r.id,amount:q.amount});act('고정 금액 바꾸기')}
  if(day===pay&&!p.irr){add({date:d,kind:'income',amount:Math.round(p.inc*(1+T*.4)/10)*10,categoryId:'i_salary',accountId:main,memo:'월급'});act('수입');if(R()<.7){add({date:d,kind:'transfer',amount:ri(1,6)*1e5,accountId:main,toAccountId:save,memo:'저축'});act('이체')}}
  if(p.irr&&R()<.09){add({date:d,kind:'income',amount:ri(20,300)*1e4,categoryId:'i_side',accountId:main,memo:'외주'});act('수입')}
  if(refundDue&&day===12){add({date:d,kind:'refund',amount:refundDue,refMonth:addD(d.slice(0,7)+'-01',-1).slice(0,7),categoryId:'c_trans',accountId:main,memo:'교통비 환급'});act('환급');refundDue=null}
  // 일상 지출 (포아송)
  if(!(p.miss&&R()<p.miss)){let n=0,q=Math.exp(-p.tx),k=R();while(k>q){n++;k*=R()}
   for(let i=0;i<n;i++){let z=R(),c=CAT[0];for(const x of CAT){if(z<x[1]){c=x;break}z-=x[1]}
    const back=R()<.12?ri(1,6):0;const dd=back?addD(d,-back):d;if(dd<START)continue;
    const amt=Math.round(ri(c[2][0],c[2][1])*(1+T*.35)/10)*10;
    const a=card&&R()<p.card?card:(R()<.12?cash:main);const e=add({date:dd,kind:'expense',amount:amt,categoryId:c[0],accountId:a,memo:pick(MEMO)});act(back?'밀린 기록':'지출');
    if(c[0]==='c_trans'){const m=dd.slice(0,7);monthTrans[m]=(monthTrans[m]||0)+amt}}}
  if(p.refund&&day===1){const pm=addD(d,-1).slice(0,7);if(monthTrans[pm])refundDue=Math.round(monthTrans[pm]*.45)}
  if(card&&day===14){const b=-replay(d)[card];if(b>0){add({date:d,kind:'transfer',amount:b,accountId:main,toAccountId:card,memo:'카드 대금'});act('카드 대금')}}
  if(R()<.02){add({date:d,kind:'transfer',amount:ri(1,10)*1e4,accountId:main,toAccountId:cash,memo:'인출'});act('이체')}
  // 외화
  if((us||jp)&&(day===1||R()<.05)){if(us)setR('USD',+usd.toFixed(2),d);if(jp)setR('JPY',+jpy.toFixed(2),d);act('환율 수정')}
  let dep=false;
  if(us&&R()<1/25){const won=ri(1,20)*5e4,got=Math.floor(won/(usd*1.002)*100)/100;const e=add({date:d,kind:'transfer',amount:won,accountId:main,toAccountId:us,toAmount:got,memo:'환전'});if(R()<.5)fee(e,ri(1,90)*10);H[us]+=got;dep=us;act('환전 이체')}
  if(kr&&R()<1/25){const won=ri(1,20)*1e5;const e=add({date:d,kind:'transfer',amount:won,accountId:main,toAccountId:kr,memo:'주식 입금'});if(R()<.5)fee(e,ri(1,90)*10);H[kr]+=won;dep=dep||kr;act('투자 입금')}
  if(jp&&R()<1/60){const won=ri(1,10)*5e4,got=Math.floor(won/(jpy/100));add({date:d,kind:'transfer',amount:won,accountId:main,toAccountId:jp,toAmount:got,memo:'엔화 환전'});act('환전 이체')}
  if(jp&&R()<.03&&replay(d)[jp]>5000){add({date:d,kind:'expense',amount:ri(300,4500),categoryId:'c_travel',accountId:jp,memo:'일본'});act('외화 지출')}
  if(us&&R()<1/90){const v=ri(50,3000)/100;add({date:d,kind:'income',amount:v,categoryId:'i_interest',accountId:us,memo:'배당'});H[us]+=v;act('배당')}
  // 평가금액 갱신: 정기 + 입금한 날 절반
  const due=p.val&&U.daysBetween(lastVal,d)>=p.val;
  for(const a of [kr,us])if(a&&(due||(dep===a&&R()<.5))){const c=acc[a].cur;const v=c==='KRW'?Math.round(H[a]):Math.round(H[a]*100)/100;add({date:d,kind:'valuation',accountId:a,amount:v,memo:''});H[a]=v;st.vals++;act('평가금액 갱신');
    if(R()<.05){H[a]*=1.003;const v2=c==='KRW'?Math.round(H[a]):Math.round(H[a]*100)/100;add({date:d,kind:'valuation',accountId:a,amount:v2});H[a]=v2;st.dblVal++;act('평가금액 갱신')}}
  if(due)lastVal=d;
  for(const a of [kr,us])if(a&&R()<1/45){const v=acc[a].cur==='KRW'?ri(-200,300)*1000:ri(-20000,30000)/100;if(v){add({date:d,kind:'sell',accountId:a,amount:v,memo:'매도'});const w=v*(Store.rate(acc[a].cur)||1),m=d.slice(0,7);const q=sold[m]=sold[m]||[0,0];w>=0?q[0]+=w:q[1]-=w;act('매도')}}
  // 수정·삭제·잔액 맞추기
  if(R()<.03&&ev.length>20){const e=ev[ev.length-1-ri(0,Math.min(ev.length-1,60))];if(e.k==='expense'&&acc[e.a].cur==='KRW'){const na=ri(1,90)*500;Store.updateTx(e.id,{amount:na,categoryId:'c_food',rate:1});e.m=na;e.c='c_food';e.r=1;act('기록 수정')}}
  if(R()<.012&&ev.length>20){const i=ev.length-1-ri(0,Math.min(ev.length-1,60));if(ev[i].k==='expense'){Store.removeTx(ev[i].id);ev.splice(i,1);act('기록 삭제')}}
  if(R()<.004){const f=[...ev].reverse().find(e=>e.up&&ev.some(x=>x.id===e.up));if(f){Store.removeTx(f.up);for(const id of [f.up,f.id])ev.splice(ev.findIndex(x=>x.id===id),1);act('수수료 딸린 이체 삭제')}}
  if(R()<.006){const b=replay(d)[cash];add({date:d,kind:'adjust',accountId:cash,amount:Math.max(0,b+ri(-20,5)*500)});act('잔액 맞추기')}
  // 3년마다 새 폰: 백업 → 복원
  if(day===20&&mon===6&&(yr-2027)%3===2){const before=JSON.stringify(Store.get()),bb=JSON.stringify(Object.entries(Store.balances()).map(([k,v])=>[k,v.bal]));const f=Store.exportJSON();Store.reset();Store.importJSON(f,false);Store.load();setS();st.restores++;act('폰 교체(백업·복원)');
    if(JSON.stringify(Store.get())!==before){let i=0,z=JSON.stringify(Store.get());while(z[i]===before[i])i++;st.diff=st.diff||[before.slice(i-60,i+80),z.slice(i-60,i+80)]}
    if(JSON.stringify(Store.get())!==before||JSON.stringify(Object.entries(Store.balances()).map(([k,v])=>[k,v.bal]))!==bb)st.restoreBad++}
  if(last){checkBal(d,'월말');if(mon%6===0)st.size.push([d,JSON.stringify(Store.get()).length,ev.length])}
 }
 // ---- 10년 뒤: 120개월 통계 전부 대조 ----
 setS();
 const rAt=(c,d)=>{if(c==='KRW')return 1;const L=rateLog[c];let r=L[0][1];for(const[x,v]of L){if(x<=d)r=v;else break}return r};
 const S1=ev.slice().sort((x,y)=>x.d<y.d?-1:x.d>y.d?1:x.s-y.s);const M={};const b={};for(const i in acc)b[i]=acc[i].opening;
 const u=(i,v)=>v/10**dec[acc[i].cur];let j=0,prevR={};const moved=new Set(Object.keys(acc).filter(i=>acc[i].opening));for(const c of['KRW','USD','JPY'])prevR[c]=rateLog[c].length||c==='KRW'?rAt(c,START):0;
 const tot=d=>{let t=0;for(const i in acc)t+=u(i,b[i])*rAt(acc[i].cur,d);return t};let prevTot=tot(START);
 for(const d of DAYS){const m=d.slice(0,7);const o=M[m]=M[m]||{inc:0,exp:0,val:0,fx:0,adj:0,cat:{},refund:0};
  for(const c of['USD','JPY'])if(rateLog[c].length){const r=rAt(c,d);if(r!==prevR[c]){for(const i in acc)if(acc[i].cur===c)o.fx+=u(i,b[i])*(r-prevR[c]);prevR[c]=r}}
  for(;j<S1.length&&S1[j].d===d;j++){const e=S1[j],w=u(e.a,e.m);
   if(e.k==='sell')continue;
   if(e.k==='refund'){b[e.a]+=e.m;const q=M[e.rm];q.exp-=w*e.r;q.cat[e.c]=(q.cat[e.c]||0)-w*e.r;o.refund+=w*e.r}
   else if(e.k==='expense'){b[e.a]-=e.m;o.exp+=w*e.r;o.cat[e.c]=(o.cat[e.c]||0)+w*e.r}else if(e.k==='income'){b[e.a]+=e.m;o.inc+=w*e.r;}
   else if(e.k==='transfer'){b[e.a]-=e.m;b[e.to]+=e.tm}else{const first=e.k==='valuation'&&b[e.a]===0&&!moved.has(e.a),del=u(e.a,e.m-b[e.a])*rAt(acc[e.a].cur,d);if(first)st.first=(st.first||0)+1;else if(e.k==='valuation')o.val+=del;else o.adj+=del;b[e.a]=e.m}
   moved.add(e.a);if(e.to)moved.add(e.to)}
  if(d===mEnd(m)){o.end=tot(d);o.start=prevTot;prevTot=o.end}}
 const near=(x,y,t=1)=>Math.abs(x-y)<=t+Math.abs(y)*1e-9;
 st.months=[];
 for(const m in M){const o=M[m],f=m+'-01',t=mEnd(m);const fl=Store.flow(f,t),v=Store.valuationGain(f,t),x=Store.fxGain(f,t),E=Store.totalKRWAt(t).total;
  st.flowChecks++;let catOk=true;for(const c in o.cat)if(!near(fl.byCat[c]||0,o.cat[c]))catOk=false;
  const sa=Store.sales(f,t),sb=sold[m]||[0,0];const r={m,sell:near(sa.win,sb[0])&&near(sa.lose,sb[1]),inc:near(fl.income,o.inc),exp:near(fl.expense,o.exp),cat:catOk,end:near(E,o.end,2),val:near(v,o.val,2),fx:near(x,o.fx,2),vApp:v,vTrue:o.val,fxApp:x,fxTrue:o.fx,adj:near(Store.breakdown(f,t).adjust,o.adj,2)};
  if([fl.income,fl.expense,v,x,E].some(q=>!isFinite(q)))st.nan++;
  if(!r.inc||!r.exp||!r.cat||!r.end||!r.val||!r.fx||!r.adj||!r.sell)st.flowWrong++;st.months.push(r)}
 // 엑셀 데이터 대조
 const X=buildExportRows(START,END);const sx=X.txRows.slice(1).filter(r=>r[2]==='지출').reduce((a,r)=>a+r[9],0),se=ev.filter(e=>e.k==='expense').reduce((a,e)=>a+Math.round(u(e.a,e.m)*e.r),0);
 st.xlsx={rows:X.txRows.length-1===ev.length,exp:Math.abs(sx-se)<ev.length*.01+5,months:X.monthRows.length-1};
 st.tx=ev.length;
 // 모든 화면을 한 번씩 그려서 깨진 값이 없는지 본다
 App.cursor=App.sel=App.dcursor='2036-12-15';const html=[...Object.values(TABS).map(f=>f()),...['day','week','year'].map(u=>{App.unit=u;return TABS.stats()}),...['menu','settings','rules','cats','backup','help','refunds','start','hello'].map(k=>PAGES[k]({})),PAGES.acct({id:main}),PAGES.catList({id:'c_food'})];st.html=html.map((h,i)=>/NaN|undefined|Infinity|\[object/.test(h)?i:-1).filter(i=>i>=0);
 // ---- 10년 뒤 별도 실험 (복사본) ----
 const snap=Store.exportJSON();st.finalLen=JSON.stringify(Store.get()).length;fs.writeFileSync(`${OUT}/db_${idx}.json`,JSON.stringify(Store.get()));
 const k0=Store.balances();const mainB=k0[main].bal;const fl0=Store.flow('2027-01-01','2036-12-31');
 const del=card||cash;Store.removeAccount(del);const k1=Store.balances();const fl1=Store.flow('2027-01-01','2036-12-31');
 st.del={name:acc[del].name,mainBefore:mainB,mainAfter:k1[main].bal,expBefore:fl0.expense,expAfter:fl1.expense,delBal:k0[del].bal};
 return st}
const out=[];for(let i=+a0;i<+a1;i++){const t=Date.now();try{const r=runUser(i);r.sec=(Date.now()-t)/1e3;out.push(r)}catch(e){out.push({idx:i,crash:e.stack})}}
fs.writeFileSync(`${OUT}/res_${a0}_${a1}.json`,JSON.stringify(out));console.log(out.map(r=>r.crash?`${r.idx} CRASH ${r.crash.slice(0,300)}`:`${r.idx} ${r.n} tx=${r.tx} ${r.sec.toFixed(1)}s 잔액 오류=${r.balWrong}/${r.balChecks} 통계 오류=${r.flowWrong}/${r.flowChecks} 자동기록 오류=${(r.ruleBad||0)+(r.depBad||0)} 복원 오류=${r.restoreBad} 화면=${r.html.length} 첫평가=${r.first||0} 엑셀=${r.xlsx.rows&&r.xlsx.exp}`).join('\n'));
