"""은행 파일 읽기 검사에 쓰는 파일을 만든다. 이름, 계좌, 금액, 가게는 모두 지어낸 것이다.
사용법: pip install openpyxl msoffcrypto-tool xlwt; python3 tests/files/make.py"""
import openpyxl, io, os, hashlib, struct, msoffcrypto
from msoffcrypto.format.ooxml import OOXMLFile
from msoffcrypto.method.container.ecma376_encrypted import ECMA376Encrypted
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes
D = os.path.dirname(os.path.abspath(__file__)) + '/'
# 카카오뱅크 거래내역의 알려진 모양: 위에 계좌 정보, 11번째 줄이 제목
wb = openpyxl.Workbook(); w = wb.active; w.title = '카카오뱅크 거래내역'
for c, v in {'B2': '카카오뱅크 거래내역', 'B4': '성명', 'C4': '홍길동', 'B5': '계좌번호', 'C5': '3333-00-0001234', 'B6': '예금종류', 'C6': '입출금통장', 'B7': '조회기간', 'C7': '2026.12.01 - 2026.12.30', 'B8': '거래구분', 'C8': '전체'}.items(): w[c] = v
H = ['거래일시', '구분', '거래금액', '거래 후 잔액', '거래구분', '내용', '메모']
R = [('2026.12.30 11:07:33', '입금', '150,000', '1,150,000', '일반입금', '구름상사인건비', ''), ('2026.12.29 19:02:44', '출금', '-12,500', '1,000,000', '체크카드결제', '구름커피별빛점', ''), ('2026.12.29 12:10:05', '출금', '-8,000', '1,012,500', '체크카드결제', '구름김밥', ''), ('2026.12.28 09:00:00', '출금', '-300,000', '1,020,500', '일반이체', '홍길동', '옮기기'), ('2026.12.27 21:15:31', '출금', '-32,000', '1,320,500', '체크카드결제', '(주)구름마트 별빛점', ''), ('2026.12.27 08:01:02', '입금', '5', '1,352,500', '이자', '입출금통장 이자', ''), ('2026.12.25 14:00:00', '출금', '-55,000', '1,352,495', '자동이체', '구름통신요금', '')]
for i, h in enumerate(H): w.cell(11, 2 + i, h)
for k, r in enumerate(R):
    for i, x in enumerate(r): w.cell(12 + k, 2 + i, x)
b = io.BytesIO(); wb.save(b); plain = b.getvalue(); open(D + 'kakao.xlsx', 'wb').write(plain)
o = io.BytesIO(); OOXMLFile(io.BytesIO(plain)).encrypt('000101', o); open(D + 'kakao_lock.xlsx', 'wb').write(o.getvalue())      # 새 방식 (SHA-512, AES-256)
def std(pw, data):                                   # 표준 방식 (SHA-1, AES-128)
    salt = os.urandom(16); h = hashlib.sha1(salt + pw.encode('utf-16le')).digest()
    for i in range(50000): h = hashlib.sha1(struct.pack('<I', i) + h).digest()
    h = hashlib.sha1(h + struct.pack('<I', 0)).digest(); mix = lambda c: hashlib.sha1(bytes((h[i] if i < 20 else 0) ^ c for i in range(64))).digest(); key = (mix(0x36) + mix(0x5c))[:16]
    enc = lambda d: (lambda e: e.update(d) + e.finalize())(Cipher(algorithms.AES(key), modes.ECB()).encryptor())
    ver = os.urandom(16); head = struct.pack('<IIIIIIII', 0x24, 0, 0x660E, 0x8004, 128, 0x18, 0, 0) + 'Microsoft Enhanced RSA and AES Cryptographic Provider\0'.encode('utf-16le')
    info = struct.pack('<HHI', 4, 2, 0x24) + struct.pack('<I', len(head)) + head + struct.pack('<I', 16) + salt + enc(ver) + struct.pack('<I', 20) + enc(hashlib.sha1(ver).digest() + b'\0' * 12)
    return info, struct.pack('<Q', len(data)) + enc(data + b'\0' * (-len(data) % 16))
