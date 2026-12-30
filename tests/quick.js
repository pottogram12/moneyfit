/* 빨리 적기 규칙 테스트: 카드·은행 문자 읽기, 이름으로 카테고리 고르기, 자주 적는 이름
   실제 문자가 아니라 알려진 형식대로 지어낸 문자다.   node tests/quick.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
global.document = {}; global.window = global; global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const D = path.join(process.env.APP || path.join(__dirname, '..'), 'js') + '/';
vm.runInThisContext(['util', 'holiday', 'term', 'store', 'quick'].map(f => fs.readFileSync(D + f + '.js', 'utf8')).join('\n;\n') + ';globalThis.X={U,Quick,DEFAULT_CATEGORIES}');
const { U, Quick, DEFAULT_CATEGORIES: C } = X, T = '2026-12-30'; let ok = 0, bad = 0;
const check = (n, a, b) => { if (JSON.stringify(a) === JSON.stringify(b)) ok++; else { bad++; console.log('실패', n, '\n  얻음', JSON.stringify(a), '\n  기대', JSON.stringify(b)); } };

/* ---------- 문자 읽기: [금액, 날짜, 이름, 종류, 취소] ---------- */
const W = '[Web발신]\n', L = [
  [W + '신한카드(1234)승인 홍*동 12,000원(일시불)12/28 14:30 스타벅스 누적1,234,567원', 12000, '2026-12-28', '스타벅스'],
  [W + 'KB국민카드1*2*승인\n홍*동님\n4,500원 일시불\n12/28 09:12\nGS25역삼점\n누적 523,000원', 4500, '2026-12-28', 'GS25역삼점'],
  ['[신한카드(0330)승인] 김*욱 - 승인금액: 12,623원(일시불) - 승인일시: 12/07 09:09 - 가맹점명: 구름상점 - 누적금액: 631,799원 [신한카드 1544-7000]', 12623, '2026-12-07', '구름상점'],
  [W + 'KB국민체크(1169)\nG*K님\n11/14 11:36\n68,990원\n쿠팡(쿠페이) 사용', 68990, '2026-11-14', '쿠팡(쿠페이)'],
  [W + '메가커피\n12,800원 승인\n홍*동 롯데1234\n일시불 11/10 09:27\n누적1,000,000원', 12800, '2026-11-10', '메가커피'],
  [W + '삼성1234승인 홍*동\n12,300원 일시불\n11/22 14:05 구름카페강남점\n누적1,234,567원', 12300, '2026-11-22', '구름카페강남점'],
  [W + '현대카드Z everyday 승인\n홍*동\n10,000원 일시불\n12/27 17:10\n모바일티머니\n누적250,000원', 10000, '2026-12-27', '모바일티머니'],
  ['현대카드 M 승인 홍*동 15,000원 일시불 이마트 누적 2,000,000원', 15000, T, '이마트'],
  [W + '우리(1234)승인\n홍*동님\n9,600원 일시불\n12/20 09:41\n세븐일레븐롯데월드점\n누적금액 1,234,567원', 9600, '2026-12-20', '세븐일레븐롯데월드점'],
  [W + '하나1*2*승인\n홍*동님\n3개월\n330,000원\n12/21 20:10\n롯데쇼핑(주)\n누적 1,330,000원', 330000, '2026-12-21', '롯데쇼핑'],
  [W + 'NH농협카드 1234 승인\n홍*동\n9,800원 일시불\n12/22 12:00\n우리사랑동물병원\n총누적 98,000원', 9800, '2026-12-22', '우리사랑동물병원'],
  [W + '[KB]12/28 08:59\n123456**789\n스타벅스\n체크카드출금\n12,500\n잔액1,234,567', 12500, '2026-12-28', '스타벅스'],
  [W + '신한12/28 08:59\n110-***-123456\n출금 12,500\n잔액 1,234,567\n스타벅스', 12500, '2026-12-28', '스타벅스'],
  [W + '신한12/25 09:00\n110-***-123456\n입금 2,850,000\n잔액 4,234,567\n구름상사급여', 2850000, '2026-12-25', '구름상사급여', 'income'],
  ['[카카오뱅크]\n홍*동(1234)\n12/30 08:59\n출금 12,500원\n스타벅스\n잔액 1,234,567원', 12500, T, '스타벅스'],
  [W + 'BC카드(1234)승인 홍*동 8,000원 일시불 01/02 08:00 한솥도시락', 8000, '2026-01-02', '한솥도시락'],
  [W + '삼성카드 승인 홍**님 2026/12/07 09:09:31 ₩19,800 (주)다이소 판교점', 19800, '2026-12-07', '다이소 판교점'],
  [W + '롯데카드 9*8*승인\n홍*동\n1,234,000원 12개월\n12/24 19:20\n하이마트 잠실점\n누적5,234,000원', 1234000, '2026-12-24', '하이마트 잠실점'],
  [W + 'IBK기업은행 12/29 18:00 출금 50,000원 잔액 150,000원 김영희', 50000, '2026-12-29', '김영희'],
  [W + '[우체국]12월 29일 18:00 출금 7,000원 구름교통', 7000, '2026-12-29', '구름교통'],
  [W + '신한카드(1234)매출취소 홍*동 29,902원 12/12 네이버페이', 29902, '2026-12-12', '네이버페이', 'expense', true],
  [W + 'KB국민카드1234승인취소\n홍*동님\n4,500원\n12/28 10:12\nGS25역삼점', 4500, '2026-12-28', 'GS25역삼점', 'expense', true],
  ['스타벅스에서 6,500원 결제했어요', 6500, T, '스타벅스'], ['12/16 점심 김밥천국 8000원', 8000, '2026-12-16', '점심 김밥천국'],
  [W + '우리카드(1234)승인 홍*동 3,000원 일시불 02/29 10:00 구름상점', 3000, T, '구름상점'],                 // 없는 날짜면 오늘로
];
L.forEach(([s, ...w]) => { const r = Quick.read(s, T)[0]; check(s.slice(0, 40).replace(/\n/g, ' '), r && [r.amount, r.date, r.kind === 'x' ? '' : r.name, r.kind, r.cancel], [w[0], w[1], w[2], w[3] || 'expense', !!w[4]]); });
// 새해 첫날에 지난해 12월 문자를 붙여 넣으면 지난해로, 누적 금액은 어떤 순서로도 쓰지 않는다
check('해가 바뀐 뒤 12월 문자', Quick.read(L[0][0], '2027-01-02')[0].date, '2026-12-28');
L.forEach(([s, a]) => check('누적·잔액을 금액으로 읽지 않음', Quick.read(s.replace(/\n/g, ' '), T)[0].amount, a));
[['USD 12.34', 'USD', 12.34], ['12,205엔 (JP)', 'JPY', 12205], ['4.48달러', 'USD', 4.48], ['US$1,299.00', 'USD', 1299], ['VND 46,000.00', 'VND', 46000]].forEach(([s, cur, n]) => { const r = Quick.read(`${W}신한체크해외승인 홍*동 ${s} 12/03 10:11 NETFLIX.COM`, T)[0]; check('해외 문자로 알아봄 ' + s, Quick.looks(`${W}신한체크해외승인 홍*동 ${s} 12/03 10:11`), true); check('해외 ' + s, r && [r.amount, r.foreign, r.date, r.name], [0, { cur, amount: n }, '2026-12-03', 'NETFLIX.COM']); });
check('세 통을 한꺼번에', Quick.read(L.slice(0, 2).map(x => x[0]).join('\n') + '\n' + L[4][0], T).map(r => r.amount), [12000, 4500, 12800]);
['안녕하세요 내일 3시에 봐요', '', '인증번호 [123456]를 입력해 주세요', '12/30 08:59', null].forEach(s => { check('문자가 아닌 글: ' + s, Quick.read(s, T), []); check('붙여넣기로 알아보지 않음: ' + s, Quick.looks(s), false); });
L.filter(([s]) => !s.startsWith('12/16')).forEach(([s]) => check('붙여넣기로 알아봄: ' + s.slice(10, 40), Quick.looks(s), true));
['12,500', '12500원', '점심 김밥', '이마트 장보기'].forEach(s => check('보통 글은 그대로 붙임: ' + s, Quick.looks(s), false));
const A = [{ id: 'a', name: '월급 통장', currency: 'KRW' }, { id: 'b', name: '신한카드', currency: 'KRW' }, { id: 'c', name: '국민 체크', currency: 'KRW' }, { id: 'd', name: '카뱅', currency: 'KRW' }];
check('카드 이름으로 계좌 고르기', [0, 1, 3, 4, 7].map(i => Quick.account(Quick.read(L[i][0], T)[0], A)), ['b', 'c', 'c', null, null]);
// 은행 이름이 있는 알림과 없는 알림. 실제로 쓰이는 모양에 지어낸 내용을 넣었다
const KB = '[카카오뱅크] 12/30 11:07\n홍*동님(1234)계좌\n입금 150,000원\n(구름상사인건비)', HN = '2026.12.30 07:35:20\n구름편의점별빛점\n출금 3,100원', pick = r => [r.amount, r.date, r.time, r.kind, r.name, r.label];
check('카카오뱅크 입금', Quick.read(KB, T).map(pick), [[150000, T, '11:07', 'income', '구름상사인건비', '카카오뱅크 1234']]); check('은행 이름이 없는 출금', Quick.read(HN, T).map(pick), [[3100, T, '07:35', 'expense', '구름편의점별빛점', '']]);
[['빈 줄로', '\n\n'], ['그냥 이어서', '\n']].forEach(([n, j]) => { check('두 통을 ' + n, Quick.read(KB + j + HN, T).map(r => r.amount), [150000, 3100]); check('순서를 바꿔 ' + n, Quick.read(HN + j + KB + j + HN.replace('3,100', '3,300'), T).map(r => [r.amount, r.kind]), [[3100, 'expense'], [150000, 'income'], [3300, 'expense']]); });
check('컴퓨터 카카오톡에서 복사한 머리말', Quick.read(`[카카오뱅크] [오전 11:07] ${KB}\n[하나은행] [오전 7:35] ${HN}`, T).map(r => [r.amount, r.name]), [[150000, '구름상사인건비'], [3100, '구름편의점별빛점']]);
const key = s => Quick.read(s, T)[0].from; check('은행 이름이 없어도 같은 모양이면 같은 곳', [key(HN), key('2027.01.02 21:15:00\n김밥천국 별빛점\n출금 12,000원'), key('2027.01.05 09:00:00\n홍길동\n입금 1,234,567원')].every((x, i, a) => x === a[0] && /^모양/.test(x)), true); check('모양이 다르면 다른 곳', key(HN) !== key('12/30 07:35 출금 3,100원 구름편의점'), true);
check('끝자리가 다르면 다른 곳', [key(KB), key(KB.replace('1234', '1111')), key(L[0][0]), key(L[11][0])], ['카카오뱅크|1234', '카카오뱅크|1111', '신한|1234', 'KB국민|789']); check('문자에 내 이름만 있으면', [Quick.read(KB.replace('구름상사인건비', '홍길동'), T)[0].mine, Quick.read(KB, T)[0].mine], [true, false]);
check('오후 시각', Quick.read('[우체국]12월 29일 오후 6:05 출금 7,000원 구름교통', T)[0].time, '18:05');

