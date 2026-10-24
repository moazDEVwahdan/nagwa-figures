"""E2E smoke test (Playwright for Python). Needs `npm run build && npx vite preview --port 4173` running.
Usage: CHROME_PATH=/path/to/chrome python3 e2e/lock_and_reset.py [screenshot_dir]
"""
import os
CHROME = os.environ.get('CHROME_PATH') or None  # None = Playwright's own browser
import sys
from playwright.sync_api import sync_playwright
SP=sys.argv[1] if len(sys.argv)>1 else '.'
def click_hot(pg, sel, n=0):
    bb=pg.locator('.frame').nth(0).locator(sel).nth(n).bounding_box()
    pg.mouse.click(bb['x']+bb['width']/2, bb['y']+bb['height']/2)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1600,'height':950})
    errs=[]
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:4173/'); pg.wait_for_timeout(400)
    pg.get_by_role('button', name='Obtuse', exact=True).click()
    pg.get_by_role('button', name='Altitude of a triangle').click(); click_hot(pg,'circle.hot-pt',0)
    pg.get_by_role('button', name='Done (Esc)').click(); pg.wait_for_timeout(300)
    lab=pg.locator('.frame').nth(1).locator('text[data-label-key="v1"]').first
    def sv(): return (round(float(lab.get_attribute('x'))), round(float(lab.get_attribute('y'))))
    def drag(dx,dy):
        bb=lab.bounding_box(); cx,cy=bb['x']+bb['width']/2,bb['y']+bb['height']/2
        pg.mouse.move(cx,cy); pg.mouse.down(); pg.mouse.move(cx+dx,cy+dy,steps=8); pg.mouse.up(); pg.wait_for_timeout(150)
    p0=sv(); drag(60,50); p1=sv(); print('locked: moved?', p0!=p1)
    pg.get_by_role('button', name='🔒 Locked').click()
    drag(60,50); p2=sv(); print('unlocked: moved?', p2!=p1, p1,p2)
    bb=lab.bounding_box(); pg.mouse.dblclick(bb['x']+bb['width']/2,bb['y']+bb['height']/2); pg.wait_for_timeout(200)
    print('dblclick back to default?', sv()==p0, sv(), p0)
    drag(40,-30); print('dragged again', sv()!=p0)
    pg.get_by_role('button', name='Reset labels').first.click(); pg.wait_for_timeout(200)
    print('Reset labels back to default?', sv()==p0)
    # per-shape lock: relock only this shape
    pg.get_by_role('button', name='🔓 Unlocked').click()  # lock all again
    pg.get_by_role('button', name='🔒 Locked').click()    # unlock all
    cb=pg.get_by_label('Lock this shape'); print('per-shape lock checkbox found:', cb.count())
    if cb.count():
        cb.first.check(); drag(30,30); print('per-shape locked blocks drag:', sv()==p0)
        cb.first.uncheck(); drag(30,30); print('after unlocking shape drag works:', sv()!=p0)
    pg.screenshot(path=f'{SP}/t5.png')
    print('errors', errs)
    b.close()