info, pack = std('000101', plain); o = io.BytesIO(); ECMA376Encrypted(pack, info).write_to(o); open(D + 'kakao_std.xlsx', 'wb').write(o.getvalue())
t = msoffcrypto.OfficeFile(open(D + 'kakao_std.xlsx', 'rb')); t.load_key(password='000101'); x = io.BytesIO(); t.decrypt(x); assert x.getvalue() == plain
# 출금액과 입금액이 따로 있는 CSV(EUC-KR), 표로 된 .xls, 기록이 많은 파일
open(D + 'two.csv', 'wb').write('거래일시,적요,의뢰인/수취인,출금액,입금액,거래후잔액,구분\r\n2026-12-30 07:35:20,체크카드,구름편의점별빛점,"3,100",0,"97,480",출금\r\n2026-12-29 18:00:00,타행이체,별빛상사,0,"100,000","100,000",입금\r\n합계,,,"3,100","100,000",,\r\n'.encode('euc-kr'))
open(D + 'card.xls', 'w', encoding='utf-8').write('<html><body><table><tr><td colspan="6">신한카드 이용내역</td></tr></table><table><tr><th>이용일</th><th>이용카드</th><th>가맹점명</th><th>이용금액</th><th>할부</th><th>상태</th></tr><tr><td>2026.12.21</td><td>본인 1234</td><td>별빛서점</td><td>23,400원</td><td>일시불</td><td>승인</td></tr><tr><td>2026.12.20</td><td>본인 1234</td><td>구름쇼핑</td><td>45,000원</td><td>일시불</td><td>취소</td></tr></table></body></html>')
wb = openpyxl.Workbook(); w = wb.active; w.append(['거래일시', '구분', '거래금액', '내용'])
import datetime as dt
for i in range(600): w.append([dt.datetime(2026, 12, 30, 9) - dt.timedelta(hours=9 * i), '출금', -(1000 + i), f'가게{i % 37}'])
b = io.BytesIO(); wb.save(b); o = io.BytesIO(); OOXMLFile(io.BytesIO(b.getvalue())).encrypt('000101', o); open(D + 'many_lock.xlsx', 'wb').write(o.getvalue())
# 은행마다 다른 모양. 칸 이름은 공개된 설명을 보고 맞췄고 내용은 지어냈다
open(D + 'nh.xls', 'w', encoding='utf-8').write('<html><meta charset="utf-8"><body><table><tr><td colspan="9">농협은행 입출금거래내역조회</td></tr><tr><td>계좌번호</td><td colspan="8">301-0000-5678-01</td></tr><tr><td>예금주명</td><td colspan="8">홍길동</td></tr></table><table><tr><th rowspan="2">순번</th><th rowspan="2">거래일자</th><th colspan="2">거래금액</th><th rowspan="2">거래후잔액</th><th rowspan="2">거래내용</th><th rowspan="2">거래기록사항</th><th rowspan="2">거래점</th><th rowspan="2">거래시간</th></tr><tr><th>출금금액(원)</th><th>입금금액(원)</th></tr><tr><td>1</td><td>2026/12/30</td><td>15,000</td><td></td><td>485,000</td><td>NH체크</td><td>구름서점</td><td>별빛</td><td>18:20:11</td></tr><tr><td>2</td><td>2026/12/29</td><td>-9,900</td><td></td><td>500,000</td><td>NH체크</td><td>별빛문구</td><td>별빛</td><td>12:00:01</td></tr><tr><td>3</td><td>2026/12/28</td><td>9,900</td><td></td><td>490,100</td><td>NH체크</td><td>별빛문구</td><td>별빛</td><td>11:58:40</td></tr><tr><td>4</td><td>2026/12/27</td><td></td><td>500,000</td><td>500,000</td><td>실시간이체</td><td>김별빛</td><td>별빛</td><td>09:00:00</td></tr><tr><td colspan="2">합계</td><td>15,000</td><td>500,000</td><td></td><td></td><td></td><td></td><td></td></tr></table></body></html>')
import xlwt
wb = xlwt.Workbook(encoding='utf-8'); w = wb.add_sheet('거래내역조회')
for i, r in enumerate([['KB국민은행 거래내역조회'], ['계좌번호 : 123456-04-567890'], ['예금주 : 홍길동'], []]):
    for k, x in enumerate(r): w.write(i, k, x)
for k, x in enumerate(['거래일시', '적요', '보낸분/받는분', '송금메모', '출금액', '입금액', '잔액', '거래점', '구분']): w.write(4, k, x)
bal = 5000000
for i in range(700):                                 # 글자 표가 한 기록에 다 들어가지 않을 만큼 넣는다
    a = 1000 + i * 10; bal -= a
    for k, x in enumerate([(dt.datetime(2026, 9, 1, 8) + dt.timedelta(hours=4 * i)).strftime('%Y.%m.%d %H:%M:%S'), '체크카드', f'구름별빛가게 {i}호점' + (' Café' if i % 7 == 0 else ''), '', a if i % 2 else f'{a:,}', 0, bal, '별빛지점', '']): w.write(5 + i, k, x)