/* ---------- 거래내역 표 ---------- */
const row = r => [r.date, r.time, r.kind, r.amount, r.name, r.cancel], tsv = a => a.map(r => r.join('\t')).join('\n');
const K = [['카카오뱅크 거래내역'], ['성명', '홍길동'], ['계좌번호', '3333-00-0001234'], [], ['거래일시', '구분', '거래금액', '거래 후 잔액', '거래구분', '내용', '메모'], ['2026.12.30 11:07:33', '입금', '150,000', '1,150,000', '일반입금', '구름상사인건비', ''], ['2026.12.29 19:02:44', '출금', '-12,500', '1,000,000', '체크카드결제', '(주)구름커피별빛점', ''], ['2026.12.28 09:00:00', '출금', '-300,000', '1,012,500', '일반이체', '홍길동', '옮기기']];
check('카카오뱅크 표', Quick.table(tsv(K)).map(row), [['2026-12-30', '11:07', 'income', 150000, '구름상사인건비', false], ['2026-12-29', '19:02', 'expense', 12500, '구름커피별빛점', false], ['2026-12-28', '09:00', 'expense', 300000, '홍길동', false]]); check('표와 문자가 같은 계좌로 이어짐', [Quick.table(tsv(K))[0].from, Quick.table(tsv(K)).map(r => r.mine)], ['카카오뱅크|1234', [false, false, true]]);
check('토스뱅크 표', Quick.table(tsv([['거래 일시', '적요', '거래 유형', '거래 기관', '계좌번호', '거래 금액', '거래 후 잔액', '메모'], ['2026.12.30 10:00:00', '구름마트', '체크카드결제', '', '', '-32,000', '1,000', ''], ['2026.12.30 09:00:00', '이자', '이자입금', '', '', '12', '33,000', '']]), '토스뱅크_거래내역.xlsx').map(r => [...row(r), r.who[0]]), [['2026-12-30', '10:00', 'expense', 32000, '구름마트', false, '토스뱅크'], ['2026-12-30', '09:00', 'income', 12, '이자', false, '토스뱅크']]);
check('출금과 입금이 따로 있는 표', Quick.table('거래일자,거래시간,적요,보낸분/받는분,출금액(원),입금액(원),거래후잔액(원)\n20261230,07:35:20,체크카드,구름편의점,"3,100",0,"97,480"\n20261229,18:00:00,타행이체,,0,"100,000","100,000"\n합계,,,,"3,100","100,000",\n').map(row), [['2026-12-30', '07:35', 'expense', 3100, '구름편의점', false], ['2026-12-29', '18:00', 'income', 100000, '타행이체', false]]);
check('찾으신 금액, 맡기신 금액', Quick.table(tsv([['거래일', '적요', '찾으신금액', '맡기신금액', '남은금액', '기재내용'], ['2026/12/30', '체크', '5,000', '', '1', '커피집'], ['2026/12/29', '급여', '', '2,000,000', '5,001', '구름상사']])).map(row), [['2026-12-30', '', 'expense', 5000, '커피집', false], ['2026-12-29', '', 'income', 2000000, '구름상사', false]]);
check('카드 이용내역과 취소', Quick.table(tsv([['이용일', '이용카드', '가맹점명', '이용금액', '할부', '상태'], ['2026.12.21', '1234', '별빛서점', '23,400원', '일시불', '승인'], ['2026.12.20', '1234', '쿠팡', '45,000원', '일시불', '취소'], ['2026.12.19', '1234', '쿠팡', '-9,000원', '일시불', '승인']])).map(row), [['2026-12-21', '', 'expense', 23400, '별빛서점', false], ['2026-12-20', '', 'expense', 45000, '쿠팡', true], ['2026-12-19', '', 'expense', 9000, '쿠팡', true]]);
check('엑셀이 날짜를 숫자로 주어도', Quick.table([['거래일시', '거래금액', '내용'], ['46386.4632', '-3100', '씨유']]).map(row), [['2026-12-30', '11:07', 'expense', 3100, '씨유', false]]); check('따옴표와 줄바꿈이 든 CSV', Quick.table('거래일시,내용,거래금액\n2026-12-30,"가게, ""본점""","-1,000"\n').map(row), [['2026-12-30', '', 'expense', 1000, '가게, "본점"', false]]);
check('제목 줄이 없거나 표가 아니면', [Quick.table('2026.12.30\t1,000\t가게'), Quick.table('안녕'), Quick.table('')], [null, null, null]); check('문자인지 표인지 알아서', [Quick.any(tsv(K), T).length, Quick.any(KB, T).length, Quick.any('승인일시: 12/07, 신한카드(1234)승인 5,000원 구름상점', T).length, Quick.looks(tsv(K))], [3, 1, 1, true]);
// 아무 글이나 넣어도 멈추거나 오래 걸리지 않는다
let seed = 7; const R = n => (seed = (seed * 1103515245 + 12345) % 2147483648) % n, bits = [...'0123456789,원*/:()[]-\n ', '승인', '신한카드', '홍*동', '누적', '12/30', '08:59', '12,500원', '스타벅스', '[Web발신]', 'USD', '취소', '잔액'];
const t0 = Date.now(); for (let i = 0; i < 20000; i++) { const s = Array.from({ length: 1 + R(60) }, () => bits[R(bits.length)]).join(''); for (const r of Quick.read(s, T)) if (!(r.amount >= 0) || !/^\d{4}-\d\d-\d\d$/.test(r.date) || r.date > U.addDays(T, 1) && !/20\d\d/.test(s) || r.name.length > 30 || /[\u0001\u0002]/.test(r.name)) { bad++; console.log('실패 마구 섞은 글', JSON.stringify(s), r); break; } } check('마구 섞은 글 2만 개를 10초 안에', Date.now() - t0 < 10000, true);
check('아주 긴 글', (() => { const t = Date.now(); Quick.read('승인 '.repeat(9000) + '1,'.repeat(9000), T); return Date.now() - t < 1000; })(), true);

