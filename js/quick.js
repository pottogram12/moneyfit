/* ===== 빨리 적기 =====
   자주 적는 이름, 이름으로 카테고리 고르기, 카드·은행 문자 읽기.
   정해 둔 규칙으로만 계산한다. 문자 내용은 저장하지도 보내지도 않는다 */
const Quick = (() => {
  const loose = k => k.replace(/\d{1,2}월/g, '월');       // 달마다 이름의 숫자만 바뀌는 것: 관리비11월, 관리비12월
  const norm = s => String(s || '').toLowerCase().replace(/\(주\)|㈜|주식회사/g, '').replace(/[\s"'`~!@#$%^&*()_+=[\]{}|\\:;<>,.?/\-·]/g, '');

  /* ---------- 자주 적는 이름 ----------
     두 번 이상 적은 이름이 앞에, 요즘 한 번 적은 이름이 뒤에 온다. 요즘 자주 적은 것일수록 앞이다.
     amount: 늘 같은 금액이면 그 금액, amounts: 두 번 이상 같았던 금액들(자주 쓴 순서) */
  // find: 메모를 치는 동안 비슷한 이름, only: 즐겨찾기한 이름들(그 순서대로). 자주 적었다고 저절로 보여주지는 않는다
  function names(txs, kind, today, find = '', max = 8, only = []) {
    const key = norm(find), since = U.addDays(today, -1100), m = new Map(), favs = only.map(norm); if (!key && !favs.length) return [];
    for (const t of txs) {
      if (t.kind !== kind || t.rid || t.sid || t.feeOf || t.date < since || !t.memo) continue;
      const k = norm(t.memo); if (key ? !k.includes(key) : !favs.includes(k)) continue;
      const e = m.get(k) || m.set(k, { list: [], score: 0 }).get(k);
      e.list.push(t); e.score += .5 ** (Math.max(0, U.daysBetween(t.date, today)) / 30);
    }
    const out = [];
    m.forEach((e, k) => {
      const n = e.list.length; if (key && k === key && n < 2) return;
      e.list.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.createdAt || 0) - (a.createdAt || 0)));
      const t = e.list[0], last = e.list.slice(0, 5), same = last.length >= (key ? 3 : 2) && last.every(x => x.amount === t.amount && x.currency === t.currency), by = {};
      e.list.slice(0, 40).forEach(x => { if (x.currency === t.currency) by[x.amount] = (by[x.amount] || 0) + 1; });
      out.push({ k, name: t.memo, categoryId: t.categoryId, accountId: t.accountId, toAccountId: t.toAccountId || null, currency: t.currency, amount: same ? t.amount : null,
        amounts: Object.keys(by).filter(x => by[x] > 1).sort((a, b) => by[b] - by[a] || a - b).slice(0, 4).map(Number), rank: key && k.startsWith(key) ? 2 : n > 1 ? 1 : 0, score: e.score });
    });
    if (!key) return out.sort((a, b) => favs.indexOf(a.k) - favs.indexOf(b.k));
    return out.sort((a, b) => b.rank - a.rank || b.score - a.score).slice(0, max);
  }

  /* ---------- 이름으로 카테고리 고르기 ----------
     1) 전에 같은 이름으로 적은 것 2) 앞부분이 같은 이름 3) 이름에 카테고리 이름이 들어 있을 때 4) 아래 낱말표 */
  const WORDS = {
    // 위에 있는 줄부터 본다: '동물병원'이 '병원'보다, '하이마트'가 '마트'보다 먼저여야 한다
    expense: [
      ['c_food', /^(?:gs25|지에스(?:gs)?25|cu(?:[^a-z]|$)|씨유|세븐일레븐|이마트24|미니스톱|스토리웨이|롯데리아|맥도날드|버거킹|맘스터치|노브랜드버거|본죽|김밥)/],
      ['c_cafe', /간식$/],
      ['c_pet', /동물병원|동물의료|사료|애견|반려|고양이|강아지|펫샵|펫마트|펫프렌즈/],
      ['c_gift', /축의|조의금|부의금|부조금|용돈|경조사|결혼식|장례|돌잔치|선물|꽃집|플라워|화환|십일조|헌금|기부|후원금/],
      ['c_edu', /학원|스터디카페|독서실|등록금|수업료|과외|인강|교재|문제집|참고서|서점|교보문고|영풍문고|알라딘|예스24|yes24|문구|토익|응시료|유치원|어린이집|학습지|학교|도서|태권도|산학협력/],
      ['c_fun', /pc방|pc카페|피씨방|키즈카페|만화카페|보드게임|영화|cgv|메가박스|롯데시네마|넷플릭스|netflix|유튜브|youtube|디즈니플러스|티빙|왓챠|멜론|스포티파이|노래방|노래연습|코인노래|라프텔|웨이브|밀리의서재|리디|볼링|당구|공연|콘서트|뮤지컬|전시|박물관|미술관|게임|닌텐도|플레이스테이션|골프|낚시|캠핑|놀이공원|에버랜드|롯데월드|취미/],
      ['c_shop', /스마트스토어|하이마트|전자랜드|네이버페이|11번가|g마켓|지마켓|옥션|ssg|무신사|지그재그|에이블리|유니클로|탑텐|스파오|나이키|아디다스|신발|옷|의류|백화점|아울렛|알리익스|테무|아마존|쇼핑|에프알엘|스타필드|신세계|이랜드|자라리테일|무인양품|쿠팡(?!이츠|플레이)/],
      ['c_travel', /호텔|모텔|펜션|숙박|숙소|에어비앤비|airbnb|야놀자|여기어때|항공|진에어|티웨이|공항|면세|여행|투어|리조트|콘도|아고다|부킹닷컴/],
      ['c_insu', /보험|생명$|화재$|국세|지방세|세금|재산세|자동차세|소득세|종부세|주민세|국민연금|과태료|범칙금/],
      ['c_health', /병원|의원|치과|한의|약국|안과|내과|외과|피부과|이비인후과|소아과|산부인과|비뇨|검진|헬스|필라테스|요가|보건소|안경/],
      ['c_home', /월세|관리비|전기요금|전기세|한국전력|한전|도시가스|가스요금|가스비|수도요금|상수도|통신비|통신요금|휴대폰|핸드폰|sk텔레콤|skt|(?:^|[^a-z])kt(?:[^a-z]|$)|lg유플러스|lgu|알뜰폰|인터넷요금/],
      ['c_trans', /택시|카카오t|우버|버스|지하철|교통|티머니|캐시비|코레일|ktx|srt|기차|철도|주유|오일뱅크|칼텍스|sk에너지|soil|에쓰오일|충전소|주차|하이패스|도로공사|톨게이트|통행료|세차|정비|카센터|타이어|쏘카|그린카|따릉이|대리운전|렌터카|렌트카|k패스|교통대금/],
      ['c_cafe', /커피|coffee|카페|cafe|스타벅스|starbucks|투썸|이디야|빽다방|폴바셋|할리스|엔제리너스|파스쿠찌|공차|블루보틀|더벤티|텐퍼센트|탐앤탐스|매머드|컴포즈|메가mgc|감성커피|바나프레소|하삼동|만월경|요거트|요아정|파리바게|뚜레쥬르|베이커리|제과|빵|도넛|던킨|배스킨|베스킨|설빙|아이스크림|디저트|케이크|간식|와플/],
      ['c_life', /다이소|생활용품|생필품|기저귀|물티슈|세제|휴지|이케아|오늘의집|철물|세탁|크린토피아|빨래방|미용실|이발|헤어|네일|화장품|올리브영/],
      ['c_food', /식당|외식|김밥|국밥|비빔밥|밥집|밥값|밥$|^술$|분식|치킨|통닭|피자|버거|맥도날드|롯데리아|맘스터치|kfc|케이에프씨|써브웨이|서브웨이|배달|배민|우아한형제|요기요|쿠팡이츠|반찬|도시락|한솥|본죽|청년다방|미소야|명륜|굽네|bbq|bhc|비비큐|푸라닭|처갓집|네네|페리카나|노랑통닭|파파존스|이삭토스트|에그드랍|해장국|감자탕|설렁탕|칼국수|돈부리|브리또|부리또|닭갈비|찜닭|육회|한우|무한리필|토스트|고기|갈비|삼겹|족발|보쌈|곱창|회식|횟집|초밥|스시|국수|냉면|짬뽕|짜장|중국집|반점|마라|떡볶이|순대|라멘|라면|우동|쌀국수|돈까스|돈카츠|파스타|샤브|뷔페|주점|포차|호프|맥주|술집|술값|술자리|이자카야|점심|저녁|아침|식사|편의점|gs25|(?:^|[^a-z])cu(?:[^a-z]|$)|씨유|세븐일레븐|미니스톱|홈플러스|코스트코|트레이더스|컬리|오아시스|(?:^|[^스])마트|시장|정육|과일|채소|야채|슈퍼|장보기|급식|학식|식자재/],
      ['c_fee', /수수료|이자|연회비/],
    ],
    income: [
      ['i_bonus', /상여|보너스|성과급|인센티브/],
      ['i_salary', /급여|월급|임금|봉급|인건비|상근비/],
      ['i_pocket', /용돈|세뱃돈/],
      ['i_interest', /이자|배당/],
      ['i_sell', /당근|중고|번개장터/],
      ['i_side', /알바|아르바이트|부업|외주|원고료|강의료/],
    ],
  };
  // 최근 기록부터 훑어 이름 → 카테고리 표를 만든다 (기록 창을 열 때 한 번)
  function learn(recent, kind, cats) {
    const ok = new Set(cats.filter(c => c.type === kind).map(c => c.id)), m = new Map(); let n = 0;
    for (const t of recent) { if (t.kind !== kind || !t.memo || !ok.has(t.categoryId)) continue; const k = norm(t.memo); if (k && !m.has(k)) m.set(k, t.categoryId); if (/월/.test(k) && !m.has(loose(k))) m.set(loose(k), t.categoryId); if (++n >= 6000) break; }
    return m;
  }
  function guess(name, kind, cats, past) {
    const k = norm(name); if (!k) return null;
    if (past && past.has(k)) return { id: past.get(k), by: 'past' }; if (past && /월/.test(k) && past.has(loose(k))) return { id: past.get(loose(k)), by: 'past' };
    if (past && k.length >= 2) {
      let best = null, len = 1;
      past.forEach((id, p) => { if (p.length < 2) return; const n = k.startsWith(p) ? p.length : p.startsWith(k) ? k.length : 0; if (n > len) { len = n; best = id; } });
      if (best) return { id: best, by: 'past' };
    }
    const mine = cats.filter(c => c.type === kind), own = mine.find(c => !/기타/.test(c.name) && c.name.split(/[/·,\s]+/).some(w => w.length >= 2 && k.includes(norm(w))));
    const word = (WORDS[kind] || []).find(([id, re]) => mine.some(c => c.id === id) && re.test(k));
    if (word) return { id: word[0], by: 'word' };
    return own ? { id: own.id, by: 'word' } : null;
  }

  /* ---------- 카드·은행 문자 읽기 ----------
     카드사마다 줄 순서가 달라서, 아는 것(금액, 날짜, 카드 이름, 사람 이름, 누적)을 하나씩 지우고 남은 말을 가게 이름으로 본다 */
  const CUT = '\u0001', DAY = '\u0002';                 // 지운 자리, 날짜가 있던 자리
  const WHO = [['KB국민', 'kb', '국민'], ['신한'], ['삼성'], ['현대'], ['롯데'], ['우리'], ['하나'], ['NH농협', 'nh', '농협'], ['IBK기업', 'ibk', '기업'], ['카카오뱅크', '카카오'], ['케이뱅크', 'k뱅크'], ['토스뱅크', '토스'], ['SC제일', '제일'], ['씨티'], ['수협'], ['새마을금고', 'mg'], ['신협'], ['우체국'], ['iM뱅크', '대구은행'], ['부산은행', 'bnk'], ['경남은행'], ['광주은행'], ['전북은행'], ['제주은행'], ['네이버페이'], ['카카오페이'], ['삼성페이'], ['페이코'], ['BC', '비씨']];
  const FOREIGN = { 달러: 'USD', 불: 'USD', 엔: 'JPY', 유로: 'EUR', 위안: 'CNY', 파운드: 'GBP' };
  const NOISE = /^(?:일시불|할부|\d{1,2}개월(?:할부)?|무이자|승인|승인취소|취소|매출취소|부분취소|취소승인|체크카드|신용카드|체크|신용|카드|매출|해외|국내|해외승인|출금|입금|결제|완료|이용|사용|이체|자동이체|체크카드출금|카드출금|결제완료|누적|누적금액|잔액|본인|가족|법인|고객님|님|회원님|알림|안내|승인금액|승인일시|이용일시|이용금액|결제금액|거래금액|거래일시|거래시간|거래구분|계좌|통장|가맹점|가맹점명|사용처|이용처|금액|일시|에서|원|krw|비씨|bc)$/i;
  const tidy = s => {
    let w = s.replace(/[\u0001\u0002]/g, ' ').replace(/(^|\s)\(([^()]+)\)(?=\s|$)/g, '$1$2').replace(/\(주\)|㈜|주식회사/g, ' ').replace(/\s+/g, ' ').split(' ').map(x => x.replace(/^[\-:,/|·.\])}>"']+|[\-:,/|·[({<"']+$/g, '')).filter(x => x && !NOISE.test(x));
    w = w.filter(x => /[가-힣A-Za-z]/.test(x) || /^\d{1,2}$/.test(x)); if (!w.some(x => /[가-힣A-Za-z]{2}|[가-힣]/.test(x))) return '';
    return w.join(' ').replace(/에서$/, '').slice(0, 30).trim();
  };
  const whoOf = head => {
    let best = null;
    WHO.forEach(list => list.forEach(w => {
      const re = new RegExp(`(^|[\\s\\u0001\\u0002\\[(<])${w}(?=국민)?(?:국민)?(카드|체크|은행|뱅크|비씨|BC|신용|[\\[(\\]\\u0001\\u0002\\d]|승인|해외|\\s*(?:카드|체크|승인|\\())`, 'i'), m = re.exec(head);
      if (m && (!best || m.index < best.at)) best = { at: m.index, list };
    }));
    return best ? best.list : null;
  };
  const realDay = (y, m, d) => (m >= 1 && m <= 12 && d >= 1 && d <= U.daysInMonth(y, m - 1) ? `${y}-${U.pad(m)}-${U.pad(d)}` : null);

  // 어디서 온 문자인지 알아보는 이름. 은행 이름과 끝자리가 있으면 그것으로, 없으면 문자의 모양(날짜, 금액, 글자가 놓인 순서)으로 만든다
  const ends = s => { const m = /\((\d{3,4})\)|(\d\*\d\*)|\*{2,}-?\d*?(\d{3,4})(?!\d)|\d{2,6}-\*+-(\d{3,6})/.exec(s); return m ? (m[1] || m[2] || m[3] || m[4]).slice(-4) : ''; };
  const shape = s => s.trim().replace(/20\d{2}[.\-/]\s?\d{1,2}[.\-/]\s?\d{1,2}/g, 'Y').replace(/\d{1,2}[/.\-]\d{1,2}(?=\s)/g, 'D').replace(/\d{1,2}:\d{2}:\d{2}/g, 'S').replace(/\d{1,2}:\d{2}/g, 'T').replace(/[\d,]+/g, '0').replace(/출금|입금/g, 'I').replace(/[ \t]+/g, ' ').split('\n').map(l => l.trim()).filter(Boolean).map(l => l.replace(/[^YDSTI0원 ]+/g, 'w').replace(/w( w)+/g, 'w')).join('|').slice(0, 80);
  function readOne(raw, today) {
    let s = ` ${raw.replace(/[＊]/g, '*').replace(/[，]/g, ',').replace(/[\u00a0\t]/g, ' ')} `;
    const cancel = /취소/.test(s), tail = ends(s), clock = /(\d{1,2}):(\d{2})/.exec(s), pm = clock && /오후\s*\d{1,2}:\d{2}/.test(s) && +clock[1] < 12;
    // 결제한 돈이 아닌 금액: 누적, 잔액, 한도, 포인트
    s = s.replace(/(?:총\s*)?(?:누적|잔액|잔여|한도|이용\s*가능|사용\s*가능|출금\s*가능|포인트|적립|할인|거래\s*후)[^\d\n]{0,14}-?[\d,]+(?:\.\d+)?\s*(?:원|점|P\b)?/gi, CUT);
    s = s.replace(/https?:\/\/\S+/g, CUT).replace(/\[[^\]\n]*\d{3,4}-\d{4}[^\]\n]*\]/g, CUT).replace(/\b1[568]\d{2}-?\d{4}\b/g, CUT);
    const label = /(?:가맹점명?|사용처|이용처|이용가맹점|상호명?|거래처|적요)\s*[:：]\s*([^\n]+)/.exec(s);
    // 외화
    let foreign = null;
    s = s.replace(/(US\$|\$|USD|JPY|EUR|CNY|GBP|VND|THB|TWD|HKD|AUD|CAD|SGD|PHP|CHF)\s*([\d,]+(?:\.\d+)?)|([\d,]+(?:\.\d+)?)\s*(달러|엔(?![가-힣])|유로|위안|파운드|USD|JPY|EUR|CNY|GBP|VND|THB|TWD|HKD|AUD|CAD|SGD|PHP|CHF)/g, (m, a, n1, n2, b) => {
      const v = U.unmask(n1 || n2); if (!(v > 0)) return m; if (!foreign) foreign = { cur: a ? (/\$/.test(a) ? 'USD' : a) : FOREIGN[b] || b, amount: v }; return CUT;
    });
    // 날짜와 시각
    let date = null; const [ty] = today.split('-').map(Number);
    const near = (m, d) => { const a = realDay(ty, m, d) || realDay(ty - 1, m, d); return a && a > U.addDays(today, 1) ? realDay(ty - 1, m, d) : a; };
    const take = (re, f) => { if (date) return; s = s.replace(re, (all, pre, ...r) => { if (date) return all; const d = f(r); if (!d) return all; date = d; return pre + DAY; }); };
    take(/(^|[^\d\-*/.,])(20\d{2})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})(?!\d)일?/g, r => realDay(+r[0], +r[1], +r[2]));
    take(/(^|[^\d\-*/.,])(\d{1,2})\s*월\s*(\d{1,2})\s*일/g, r => near(+r[0], +r[1]));
    take(/(^|[^\d\-*/.,])(\d{1,2})\/(\d{1,2})(?![\d/])/g, r => near(+r[0], +r[1]));
    take(/(^|[^\d\-*/.,])(\d{1,2})[.\-](\d{1,2})(?=\.?\s*(?:\([월화수목금토일]\)\s*)?\d{1,2}:\d{2})/g, r => near(+r[0], +r[1]));
    s = s.replace(/\([월화수목금토일]\)/g, ' ').replace(/(?:오전|오후)?\s*\d{1,2}:\d{2}(?::\d{2})?/g, date ? DAY : CUT);
    // 금액
    let amount = 0;
    s = s.replace(/(^|[^\d,.*\-])(?:₩|\\)?\s*(\d{1,3}(?:,\d{3})+|\d+)\s*원(?!룸)/g, (all, pre, n) => { if (!amount) amount = U.unmask(n); return pre + CUT; }).replace(/₩\s*(\d{1,3}(?:,\d{3})+|\d+)/g, (all, n) => { if (!amount) amount = U.unmask(n); return CUT; });
    const income = /입금|급여/.test(s) && !/출금|승인|결제|사용/.test(s);
    if (!amount && !foreign) s = s.replace(/(출금|입금|결제|승인|이체|사용|납부)([^\d\n]{0,6}\n?[ ]*)(\d{1,3}(?:,\d{3})+|\d{3,8})(?![\d\-*/:,])/, (all, a, b, n) => { amount = U.unmask(n); return a + CUT; });
    if (!amount && !foreign) s = s.replace(/\n[ ]*(\d{1,3}(?:,\d{3})+)[ ]*(?=\n|$)/, (all, n) => { amount = U.unmask(n); return `\n${CUT}`; });
    if (!amount && !foreign) return null;
    // 카드·은행, 사람 이름, 카드와 계좌 번호
    const who = whoOf(s), veil = /(?:^|[\s\u0001\u0002])([가-힣]\*{1,3}[가-힣]?)(?=님|[\s\u0001\u0002(]|$)/.exec(s);      // 홍*동
    s = s.replace(/(^|[\s\u0001\u0002\])(\-])(?:[가-힣]{1,2}\*{1,3}[가-힣]{0,2}|[A-Za-z]\*{1,3}[A-Za-z]?)(?=님|[\s\u0001\u0002(]|$)\s*(?:님|고객님)?/g, `$1${CUT}`)
      .replace(/\(\s*[\d*]{3,8}\s*\)/g, CUT).replace(/\d{2,6}-[\d*]{2,6}-[\d*]{2,}(?:-[\d*]+)?/g, CUT).replace(/\d*\*[\d*\-]*\d[\d*\-]*|\d+\*+/g, CUT);
    if (who) {
      const w = who.map(x => x.replace(/^KB국민$/, 'KB\\s*국민')).join('|'), tail = '(?:\\s*(?:국민|농협|카드|체크카드|체크|은행|뱅크|비씨|BC|신용|기업|법인))*';
      s = s.replace(new RegExp(`(^|[\\s\\u0001\\u0002\\[(<])(?:${w})${tail}[^\\n\\u0001\\u0002]{0,20}?(?:승인취소|매출취소|부분취소|해외승인|승인|취소)`, 'i'), `$1${CUT}`);
      s = s.replace(new RegExp(`(^|[\\s\\u0001\\u0002\\[(<])(?:${w})(?:\\s*(?:국민|농협|카드|체크카드|체크|은행|뱅크|비씨|BC|신용|기업|법인)|(?=[\\s\\d\\])\\u0001\\u0002]))+\\d{0,4}(?=[^가-힣A-Za-z]|님|$)`, 'gi'), `$1${CUT}`);
    }
    let name = label ? tidy(label[1].split(/\s-\s|[\u0001\u0002]/)[0]) : '';
    if (!name) {
      // 날짜 바로 뒤에 남은 말이 가게 이름일 때가 많다. 없으면 처음 남은 말
      const part = s.split(/([\u0001\u0002\n])/), seen = []; let after = false;
      part.forEach(x => { if (x === DAY) after = true; else if (x !== CUT && x !== '\n') { const v = tidy(x); if (v) seen.push({ v, after }); } });
      name = ((seen.find(x => x.after) || seen[0] || {}).v) || '';
    }
    return { amount, foreign, date: date || today, dated: !!date, time: clock ? `${U.pad(+clock[1] + (pm ? 12 : 0))}:${clock[2]}` : '', kind: income ? 'income' : 'expense', cancel, name, mine: !!veil && new RegExp(`^${veil[1].replace(/\*/g, '[가-힣]')}$`).test(name), who, from: who ? `${who[0]}|${tail}` : `모양|${shape(raw)}`, label: who ? [who[0], tail].filter(Boolean).join(' ') : '' };
  }
  // 문자를 여러 통 복사했으면 통마다 하나씩 돌려준다. '[Web발신]', 빈 줄, 은행 이름이나 날짜로 시작하는 줄에서 나눈다
  const MONEY = /\d{1,3}(?:,\d{3})+|\d\s*원|₩\s*\d|(?:출금|입금|승인|결제|사용)\s*\d{3,}|(?:USD|JPY|EUR|CNY|GBP|VND|THB|TWD|HKD|AUD|CAD|SGD|PHP|CHF|\$)\s*\d|\d\s*(?:달러|엔|유로)/;
  function split(text) {
    const out = [], paid = x => MONEY.test(x.replace(/(?:누적|잔액|한도|가능)[^\d\n]{0,12}[\d,]+\s*원?/g, ''));
    String(text || '').replace(/\r/g, '').slice(0, 60000).replace(/^\[[^\]\n]{1,30}\]\s*\[(?:오전|오후)\s*\d{1,2}:\d{2}\]\s*/gm, '\n\n')      // 컴퓨터 카카오톡에서 여러 통을 복사했을 때 붙는 머리말
      .split(/\[[^\]\n]*발신\]/).forEach(part => {
        const bits = []; let hold = '';
        part.split(/\n[ \t]*\n/).forEach(x => { if (!x.trim()) return; hold = hold ? `${hold}\n${x}` : x; if (paid(hold)) { bits.push(hold); hold = ''; } });
        if (hold) { if (bits.length) bits[bits.length - 1] += `\n${hold}`; else bits.push(hold); }
        bits.forEach(bit => {
          let cur = [];
          bit.split('\n').forEach(l => { if (cur.length && /^\s*(?:\[[^\]]{2,14}\]|20\d{2}[.\-/]\s?\d{1,2}[.\-/]\s?\d{1,2}\s)/.test(l) && paid(cur.join('\n'))) { out.push(cur.join('\n')); cur = []; } cur.push(l); });
          out.push(cur.join('\n'));
        });
      });
    return out.map(x => x.trim()).filter(Boolean);
  }
  const read = (text, today = U.today()) => split(text).map(x => readOne(x, today)).filter(Boolean);

  /* ---------- 지출이 아닌 돈 가려내기 ----------
     돌려주는 값: own 내 계좌끼리 옮긴 돈, charge 페이에 채운 돈, cash 현금으로 찾거나 넣은 돈, save 저축·투자로 옮긴 돈, bill 카드 대금, back 돌려받은 돈 */
  const PAY = /^(?:카카오페이|네이버페이|토스페이|토스|페이코|payco|삼성페이|쿠팡페이|쿠페이|제로페이|ssgpay)/;
  function role(r) {
    const k = norm(r.name), how = String(r.how || ''), out = r.kind !== 'income';
    if (r.mine) return 'own';
    if (out && ((PAY.test(k) && /충전|머니$/.test(k)) || (r.sheet && r.amount % 10000 === 0 && k.replace(PAY, '') === '' && k !== ''))) return 'charge';      // 페이머니는 만 원 단위로 채운다
    if (/atm|^cd(?:출금|입금)|현금(?:인출|출금|입금)|자동화기기/.test(k) || (r.sheet && /^(?:카드출금|현금출금|현금입금|atm)/i.test(how.replace(/^(?:입금|출금) /, '')))) return 'cash';
    if (out && /카드\s?대금|카드\s?결제\s?대금|카드값/.test(r.name)) return 'bill';
    if (/증권|적금|청약|예탁금|저축|펀드|투자/.test(k) && !/이자|배당|대출|보험|수수료/.test(k)) return 'save';
    if (!out && (/환급|환불|돌려/.test(k + how) || r.cancel || (r.sheet && /체크카드|신용카드|체크결제|카드결제|카드취소|취소/.test(how) && !/캐시백/.test(how)))) return 'back';
    return null;
  }
  // 이름 앞에 붙은 은행이나 페이 이름: '하나오픈홍길동' → 하나
  const bankIn = name => { const k = norm(name); let best = null, len = 0; WHO.forEach(w => w.forEach(x => { const n = norm(x); if (n.length > len && k.startsWith(n)) { best = w; len = n.length; } })); return best; };

  /* ---------- 표 읽기 ----------
     은행이나 카드사의 거래내역 표. 제목 줄(거래일시, 거래금액, 내용…)을 찾아 어느 칸이 무엇인지 알아낸다 */
  const HEAD = {
    date: /^(?:거래|이용|승인|매출|결제|취급|사용|처리|입출금)?(?:일시|일자|날짜)|^(?:거래|이용|승인|매출|사용)일$/, time: /^(?:거래|이용|승인|처리)?(?:시간|시각)$/,
    out: /출금|찾으신|지급(?:금액|액|$)|보낸금액|나간|인출/, inn: /입금|맡기신|받은금액|들어온/, amt: /^(?:국내|총)?(?:거래|이용|승인|결제|매출|사용|청구)?금액/, bal: /잔액|남은금액/,
    dir: /^(?:입출금)?(?:구분|유형)$|^입출금$|^거래유형$/, state: /상태|취소|승인구분|매입구분/, skip: /잔액|남은|누적|수수료|한도|환율|포인트|할인/, not: /구분|일시|일자|계좌|은행|표시|메모|내용|처$|점$|자$|인$|명$/,
  };
  const NAME = [/가맹점(?!번호)|사용처|이용처|이용하신곳|상호/, /^내용$|기재내용/, /거래기록사항|통장표시/, /받는분|보낸분|보내는분|받은분|의뢰인|수취인|거래처|^상대(?:방|명|계좌)?(?:예금주)?(?:명)?$/, /거래내용/, /^적요/, /^거래구분$|^거래유형$|^구분$/];
  const PLAIN = /^(?:(?:kb|nh|ibk|bc|sc|신한|우리|하나|농협|국민|기업|우체국|수협|새마을)?체크(?:카드)?(?:출금|결제|승인)?|신용카드|카드결제|일반결제|일반이체|일반입금|타행이체|당행이체|타행|당행|대체|인터넷|인터넷뱅킹|모바일|모바일뱅킹|스마트폰|스마트뱅킹|폰뱅킹|전자금융|오픈뱅킹|펌뱅킹|자동이체|실시간이체|이체|이체입금|(?:인터넷|스마트|모바일|폰|전자금융)(?:출금|입금)?이체|입금|출금|현금|atm|cd|cms|fb|fbs|기타|일시불|승인)$/i;      // 가게 이름이 아니라 거래 방법
  const cellDay = (v, today) => {
    const s = String(v == null ? '' : v).trim(); let m;
    if ((m = /^(20\d{2})[.\-/년]\s*(\d{1,2})[.\-/월]\s*(\d{1,2})/.exec(s)) || (m = /^(20\d{2})(\d{2})(\d{2})(?!\d)/.exec(s))) return realDay(+m[1], +m[2], +m[3]);
    if ((m = /^(\d{2})[.\-/](\d{1,2})[.\-/](\d{1,2})(?!\d)/.exec(s))) return realDay(2000 + +m[1], +m[2], +m[3]);
    if (/^\d{5}(?:\.\d+)?$/.test(s) && +s > 36526 && +s < 73050) { const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(+s) * 864e5); return `${d.getUTCFullYear()}-${U.pad(d.getUTCMonth() + 1)}-${U.pad(d.getUTCDate())}`; }      // 엑셀이 날짜를 세는 숫자
    if (today && (m = /^(\d{1,2})[./월]\s*(\d{1,2})일?(?!\d)/.exec(s))) { const y = +today.slice(0, 4), d = realDay(y, +m[1], +m[2]); return d && d > U.addDays(today, 1) ? realDay(y - 1, +m[1], +m[2]) : d; }
    return null;
  };
  const cellTime = v => { const s = String(v == null ? '' : v), m = /(\d{1,2}):(\d{2})/.exec(s); if (m) return `${U.pad(+m[1] + (/오후/.test(s) && +m[1] < 12 ? 12 : 0))}:${m[2]}`; if (/^\d{5}\.\d+$/.test(s)) { const n = Math.round((+s % 1) * 1440); return `${U.pad(Math.floor(n / 60) % 24)}:${U.pad(n % 60)}`; } return ''; };
  const cellNum = v => { const s = String(v == null ? '' : v).replace(/[\s,원₩\\]/g, '').replace(/^\((.+)\)$/, '-$1').replace(/^[−–△▲]/, '-'); return /^[+-]?\d+(?:\.\d+)?$/.test(s) ? +s : null; };
  const flat = v => String(v == null ? '' : v).replace(/\s|\(원\)|\([^)]*\)/g, '');
  // 글을 칸으로 나눈다: 표에서 복사하면 탭, CSV 파일이면 쉼표
  function cells(text) {
    const lines = String(text || '').replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
    if (/\t/.test(lines)) return lines.split('\n').map(l => l.split('\t').map(x => x.trim().replace(/^"([\s\S]*)"$/, '$1')));
    const rows = [[]]; let cur = '', q = false;
    for (let i = 0; i < lines.length; i++) { const c = lines[i]; if (q) { if (c === '"') { if (lines[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; } else if (c === '"' && !cur.trim()) { q = true; cur = ''; } else if (c === ',') { rows[rows.length - 1].push(cur.trim()); cur = ''; } else if (c === '\n') { rows[rows.length - 1].push(cur.trim()); cur = ''; rows.push([]); } else cur += c; }
    rows[rows.length - 1].push(cur.trim()); return rows;
  }
  // 이 줄이 제목 줄이면 어느 칸이 무엇인지. 제목이 두 줄로 나뉜 표는 두 줄을 이어서 본다
  function columns(h) {
    const find = (re, not) => h.findIndex(x => x && re.test(x) && !HEAD.skip.test(x) && !(not && not.test(x)));
    const c = { date: find(HEAD.date), time: find(HEAD.time), out: find(HEAD.out, HEAD.not), inn: find(HEAD.inn, new RegExp(`출금|${HEAD.not.source}`)), amt: find(HEAD.amt), dir: find(HEAD.dir), state: find(HEAD.state), bal: h.findIndex(x => HEAD.bal.test(x)) };
    if (c.date < 0 || (c.amt < 0 && c.out < 0 && c.inn < 0)) return null;
    return { ...c, card: c.out < 0 && c.inn < 0 && h.some(x => /가맹점|이용하신곳|승인번호|할부/.test(x)), names: NAME.map(re => h.findIndex(x => re.test(x))).filter((x, k, a) => x >= 0 && x !== c.date && a.indexOf(x) === k), how: h.map((x, i) => (/^(?:거래)?구분$|^거래유형$|^적요$|^거래내용$/.test(x) ? i : -1)).filter(i => i >= 0), head: h.join('|') };
  }
  // 은행 하나가 계좌 여러 개를 한 표에 담아 주기도 한다. 제목 줄이 다시 나올 때마다 새 덩어리로 읽는다. map은 사람이 직접 고른 칸
  function table(rows, hint = '', map = null, today = U.today()) {
    if (!Array.isArray(rows)) rows = cells(rows);
    const heads = [];
    if (map) heads.push({ at: map.at - 1, col: { time: -1, dir: -1, state: -1, bal: -1, card: false, how: [], ...map, names: map.name >= 0 ? [map.name] : [], head: `직접|${map.key}` } });
    else for (let i = 0; i < rows.length; i++) {
      if (!heads.length && i > 80) break; const a = (rows[i] || []).map(flat); if (a.filter(Boolean).length < 3 || cellDay(rows[i].find(x => x))) continue;
      let col = columns(a); const under = (rows[i + 1] || []).map(flat); if (col && col.out < 0 && col.inn < 0 && under.some(x => HEAD.out.test(x)) && under.some(x => HEAD.inn.test(x)) && !cellDay(rows[i + 1].find(x => x)) && !columns(under)) col = null;      // '거래금액' 아래에 '출금'과 '입금'이 나뉜 제목
      if (!col && rows[i + 1]) { const b = rows[i + 1].map(flat); if (!cellDay(rows[i + 1].find(x => x)) && b.some(x => HEAD.out.test(x) || HEAD.inn.test(x) || HEAD.date.test(x))) { const two = columns(Array.from({ length: Math.max(a.length, b.length) }, (_, k) => (b[k] && b[k] !== a[k] ? (HEAD.date.test(a[k] || '') || HEAD.out.test(b[k]) || HEAD.inn.test(b[k]) ? b[k] : `${a[k] || ''}${b[k]}`) : a[k] || ''))); if (two) { heads.push({ at: i + 1, top: i, col: two }); i++; continue; } } }
      if (!col) col = columns(a); if (col) heads.push({ at: i, top: i, col });
    }
    const list = []; let who = null, tail = '', owner = '', end = 0;
    heads.forEach((h, n) => {
      const { col, at } = h, last = n + 1 < heads.length ? heads[n + 1].top : rows.length, top = `${n ? '' : hint}\n${rows.slice(end, Math.max(end, h.top == null ? at + 1 : h.top)).map(r => r.join(' ')).join('\n')}`.replace(/거래내역|이용내역|입출금|_/g, ' ');
      who = whoOf(` ${top} `) || WHO.find(w => new RegExp(w[0].replace('뱅크', '\\s*뱅크'), 'i').test(top)) || who; const no = /[\d*]{2,6}(?:-[\d*]{2,7}){2,3}(?![\d*-])|(?:^|\D)\d{10,14}(?!\d)/.exec(top); if (no) tail = no[0].replace(/\D/g, '').slice(-4);
      owner = (/(?:성명|예금주명?|고객명|이름)\s*[:：]?\s*([가-힣][가-힣*]{1,4})/.exec(top) || [])[1] || owner; const me = owner && new RegExp(`${owner.length < 3 ? '^' : ''}${owner.replace(/\*/g, '[가-힣]')}${owner.length < 3 ? '$' : ''}`);
      const body = rows.slice(at + 1, last), val = (r, k) => (k >= 0 ? r[k] : ''), minus = col.amt >= 0 && body.some(r => (cellNum(val(r, col.amt)) || 0) < 0); let stop = 0;
      body.forEach((r, j) => {
        const date = cellDay(val(r, col.date), today); if (!date) return; stop = j + 1;
        const o = cellNum(val(r, col.out)) || 0, i = cellNum(val(r, col.inn)) || 0, a = cellNum(val(r, col.amt)) || 0, d = String(val(r, col.dir) || ''); let amount = 0, kind = 'expense', cancel = /취소/.test(String(val(r, col.state) || '') + d), undo = false;
        if (o || i) { amount = Math.abs(o || i); kind = o ? 'expense' : 'income'; if ((o || i) < 0) { undo = true; kind = o ? 'income' : 'expense'; } }      // 출금 칸의 음수는 취소되어 돌아온 돈
        else if (a) { amount = Math.abs(a); if (col.card) cancel = cancel || a < 0; else if (/출금|지급|결제|보낸|이체출|사용/.test(d)) kind = 'expense'; else if (/입금|받은|이자/.test(d)) kind = 'income'; else kind = minus ? (a < 0 ? 'expense' : 'income') : 'expense'; if (!col.card && a < 0) kind = 'expense'; }
        if (!amount) return;
        const said = col.names.map(k => String(r[k] == null ? '' : r[k]).replace(/\s+/g, ' ').trim()).filter(x => x && x !== '-' && cellNum(x) === null && !cellDay(x)), name = (said.find(x => !PLAIN.test(x.replace(/\s/g, ''))) || said[0] || '').replace(/\(주\)|㈜|주식회사/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 30);
        list.push({ sheet: true, amount, foreign: null, date, dated: true, time: cellTime(val(r, col.time)) || cellTime(val(r, col.date)), kind, cancel: cancel && (col.card || kind === 'expense'), name, how: [...col.how.map(k => String(r[k] == null ? '' : r[k]).trim()).filter(Boolean), undo ? '취소' : ''].join(' ').trim(), bal: cellNum(val(r, col.bal)), mine: !!me && me.test(norm(name)), who, from: who && tail ? `${who[0]}|${tail}` : `표|${who ? who[0] : ''}|${tail}|${col.head.slice(0, 40)}`, label: [who ? who[0] : '', tail].filter(Boolean).join(' ') });
      });
      if (stop) end = at + 1 + stop;
    });
    return list.length ? list : null;
  }
  // 제목 줄을 알아보지 못한 표에서, 칸에 든 값으로 어느 칸이 무엇인지 어림한다. 사람이 확인하고 고친다
  function sniff(rows, today = U.today()) {
    if (!Array.isArray(rows)) rows = cells(rows);
    const n = Math.min(60, Math.max(0, ...rows.map(r => r.length))), at = rows.findIndex(r => r.some(x => cellDay(x, today)) && r.some(x => { const v = cellNum(x); return v !== null && Math.abs(v) >= 1 && !cellDay(x, today); })); if (at < 0 || n < 2) return null;
    const body = rows.slice(at, at + 200).filter(r => r.some(x => cellDay(x, today))), rate = (k, f) => body.filter(r => f(r[k])).length / body.length, cols = Array.from({ length: n }, (_, k) => ({ k, day: rate(k, x => !!cellDay(x, today)), num: rate(k, x => cellNum(x) !== null && !cellDay(x, today)), text: rate(k, x => /[가-힣A-Za-z]{2}/.test(String(x || ''))), kinds: new Set(body.map(r => r[k])).size, title: at ? flat(rows[at - 1][k]) : '', demo: [...new Set(body.map(r => String(r[k] == null ? '' : r[k]).trim()).filter(Boolean))].slice(0, 2) })).filter(c => c.demo.length);
    const best = (f, skip = []) => { const x = cols.filter(c => !skip.includes(c.k)).sort((a, b) => f(b) - f(a))[0]; return x && f(x) > 0 ? x.k : -1; }, date = best(c => c.day), nums = cols.filter(c => c.num > .1 && c.k !== date && !/잔액|번호/.test(c.title)), name = best(c => c.text * (1 + Math.min(1, c.kinds / 10)), [date]);
    // 부호가 섞인 칸이 있으면 그 칸 하나가 금액이다. 없으면 한 줄에 한쪽만 적힌 두 칸을 나간 돈과 들어온 돈으로 본다. 둘 다 아니면 첫 숫자 칸(뒤의 것은 잔액일 때가 많다)
    const val = (r, k) => cellNum(r[k]) || 0, sign = nums.find(c => body.some(r => val(r, c.k) < 0)); let amt = sign ? sign.k : -1, out = -1, inn = -1;
    if (!sign) { for (const a of nums) for (const b of nums) if (out < 0 && a.k < b.k && body.filter(r => !val(r, a.k) !== !val(r, b.k)).length > body.length * .9) { const turn = HEAD.inn.test(a.title) || HEAD.out.test(b.title); out = turn ? b.k : a.k; inn = turn ? a.k : b.k; } if (out < 0 && nums.length) amt = nums[0].k; }
    return { at, cols, date, out, inn, amt, name, key: `${n}|${(rows[at - 1] || []).map(flat).join('|').slice(0, 60)}` };
  }
  // 붙여 넣은 글이 표이면 표로, 아니면 문자로 읽는다
  const any = (text, today) => (/\t|^[^\n]*(?:일시|일자|날짜|거래일|이용일)[^\n]*,/m.test(String(text || '')) && table(text)) || read(text, today);

  // 금액 칸이나 메모 칸에 붙여 넣은 글이 문자인지
  const looks = s => String(s || '').length >= 14 && ((/승인|출금|입금|결제|사용|취소|체크카드|발신\]/.test(s) && MONEY.test(s)) || (/\t/.test(s) && !!table(s)));
  // 문자에 적힌 카드·은행과 이름이 맞는 계좌. 승인 문자는 카드 계좌를, 입출금 문자는 통장을 먼저 본다
  function account(r, accts) {
    if (!r || !r.who) return null;
    const has = s => { const n = norm(s || ''); return r.who.some(w => n.includes(norm(w))); }, cur = a => (r.foreign && !r.amount ? a.currency === r.foreign.cur : a.currency === 'KRW');
    const hit = accts.filter(a => has(a.name)); if (hit.length) return (hit.find(cur) || hit[0]).id;
    // 이름에 없으면 계좌를 만들 때 고른 은행으로. 같은 은행 계좌가 둘 이상이면 고르지 않고 묻는다
    const by = accts.filter(a => cur(a) && has(a.bank) && !/증권|생명|화재|해상|보험|라이프/.test(a.bank)); return by.length === 1 ? by[0].id : null;
  }
  return { names, learn, guess, read, table, sniff, cells, any, looks, account, role, bankIn, norm, loose };
})();
/* 계좌를 만들 때 고르는 은행·증권사·카드사. 나라 밖 말로는 바꾸지 않는 이름이라 여기에 둔다 */
const PLACES = {
  bank: ['KB국민', '신한', '우리', '하나', 'NH농협', 'IBK기업', '카카오뱅크', '토스뱅크', '케이뱅크', 'SC제일', '새마을금고', '신협', '우체국', '수협', 'iM뱅크', '부산은행', '경남은행', '광주은행', '전북은행', '제주은행', 'KDB산업', '씨티'],
  sec: ['토스증권', '키움증권', '미래에셋증권', '한국투자증권', '삼성증권', 'NH투자증권', 'KB증권', '신한투자증권', '카카오페이증권', '하나증권', '대신증권', '메리츠증권', '한화투자증권', '유안타증권', 'LS증권', 'DB증권', 'iM증권', '교보증권', '신영증권', '유진투자증권', 'SK증권', '우리투자증권'],
  card: ['신한카드', '삼성카드', '현대카드', 'KB국민카드', '롯데카드', '하나카드', '우리카드', 'NH농협카드', 'BC카드', 'IBK기업카드'],
  ins: ['삼성생명', '한화생명', '교보생명', '신한라이프', '삼성화재', '현대해상', 'DB손해보험', 'KB손해보험'],
  pay: ['네이버페이', '카카오페이', '토스', '페이코', '쿠팡페이', '삼성페이', '티머니', '컬쳐랜드', '지역화폐'],
};
