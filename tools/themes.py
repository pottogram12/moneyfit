"""테마의 색을 만들어 css/themes.css에 적는다. 사진 테마의 그림(img/t-*.webp, img/h-*.webp)은 tools/photos.py가 만든다.
사용법: python3 tools/themes.py            색은 한 가지 색상(hue)에서 밝기만 바꿔 만든다. 글씨가 읽히는지(명도 대비)도 함께 검사한다"""
import math, json, os
D=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def lin(c): c/=255; return c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4
def gam(c): c=max(0,min(1,c)); return round(255*(12.92*c if c<=.0031308 else 1.055*c**(1/2.4)-.055))
def rgb(h): h=h.lstrip('#'); return tuple(int(h[i:i+2],16) for i in (0,2,4))
def lum(c): r,g,b=[lin(x) for x in (rgb(c) if isinstance(c,str) else c)]; return .2126*r+.7152*g+.0722*b
def contrast(a,b): x,y=sorted((lum(a),lum(b)),reverse=True); return (x+.05)/(y+.05)
def raw(L,C,h):
    a=C*math.cos(math.radians(h)); b=C*math.sin(math.radians(h)); l=(L+.3963377774*a+.2158037573*b)**3; m=(L-.1055613458*a-.0638541728*b)**3; s=(L-.0894841775*a-1.2914855480*b)**3
    return 4.0767416621*l-3.3077115913*m+.2309699292*s,-1.2684380046*l+2.6097574011*m-.3413193965*s,-.0041960863*l-.7034186147*m+1.7076147010*s
def ok(L,C,h):      # OKLCH → #rrggbb. 화면이 못 내는 색이면 선명도를 낮춘다
    while C>0 and any(x<-.002 or x>1.002 for x in raw(L,C,h)): C-=.002
    return '#%02X%02X%02X'%tuple(gam(x) for x in raw(L,max(C,0),h))
# 이름, 색상, 선명도(자작나무가 1), 짙은 제목 줄인지
SOLID={'c-mist':('안개',250,.12,0),'c-sky':('하늘색',240,1.0,0),'c-mint':('민트',178,.95,0),'c-grass':('풀색',135,1.0,0),'c-butter':('버터',98,1.15,0),'c-peach':('살구',52,1.0,0),'c-rose':('장미',5,.95,0),'c-lilac':('라일락',305,1.0,0),
       'c-navy':('남색',262,1.15,1),'c-pine':('소나무',160,.9,1),'c-plum':('자두',335,.95,1),'c-ink':('먹',260,.12,1)}
PHOTO={'p-xmas':('크리스마스',155,.95,1),'p-dawn':('겨울 새벽',272,.75,1),'p-jeju':('제주 바다',228,.9,1),'p-rock':('주상절리',225,.3,1),'p-reed':('억새',88,.8,0),'p-mount':('산방산',145,.55,1),'p-han':('한강',250,.95,0),'p-dusk':('분홍 구름',355,1.0,0),'p-sunset':('노을',60,1.0,0),'p-sky':('하늘',245,1.05,0),'p-sea':('바다',300,.4,0),'p-river':('강물',242,.9,1),'p-pond':('연못',205,.7,1),'p-bamboo':('대숲',148,.9,1),
       'p-bird':('참새',125,1.05,0),'p-walk':('산책길',112,.6,1),'p-eave':('처마',172,.9,1),'p-hanok':('한옥 밤',58,.9,1),'p-moon':('달밤',250,.6,1),'p-star':('별밤',283,1.0,1),'p-snow':('눈',210,.45,1)}
PIC={'p-xmas':'tree'}      # 사진을 바꾸면 파일 이름도 바꾼다. 같은 이름이면 휴대폰에 저장된 옛 사진이 그대로 나온다
pic_of=lambda k:PIC.get(k,k[2:])
def palette(h,c,deep):
    v=lambda L,C:ok(L,C*c,h); lo=lambda L,C:ok(L,C*min(c,1),h)
    p={'m0':v(.932,.036),'m1':v(.838,.074),'m2':v(.66,.098),'tint':v(.955,.021),'r1':v(.963,.02),'r2':v(.915,.045),'r3':v(.86,.068),'r4':v(.8,.088),'d1':v(.56,.105),'d2':v(.695,.098),'d3':v(.812,.078),'d4':v(.9,.048),
       'gray':lo(.853,.018),'ink':lo(.262,.026),'dim':lo(.435,.036),'ph':lo(.57,.036),'bg':v(.945,.016),'line':v(.918,.02),'in':v(.42,.095)}
    p['top']=v(.37,.075) if deep else p['m0']; p['on']='#FFFFFF' if deep else p['ink']; p['b1']=v(.4,.082) if deep else p['m1']; p['bt']='#FFFFFF' if deep else p['ink']
    for a,b,n in (('ink','m1',7),('ink','m0',9),('ink','r4',5),('dim','bg',4.5),('dim','tint',4.5),('dim','m0',4.5),('in','tint',4.5),('on','top',7),('bt','b1',4.5)): assert contrast(p[a],p[b])>=n,(h,a,b,round(contrast(p[a],p[b]),2))
    assert contrast(p['in'],'#FFFFFF')>=6 and contrast(p['ph'],'#FFFFFF')>=4.2 and contrast(p['m2'],'#FFFFFF')>=2.6
    return p
if __name__=='__main__':
    bars=json.load(open(f'{D}/tools/photos.json')) if os.path.exists(f'{D}/tools/photos.json') else {}
    out=['/* 단색과 사진 테마. tools/themes.py가 만든다. 손으로 고치지 말 것 */']; js=[]
    for group,src in (('사진',PHOTO),('단색',SOLID)):
        for k,(name,h,c,deep) in src.items():
            p=palette(h,c,deep); 
            if k in bars: p['top']=bars[k]['bar']
            pic=f"--pic:url(../img/h-{pic_of(k)}.webp);--cover:url(../img/t-{pic_of(k)}.webp);--size:cover;--pos:50% 50%;--csize:cover"+(';--cpos:50% 0' if k=='p-xmas' else '') if group=='사진' else '--pic:none;--cover:none;--size:auto;--pos:0 0;--csize:auto'
            out.append(f'[data-wood="{k}"]{{'+';'.join(f'--{a}:{b}' for a,b in p.items())+f';--red:#A8201A;--hol:#8A1410;--btn:none;{pic}}}'); js.append([k,name,p['top'],group])
    open(f'{D}/css/themes.css','w').write('\n'.join(out)+'\n'); print(json.dumps(js,ensure_ascii=False))