/* ---------- 이름으로 카테고리 ---------- */
Object.entries({
  c_cafe: '스타벅스강남점 메가커피 동네빵집 학원간식 배스킨라빈스 투썸플레이스', c_shop: '스마트스토어 하이마트잠실 쿠팡(쿠페이) 무신사 현대백화점 유니클로', c_food: '이마트판교 CU역삼점 GS25 세븐일레븐롯데월드점 쿠팡이츠 김밥천국 점심 외식 술 외출밥 맥도날드 호프집 이마트24 농협하나로마트 우아한형제들 피자 장보기 회식',
  c_pet: '우리사랑동물병원 강아지사료', c_trans: 'KTX 카카오T택시 S-OIL 에쓰오일 주차장 모바일티머니 지하철 하이패스 GS칼텍스', c_home: 'KT통신 휴대폰 아파트관리비 전기요금 SKT 월세', c_edu: '스터디카페 교보문고 영어학원', c_fun: 'PC방 롯데월드 넷플릭스 NETFLIX.COM CGV 키즈카페',
  c_insu: '삼성화재 한화생명 자동차세', c_life: '올리브영 다이소 미용실 기저귀 생필품', c_health: '치과 약국 서울내과 헬스장', c_gift: '축의금 부조금 조카용돈 생일선물 화환', c_travel: '여행숙소 대한항공 에어비앤비', c_fee: '카드연회비 이체수수료',
}).forEach(([id, s]) => s.split(' ').forEach(n => check('카테고리 ' + n, (Quick.guess(n, 'expense', C, new Map()) || {}).id, id)));
['FOCUS', '구름상점', 'ㅁㄴㅇ', '', '김영희'].forEach(n => check('모르는 이름은 고르지 않음: ' + n, Quick.guess(n, 'expense', C, new Map()), null));
check('급여', Quick.guess('구름상사급여', 'income', C, new Map()).id, 'i_salary');
const tx = (memo, categoryId, o = {}) => ({ kind: 'expense', memo, categoryId, accountId: 'a', amount: 5000, currency: 'KRW', krw: 5000, date: T, ...o });
const past = Quick.learn([tx('스타벅스', 'c_gift'), tx('스타벅스', 'c_cafe'), tx('이마트', 'c_life'), tx('김', 'c_pet')], 'expense', C);
check('전에 적은 대로가 먼저', Quick.guess('스타벅스', 'expense', C, past), { id: 'c_gift', by: 'past' }); check('지점 이름이 붙어도', Quick.guess('이마트 성남점', 'expense', C, past).id, 'c_life'); check('한 글자 이름은 앞부분으로 보지 않음', Quick.guess('김밥천국', 'expense', C, past).id, 'c_food');
check('지운 카테고리는 고르지 않음', Quick.guess('스타벅스', 'expense', C.filter(c => c.id !== 'c_cafe'), new Map()), null); check('카테고리 이름이 메모에 들어 있을 때', Quick.guess('광고비 12월', 'expense', [{ id: 'z', name: '광고·홍보', type: 'expense' }], new Map()).id, 'z');

