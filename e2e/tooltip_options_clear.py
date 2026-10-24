"""E2E: tooltip stays next to its target and inside the window; tool options sit under their group;
"Remove all" for Constructions / Points / Lines / Marks (+ cascade and undo).
Needs `npm run build && npx vite preview --port 4173` running.
Usage: CHROME_PATH=/path/to/chrome python3 e2e/tooltip_options_clear.py [screenshot_dir]
"""
import os
CHROME = os.environ.get('CHROME_PATH') or None  # None = Playwright's own browser
import sys
from playwright.sync_api import sync_playwright
SP=sys.argv[1] if len(sys.argv)>1 else '.'
def click_hot(pg, sel, n=0):
    bb=pg.locator('.frame').nth(0).locator(sel).nth(n).bounding_box()
    pg.mouse.click(bb['x']+bb['width']/2, bb['y']+bb['height']/2)
def tip_info(pg, target):
    tb=target.bounding_box()
    pg.mouse.move(tb['x']+tb['width']/2, tb['y']+tb['height']/2)
    pg.wait_for_timeout(1200)
    t=pg.locator('.tip')
    if not t.count(): return None
    b=t.first.bounding_box(); vw,vh=pg.evaluate('[innerWidth,innerHeight]')
    inside = b['x']>=0 and b['y']>=0 and b['x']+b['width']<=vw and b['y']+b['height']<=vh
    return dict(tip=(round(b['x']),round(b['y']),round(b['width']),round(b['height'])), target=(round(tb['x']),round(tb['y']),round(tb['width']),round(tb['height'])), inside=inside, text=t.first.inner_text()[:40])
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1500,'height':900})
    errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:4173/'); pg.wait_for_timeout(400)
    # 1. tooltips
    print('TIP sidebar tile  :', tip_info(pg, pg.get_by_role('button', name='Hexagon', exact=True)))
    pg.mouse.move(700,500); pg.wait_for_timeout(300)
    print('TIP topbar Export :', tip_info(pg, pg.get_by_role('button', name='Reset labels').first))
    pg.mouse.move(700,500); pg.wait_for_timeout(300)
    pg.get_by_role('button', name='Scalene', exact=True).click(); pg.wait_for_timeout(200)
    # 2. Point from a point options position
    pg.get_by_role('button', name='Point from a point', exact=True).click(); pg.wait_for_timeout(150)
    info=pg.evaluate("""()=>{const o=document.querySelector('.tool-opts'); if(!o) return null;
      const g=o.closest('.tool-group'); return {group:g.querySelector('.tool-group-title').innerText, title:o.querySelector('.tool-opts-title').innerText,
      opts_top:Math.round(o.getBoundingClientRect().top), points_grid_bottom:Math.round(g.querySelector('.grid').getBoundingClientRect().bottom),
      lines_title_top:Math.round([...document.querySelectorAll('.tool-group-title')].find(e=>e.innerText.toLowerCase()==='lines').getBoundingClientRect().top)}}""")
    print('OPTIONS:', info)
    pg.screenshot(path=f'{SP}/t7a.png')
    # make a few constructions
    pg.get_by_role('button', name='Median of a triangle', exact=True).click(); click_hot(pg,'circle.hot-pt',0)
    pg.get_by_role('button', name='Angle bisector', exact=True).click(); click_hot(pg,'circle.hot-pt',1)
    pg.get_by_role('button', name='Done (Esc)').click(); pg.wait_for_timeout(200)
    def counts(): return pg.evaluate("""()=>{const t=[...document.querySelectorAll('.inspector .group-title')].map(e=>e.innerText.split('\\n')[0].trim()); return {sections:t, pointRows:document.querySelectorAll('.inspector .cons .con-row').length, marks:document.querySelectorAll('.inspector .panel .chips .chip').length}}""")
    print('BEFORE:', counts())
    pg.screenshot(path=f'{SP}/t7b.png')
    print('TIP inspector Remove all:', tip_info(pg, pg.locator('.insp-title .mini.danger').first))
    pg.mouse.move(700,500); pg.wait_for_timeout(300)
    # 3. per-section removal: marks, then lines, then points (cascade), undo, then all
    pg.locator('.group-title', has_text='Marks').locator('.mini.danger').click(); pg.wait_for_timeout(150); print('after Marks Remove all:', counts())
    pg.locator('.group-title', has_text='Lines').locator('.mini.danger').click(); pg.wait_for_timeout(150); print('after Lines Remove all:', counts())
    pg.keyboard.press('Control+z'); pg.keyboard.press('Control+z'); pg.wait_for_timeout(150); print('after 2x undo:', counts())
    pg.mouse.move(700,500); pg.wait_for_timeout(200); pg.locator('.inspector .panel .group-title').nth(0).locator('.mini.danger').click(); pg.wait_for_timeout(150); print('after Points Remove all:', counts(), '|', pg.locator('.toolbar .tb-text').inner_text())
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(150)
    pg.locator('.insp-title', has_text='Constructions').locator('.mini.danger').click(); pg.wait_for_timeout(150); print('after Constructions Remove all:', counts(), '|', pg.locator('.toolbar .tb-text').inner_text())
    print('layers still there:', pg.locator('.layer').count())
    pg.screenshot(path=f'{SP}/t7c.png')
    print('errors', errs)
    b.close()
