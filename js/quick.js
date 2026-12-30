/* ===== 빨리 적기 =====
   자주 적는 이름, 이름으로 카테고리 고르기, 카드·은행 문자 읽기.
   정해 둔 규칙으로만 계산한다. 문자 내용은 저장하지도 보내지도 않는다 */
const Quick = (() => {
  const norm = s => String(s || '').toLowerCase().replace(/\(주\)|㈜|주식회사/g, '').replace(/[\s"'`~!@#$%^&*()_+=[\]{}|\\:;<>,.?/\-·]/g, '');

  /* ---------- 자주 적는 이름 ----------
     두 번 이상 적은 이름이 앞에, 요즘 한 번 적은 이름이 뒤에 온다. 요즘 자주 적은 것일수록 앞이다.
     amount: 늘 같은 금액이면 그 금액, amounts: 두 번 이상 같았던 금액들(자주 쓴 순서) */
  function names(txs, kind, today, find = '', max = 8) {
    const key = norm(find), since = U.addDays(today, key ? -1100 : -150), fresh = U.addDays(today, -31), m = new Map();
    for (const t of txs) {
      if (t.kind !== kind || t.rid || t.sid || t.date < since || (!t.memo && (key || kind === 'transfer'))) continue;
      const k = norm(t.memo) || `:${t.categoryId}|${t.amount}`; if (key && !k.includes(key)) continue;
      const e = m.get(k) || m.set(k, { list: [], score: 0 }).get(k);
      e.list.push(t); e.score += .5 ** (Math.max(0, U.daysBetween(t.date, today)) / 30);
    }
    const out = [];
    m.forEach((e, k) => {
      const n = e.list.length; if (k[0] === ':' ? n < 3 : key ? k === key && n < 2 : n < 2 && e.list[0].date < fresh) return;
      e.list.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.createdAt || 0) - (a.createdAt || 0)));
      const t = e.list[0], last = e.list.slice(0, 5), same = last.length >= 3 && last.every(x => x.amount === t.amount && x.currency === t.currency), by = {};
      e.list.slice(0, 40).forEach(x => { if (x.currency === t.currency) by[x.amount] = (by[x.amount] || 0) + 1; });
      out.push({ name: t.memo || '', categoryId: t.categoryId, accountId: t.accountId, toAccountId: t.toAccountId || null, currency: t.currency, amount: same ? t.amount : null,
        amounts: Object.keys(by).filter(x => by[x] > 1).sort((a, b) => by[b] - by[a] || a - b).slice(0, 4).map(Number), rank: key && k.startsWith(key) ? 2 : n > 1 ? 1 : 0, score: e.score });
    });
    return out.sort((a, b) => b.rank - a.rank || b.score - a.score).slice(0, max);
  }

  /* ---------- 이름으로 카테고리 고르기 ----------
     1) 전에 같은 이름으로 적은 것 2) 앞부분이 같은 이름 3) 이름에 카테고리 이름이 들어 있을 때 4) 아래 낱말표 */
  const WORDS = {
    // 위에 있는 줄부터 본다: '동물병원'이 '병원'보다, '하이마트'가 '마트'보다 먼저여야 한다
    expense: [
      ['c_food', /^(?:gs25|cu(?:[^a-z]|$)|씨유|세븐일레븐|이마트24|미니스톱)/],
      ['c_cafe', /간식$/],
      ['c_pet', /동물병원|동물의료|사료|애견|반려|고양이|강아지|펫샵|펫마트|펫프렌즈/],
      ['c_gift', /축의|조의금|부의금|부조금|용돈|경조사|결혼식|장례|돌잔치|선물|꽃집|플라워|화환/],
      ['c_edu', /학원|스터디카페|독서실|등록금|수업료|과외|인강|교재|문제집|참고서|서점|교보문고|영풍문고|알라딘|예스24|yes24|문구|토익|응시료|유치원|어린이집|학습지|학교|도서|태권도/],
      ['c_fun', /pc방|pc카페|피씨방|키즈카페|만화카페|보드게임|영화|cgv|메가박스|롯데시네마|넷플릭스|netflix|유튜브|youtube|디즈니플러스|티빙|왓챠|멜론|스포티파이|노래방|노래연습|볼링|당구|공연|콘서트|뮤지컬|전시|박물관|미술관|게임|닌텐도|플레이스테이션|골프|낚시|캠핑|놀이공원|에버랜드|롯데월드|취미/],
      ['c_shop', /스마트스토어|하이마트|전자랜드|네이버페이|11번가|g마켓|지마켓|옥션|ssg|무신사|지그재그|에이블리|유니클로|탑텐|스파오|나이키|아디다스|신발|옷|의류|백화점|아울렛|알리익스|테무|아마존|쇼핑|쿠팡(?!이츠)/],
      ['c_travel', /호텔|모텔|펜션|숙박|숙소|에어비앤비|airbnb|야놀자|여기어때|항공|진에어|티웨이|공항|면세|여행|투어|리조트|콘도|아고다|부킹닷컴/],
      ['c_insu', /보험|생명$|화재$|국세|지방세|세금|재산세|자동차세|소득세|종부세|주민세|국민연금|과태료|범칙금/],
      ['c_health', /병원|의원|치과|한의|약국|안과|내과|외과|피부과|이비인후과|소아과|산부인과|비뇨|검진|헬스|필라테스|요가|보건소|안경/],
      ['c_home', /월세|관리비|전기요금|전기세|한국전력|한전|도시가스|가스요금|가스비|수도요금|상수도|통신비|통신요금|휴대폰|핸드폰|sk텔레콤|skt|(?:^|[^a-z])kt(?:[^a-z]|$)|lg유플러스|lgu|알뜰폰|인터넷요금/],
      ['c_trans', /택시|카카오t|우버|버스|지하철|교통|티머니|캐시비|코레일|ktx|srt|기차|철도|주유|오일뱅크|칼텍스|sk에너지|soil|에쓰오일|충전소|주차|하이패스|도로공사|톨게이트|통행료|세차|정비|카센터|타이어|쏘카|그린카|따릉이|대리운전|렌터카|렌트카/],
      ['c_cafe', /커피|coffee|카페|cafe|스타벅스|starbucks|투썸|이디야|빽다방|폴바셋|할리스|엔제리너스|파스쿠찌|공차|블루보틀|더벤티|텐퍼센트|탐앤탐스|파리바게|뚜레쥬르|베이커리|제과|빵|도넛|던킨|배스킨|베스킨|설빙|아이스크림|디저트|케이크|간식|와플/],
      ['c_life', /다이소|생활용품|생필품|기저귀|물티슈|세제|휴지|이케아|오늘의집|철물|세탁|크린토피아|빨래방|미용실|이발|헤어|네일|화장품|올리브영/],
      ['c_food', /식당|외식|김밥|국밥|비빔밥|밥집|밥값|밥$|^술$|분식|치킨|통닭|피자|버거|맥도날드|롯데리아|맘스터치|kfc|써브웨이|서브웨이|배달|배민|우아한형제|요기요|쿠팡이츠|반찬|도시락|한솥|본죽|고기|갈비|삼겹|족발|보쌈|곱창|회식|횟집|초밥|스시|국수|냉면|짬뽕|짜장|중국집|반점|마라|떡볶이|순대|라멘|라면|우동|돈까스|돈카츠|파스타|샤브|뷔페|주점|포차|호프|맥주|술집|술값|술자리|이자카야|점심|저녁|아침|식사|편의점|gs25|(?:^|[^a-z])cu(?:[^a-z]|$)|씨유|세븐일레븐|미니스톱|홈플러스|코스트코|트레이더스|컬리|오아시스|(?:^|[^스])마트|시장|정육|과일|채소|야채|슈퍼|장보기|급식|학식|식자재/],
      ['c_fee', /수수료|이자|연회비/],
    ],
    income: [
      ['i_bonus', /상여|보너스|성과급|인센티브/],
      ['i_salary', /급여|월급|임금|봉급/],
      ['i_pocket', /용돈|세뱃돈/],
      ['i_interest', /이자|배당/],
      ['i_sell', /당근|중고|번개장터/],
      ['i_side', /알바|아르바이트|부업|외주|원고료|강의료/],
    ],
  };
  // 최근 기록부터 훑어 이름 → 카테고리 표를 만든다 (기록 창을 열 때 한 번)
  function learn(recent, kind, cats) {
    const ok = new Set(cats.filter(c => c.type === kind).map(c => c.id)), m = new Map(); let n = 0;
    for (const t of recent) { if (t.kind !== kind || !t.memo || !ok.has(t.categoryId)) continue; const k = norm(t.memo); if (k && !m.has(k)) m.set(k, t.categoryId); if (++n >= 6000) break; }
    return m;
  }
  function guess(name, kind, cats, past) {
    const k = norm(name); if (!k) return null;
    if (past && past.has(k)) return { id: past.get(k), by: 'past' };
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
  const NOISE = /^(?:일시불|할부|\d{1,2}개월(?:할부)?|무이자|승인|승인취소|취소|매출취소|부분취소|취소승인|체크카드|신용카드|체크|신용|카드|매출|해외|국내|해외승인|출금|입금|결제|완료|이용|사용|이체|자동이체|체크카드출금|카드출금|결제완료|누적|누적금액|잔액|본인|가족|법인|고객님|님|회원님|알림|안내|승인금액|승인일시|이용일시|이용금액|결제금액|거래금액|거래일시|거래시간|거래구분|가맹점|가맹점명|사용처|이용처|금액|일시|에서|원|krw|비씨|bc)$/i;
  const tidy = s => {
    let w = s.replace(/[\u0001\u0002]/g, ' ').replace(/\(주\)|㈜|주식회사/g, ' ').replace(/\s+/g, ' ').split(' ').map(x => x.replace(/^[\-:,/|·.\])}>"']+|[\-:,/|·[({<"']+$/g, '')).filter(x => x && !NOISE.test(x));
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

  function readOne(raw, today) {
    let s = ` ${raw.replace(/[＊]/g, '*').replace(/[，]/g, ',').replace(/[\u00a0\t]/g, ' ')} `;
    const cancel = /취소/.test(s);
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
    const who = whoOf(s);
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
    return { amount, foreign, date: date || today, dated: !!date, kind: income ? 'income' : 'expense', cancel, name, who };
  }
  // 문자를 여러 통 복사했으면 통마다 하나씩 돌려준다
  function read(text, today = U.today()) {
    return String(text || '').replace(/\r/g, '').slice(0, 6000).split(/\[[^\]\n]*발신\]/).map(x => x.trim()).filter(Boolean).map(x => readOne(x, today)).filter(Boolean);
  }
  // 금액 칸이나 메모 칸에 붙여 넣은 글이 문자인지
  const looks = s => String(s || '').length >= 14 && /승인|출금|입금|결제|사용|취소|체크카드|발신\]/.test(s) && /\d{1,3}(?:,\d{3})+|\d\s*(?:원|엔|달러|유로)|₩|\$|(?:USD|JPY|EUR|CNY|GBP|VND|THB|TWD|HKD|AUD|CAD|SGD|PHP|CHF)/.test(s);
  // 문자에 적힌 카드·은행과 이름이 맞는 계좌. 승인 문자는 카드 계좌를, 입출금 문자는 통장을 먼저 본다
  function account(r, accts) {
    if (!r || !r.who) return null;
    const hit = accts.filter(a => { const n = norm(a.name); return r.who.some(w => n.includes(norm(w))); }); if (!hit.length) return null;
    return (hit.find(a => (r.foreign && !r.amount ? a.currency === r.foreign.cur : a.currency === 'KRW')) || hit[0]).id;
  }
  return { names, learn, guess, read, looks, account, norm };
})();
