"""은행 파일 읽기 검사에 쓰는 파일을 만든다. 이름, 계좌, 금액, 가게는 모두 지어낸 것이다.
사용법: pip install openpyxl msoffcrypto-tool; python3 tests/files/make.py"""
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