wb.save(D + 'old.xls')
wb = openpyxl.Workbook(); w = wb.active; w.title = '하나은행'
for r in [['하나은행 거래내역'], ['계좌번호', '123-910000-11107'], ['예금주', '홍길동'], ['거래일시', '적요', '의뢰인/수취인', '입금', '출금', '거래후잔액', '구분', '거래점', '거래특이사항'], ['2026-12-30 09:10:11', '구름분식', '', 0, 7000, 93000, '체크카드', '별빛', ''], ['2026-12-29 09:10:11', '이체', '김별빛', 100000, 0, 100000, '타행이체', '별빛', ''], ['합계', '', '', 100000, 7000], [], ['계좌번호', '123-910000-22207'], ['거래일시', '적요', '의뢰인/수취인', '입금', '출금', '거래후잔액', '구분', '거래점', '거래특이사항'], ['2026-12-28 10:00:00', '별빛적금', '', 0, 50000, 0, '자동이체', '별빛', '']]: w.append(r)
wb.save(D + 'two.xlsx')
open(D + 'odd.csv', 'w', encoding='utf-8').write('언제,어디서,무엇을,얼마,남음\n2026-12-30,별빛동,구름빵집,-4500,95500\n2026-12-29,별빛동,김별빛,20000,100000\n2026-12-28,별빛동,구름서점,-12000,80000\n')
# 넉 달을 쓴 통장: 카드 당첨금, 내 이름으로 옮긴 돈, 페이 충전, 취소, 대신 낸 돈
wb = openpyxl.Workbook(); w = wb.active; w.title = '카카오뱅크 거래내역'; bal = 200000; rows = []
def put(day, how, name, amount):
    global bal; bal += amount; rows.append([day, '입금' if amount > 0 else '출금', f'{amount:,}', f'{bal:,}', how, name, ''])
for m in (10, 11, 12):
    put(f'2026.{m}.01 09:00:00', '일반입금', '구름상사급여', 1500000); put(f'2026.{m}.02 09:00:00', '일반입금', f'별빛장학금{m}월', 100000)
    for d in range(3, 27):
        put(f'2026.{m}.{d:02d} 08:10:00', '체크카드결제', ['구름커피', '별빛분식', '구름편의점', '달빛상회'][d % 4], -(3000 + d * 100)); put(f'2026.{m}.{d:02d} 08:10:05', '일반입금', '카드 결제 당첨금', 1 + d % 3); put(f'2026.{m}.{d:02d} 08:10:05', '일반입금', '카드 결제 당첨금', 1 + d % 3)
    put(f'2026.{m}.27 10:00:00', '자동이체(기타)', '카카오페이', -300000); put(f'2026.{m}.27 11:00:00', '자동이체(기타)', '카카오페이', -15600); put(f'2026.{m}.27 12:00:00', '자동이체(기타)', '하나오픈홍길동', -50000); put(f'2026.{m}.27 13:00:00', '일반입금', '홍길동', 70000); put(f'2026.{m}.27 14:00:00', '자동이체(기타)', '토스페이충전', -50000)
put('2026.12.28 10:00:00', '체크카드결제', '구름영화관', -14000); put('2026.12.28 10:05:00', '체크카드(기타)', '구름영화관', 14000); put('2026.12.28 11:00:00', '자동이체(기타)', '구름공구', -38700); put('2026.12.28 11:05:00', '일반입금', '김별빛', 38700); put('2026.12.28 12:00:00', '카드출금', 'ATM출금', -50000); put('2026.12.28 13:00:00', 'K-패스 적립금 환급', 'K-패스 적립금 환급', 12300); put('2026.12.28 14:00:00', '체크카드결제', '달빛상회', -3000); put('2026.12.28 14:00:00', '체크카드결제', '달빛상회', -3000)
for r in [[], ['', '카카오뱅크 거래내역'], [], ['', '성명', '홍길동'], ['', '계좌번호', '****-**-***1234'], [], [], [], [], [], ['', '거래일시', '구분', '거래금액', '거래 후 잔액', '거래구분', '내용', '메모']] + [[''] + r for r in rows]: w.append(r)
wb.save(D + 'life.xlsx')
