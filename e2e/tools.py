"""E2E smoke test (Playwright for Python). Needs `npm run build && npx vite preview --port 4173` running.
Usage: CHROME_PATH=/path/to/chrome python3 e2e/tools.py [screenshot_dir]
"""
import os
CHROME = os.environ.get('CHROME_PATH') or None  # None = Playwright's own browser
import sys
from playwright.sync_api import sync_playwright
SP=sys.argv[1] if len(sys.argv)>1 else '.'
def notice(pg):
    t=pg.locator('.toolbar .tb-text'); return t.inner_text() if t.count() else ''
def click(pg, sel, n=0, fx=0.5, fy=0.5):
    bb=pg.locator('.frame').nth(0).locator(sel).nth(n).bounding_box()
    pg.mouse.click(bb['x']+bb['width']*fx, bb['y']+bb['height']*fy)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1600,'height':950})
    errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:4173/'); pg.wait_for_timeout(400)
    pg.get_by_role('button', name='Scalene', exact=True).click()
    T=lambda n: pg.get_by_role('button', name=n, exact=True).click()
    T('Median of a triangle'); click(pg,'circle.hot-pt',0); pg.wait_for_timeout(200); print('median:', notice(pg) or 'ok')
    T('Angle bisector'); click(pg,'circle.hot-pt',1); pg.wait_for_timeout(200); print('bisector:', notice(pg) or 'ok')
    # bisector twice -> duplicate check
    click(pg,'circle.hot-pt',1); pg.wait_for_timeout(200); print('bisector again:', notice(pg))
    T('Midpoint'); click(pg,'line.hot',2); pg.wait_for_timeout(200)
    T('Segment'); click(pg,'circle.hot-pt',0); click(pg,'circle.hot-pt',1); pg.wait_for_timeout(150); print('seg AB:', notice(pg))
    pg.keyboard.press('Escape')
    pg.screenshot(path=f'{SP}/t6a.png')
    # circle + tangent
    pg.get_by_role('button', name='Circle', exact=True).click(); pg.wait_for_timeout(200)
    T('Tangent')
    ring=pg.locator('.frame').nth(0).locator('circle.hot-ring').first.bounding_box()
    pg.mouse.click(ring['x']+ring['width']*0.85, ring['y']+ring['height']*0.15); pg.wait_for_timeout(250); print('tangent:', notice(pg) or 'ok')
    T('Radius')
    # The tangent re-fits the scene; use the fresh SVG transform for a point on the rim.
    pt=pg.locator('.frame').nth(0).locator('circle.hot-ring').first.evaluate("""el => {
        const p=el.ownerSVGElement.createSVGPoint();
        const r=Number(el.getAttribute('r'));
        p.x=Number(el.getAttribute('cx'))-r*Math.SQRT1_2;
        p.y=Number(el.getAttribute('cy'))+r*Math.SQRT1_2;
        const q=p.matrixTransform(el.getScreenCTM());
        return {x:q.x,y:q.y};
    }""")
    pg.mouse.click(pt['x'],pt['y']); pg.wait_for_timeout(250); print('radius:', notice(pg) or 'ok')
    assert notice(pg).startswith('Radius: done.'), notice(pg)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    pg.screenshot(path=f'{SP}/t6b.png')
    print('errors', errs)
    b.close()
