"""Read-only projector smoke. Requires Playwright, Pillow and zxing-cpp (test tools only).
Run against an already running local Next server on port 3142; never clicks NEXT CASE.
"""
from io import BytesIO
from os import getenv
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright
from zxingcpp import read_barcode

ORIGIN = getenv('STAGE_ORIGIN', 'http://127.0.0.1:3142')


def verify(page):
    errors, audio = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: audio.append(r.url) if '/audio/' in r.url else None)
    # One optional MP3 is deliberately absent; startup and controls must survive.
    page.route('**/audio/all-rise.mp3',lambda route:route.fulfill(status=404))
    page.goto(ORIGIN + '/court', wait_until='networkidle')
    rise = page.get_by_role('button', name='ALL RISE')
    assert rise.is_visible(), 'Missing ALL RISE control'
    assert not audio, f'Audio requested before a gesture: {audio}'
    qr = page.locator('.stage-qr canvas').screenshot()
    assert read_barcode(Image.open(BytesIO(qr))).text == ORIGIN + '/'
    rise.click()
    page.get_by_role('button', name='MUTE', exact=True).click()
    assert page.get_by_role('button', name='UNMUTE').get_attribute('aria-pressed') == 'true'
    page.wait_for_function("performance.getEntriesByType('resource').some(e=>e.name.endsWith('/audio/bgm.mp3'))")
    assert any(url.endswith('/all-rise.mp3') for url in audio)
    judge = page.locator('.stage-judge img')
    assert judge.count() == 1, 'Expected the pack portrait at the bench'
    assert judge.evaluate("e => e.complete && e.naturalWidth === 256 && e.currentSrc.endsWith('/sprites/judge/still.png')")
    assert page.locator('.stage-gavel').count() == 0
    assert not errors, errors
    for width, height in [(1920,1080),(1280,720),(390,844)]:
        page.set_viewport_size({'width':width,'height':height})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), f'Horizontal scroll at {width}'
        selected = 'mobile' if width <= 700 else 'desktop'
        page.wait_for_function("name => { const img = document.querySelector('.stage-backdrop img'); return img.complete && img.naturalWidth > 0 && img.currentSrc.endsWith(name); }", arg=f'/courtroom-{selected}.webp')
        assert page.locator('.stage-rubric').all_text_contents() == ['COURT RECORDS','JURY REGISTER']
        box = judge.bounding_box()
        assert abs(box['width'] - box['height']) < 1, f'Stretched judge at {width}'
        if width == 1920:
            assert page.locator('.stage-footer').bounding_box()['y'] + page.locator('.stage-footer').bounding_box()['height'] <= height
            if dest := getenv('STAGE_SCREENSHOT'):
                page.screenshot(path=dest)
    assert not page.evaluate("performance.getEntriesByType('resource').some(r => r.name.includes('/sprites/judge/') && r.name.endsWith('.webp'))"), 'Motion asset loaded under reduced motion'
    page.locator('.stage-qr').click()
    page.wait_for_url(ORIGIN + '/')
    assert page.locator('.jr-tab').all_text_contents() == ['CURRENT CASE','FILING DESK','THE GALLERY']
    assert 'courtroom-mobile.webp' in page.locator('.jr-hero').evaluate('el=>getComputedStyle(el).backgroundImage')
    seal = page.locator('.jr-hero svg image')
    assert seal.get_attribute('href') == '/sprites/judge/still.png'
    if dest := getenv('PHONE_SEAL_SCREENSHOT'): page.locator('.jr-header').screenshot(path=dest)
    print('PASS: gesture gate, music and all-rise requests, mute, QR decode and destination, square reduced-motion portrait and matching phone seal, landscape fit, narrow layout; no page errors.')


if __name__ == '__main__':
    with sync_playwright() as p:
        edge = Path(getenv('ProgramFiles(x86)', '.')) / 'Microsoft/Edge/Application/msedge.exe'
        browser = p.chromium.launch(executable_path=str(edge) if edge.exists() else None)
        verify(browser.new_page(viewport={'width':1920,'height':1080}, reduced_motion='reduce'))
        browser.close()