/* ---------- 자주 적는 이름 ---------- */
const day = n => U.addDays(T, -n), N = [...[32000, 41000, 28000].map((a, i) => tx('이마트', 'c_food', { amount: a, date: day(i * 7) })), ...[1, 2, 3, 4].map(i => tx('버스', 'c_trans', { amount: 1500, date: day(i) })), tx('한 번', 'c_etc_e'), ...[0, 1, 2].map(i => tx('옛날', 'c_food', { date: day(400 + i) })), ...[0, 1, 2].map(i => tx('월세', 'c_home', { rid: 'q', date: day(i * 30) }))];
const top = Quick.names(N, 'expense', T); check('자주 적은 이름이 앞, 요즘 한 번 적은 이름이 뒤, 고정 지출은 빼고', top.map(x => x.name), ['버스', '이마트', '한 번']); check('늘 같은 금액이면 금액까지', top.map(x => x.amount), [1500, null, null]);
const P = [5500, 6500, 5500, 6500, 5500, 7000].map((a, i) => tx('점심', 'c_food', { amount: a, date: day(i) })); check('두 번 이상 같았던 금액을 자주 쓴 순서로', Quick.names(P, 'expense', T)[0].amounts, [5500, 6500]); check('많아도 8개까지', Quick.names(Array.from({ length: 40 }, (_, i) => tx('가게' + i, 'c_food')), 'expense', T).length, 8);
check('한 달 넘은 한 번짜리는 빼기', Quick.names([tx('옛 가게', 'c_food', { date: day(40) })], 'expense', T), []);
check('치는 동안 비슷한 이름(오래된 것도)', Quick.names(N, 'expense', T, '옛').map(x => x.name), ['옛날']); check('한 번만 적은 것도 치면 나옴', Quick.names(N, 'expense', T, '한').map(x => x.name), ['한 번']); check('없는 이름', Quick.names(N, 'expense', T, '없음'), []);
console.log(`${ok}/${ok + bad} 통과`); process.exit(bad ? 1 : 0);
