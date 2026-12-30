"""테스트가 앱을 다시 열 때마다 시작 화면의 '시작하기'를 대신 눌러 준다. 시작 화면 자체는 more.py가 검사한다"""
ENTER = "new MutationObserver(()=>{const b=document.querySelector('[data-act=\"enter\"]');if(b)b.click()}).observe(document,{childList:true,subtree:true})"
def through(browser):
    new = browser.new_context
    def make(**k): c = new(**k); c.add_init_script(ENTER); return c
    browser.new_context = make; return browser
