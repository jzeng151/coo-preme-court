"""Browser smoke test for a local production build (no live DB or OAuth traffic).

Build with NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:3185 and a throwaway
NEXT_PUBLIC_SUPABASE_ANON_KEY. Start on 3141. Run with Playwright for Python
and Chromium installed: uv run --with playwright python app/juror-smoke.py.
Set CHROMIUM_PATH to use an existing Chromium-family browser.
"""
import base64
import datetime
import json
import os
import time
from urllib.parse import urlsplit, parse_qs
from playwright.sync_api import sync_playwright, expect

APP = 'http://127.0.0.1:3141'
DB = 'http://127.0.0.1:3185'
UID = '33333333-3333-4333-8333-333333333333'
user = dict(id=UID, aud='authenticated', role='authenticated', is_anonymous=True,
            app_metadata={'provider': 'anonymous', 'providers': ['anonymous']}, user_metadata={}, identities=[])

def enc(obj):
    return base64.urlsafe_b64encode(json.dumps(obj).encode()).decode().rstrip('=')

jwt = enc({'alg': 'HS256', 'typ': 'JWT'})+'.'+enc({'sub': UID, 'aud': 'authenticated', 'exp': int(time.time())+3600, 'role': 'authenticated'})+'.localOnly'
session = dict(access_token=jwt, token_type='bearer', expires_in=3600, refresh_token='fake-refresh-token', user=user)
case = dict(id=7, author=UID, body='The best bagels have no hole.', status='on_trial', trial_ends_at=None,
            ruled_at=None, verdict=None, sentence=None, precedent_id=None, evidence_path=None, alias='Pigeon #1234')
votes, filings, uploads, thrown, pages_errors, offsite = [], [], [], [], [], []
error = {'rate': False, 'upload': False, 'auth': False}

def rest(route):
    req = route.request
    url = urlsplit(req.url)
    if req.url.startswith(APP+'/'): return route.continue_()
    if not req.url.startswith(DB+'/'):
        offsite.append(req.url); return route.abort()
    path, query = url.path, parse_qs(url.query)
    h = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'content-type': 'application/json'}
    def respond(data, code=200): return route.fulfill(status=code, headers=h, body=json.dumps(data))
    if req.method == 'OPTIONS': return respond(None)
    if path.startswith('/auth/v1/signup'):
        return respond({'msg':'Anonymous sign-in disabled'}, 403) if error['auth'] else respond(session)
    if path.startswith('/auth/v1/user/identities/authorize'): return respond({'message':'GitHub linking unavailable'}, 400)
    if path.startswith('/auth/v1/user'): return respond(user)
    if path.startswith('/storage/v1/object/evidence/'):
        uploads.append((path, req.post_data_buffer))
        return respond({'message':'Upload unavailable'}, 503) if error['upload'] else respond({'Key':path})
    table = path.split('/')[-1]
    if req.method == 'HEAD' and table == 'votes':
        count = sum(v['guilty'] == (query.get('guilty') == ['eq.true']) for v in votes)
        return route.fulfill(status=200, headers={**h, 'content-range': f'*/{count}', 'access-control-expose-headers': 'content-range'}, body='')
    if req.method == 'POST' and table == 'votes':
        votes.append(req.post_data_json); return respond(None, 201)
    if req.method == 'POST' and table == 'takes':
        if error['rate']: return respond({'message':'Order in the court! One take per minute.', 'code':'P0001'}, 400)
        filings.append(req.post_data_json); return respond(None, 201)
    if table == 'profiles': rows = [{'id':UID, 'alias':'Pigeon #1234'}]
    elif table == 'votes': rows = votes
    elif table == 'takes':
        status = query.get('status', [''])[0]
        rows = [case] if case['status'] in status or not status else []
    else: rows = []
    if 'vnd.pgrst.object' in req.headers.get('accept',''): return respond(rows[0] if rows else None)
    return respond(rows)

def socket(ws):
    def on(raw):
        if isinstance(raw, bytes):
            # Realtime v2 broadcasts are binary; payload follows five length-prefixed fields.
            assert raw[0] == 3
            thrown.append(json.loads(raw[7 + sum(raw[1:6]):]))
            return
        join, ref, topic, event, payload = json.loads(raw)
        response = {}
        if event == 'phx_join':
            filters = payload.get('config',{}).get('postgres_changes',[])
            response = {'postgres_changes': [dict(f, id=i+1) for i,f in enumerate(filters)]}
        ws.send(json.dumps([join,ref,topic,'phx_reply',dict(status='ok',response=response)]))
    ws.on_message(on)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), headless=True)
    ctx = browser.new_context(viewport={'width':390, 'height':844}, reduced_motion='reduce')
    ctx.route('**/*', rest)
    ctx.route_web_socket('**/*', socket)
    page = ctx.new_page(); page.on('pageerror', lambda exc: pages_errors.append(str(exc)))
    def clock(offset=30):
        case['trial_ends_at']=(datetime.datetime.now(datetime.timezone.utc)+datetime.timedelta(seconds=offset)).isoformat()
    def view():
        page.goto(APP); expect(page.get_by_text('Pigeon #1234', exact=True)).to_be_visible(timeout=15000)
    def btn(name): return page.get_by_role('button',name=name,exact=True)
    clock(); view()
    expect(page.get_by_role('timer')).to_be_visible(); expect(btn('GUILTY')).to_be_enabled()
    btn('GUILTY').click(); expect(page.get_by_text('YOUR VOTE IS SEALED')).to_be_visible()
    expect(btn('ACQUITTED')).to_be_disabled(); assert votes == [{'take_id':7,'voter':UID,'guilty':True}]
    view(); expect(page.get_by_text('YOUR VOTE IS SEALED')).to_be_visible()
    expect(page.get_by_text('Guilty: 1',exact=True)).to_be_visible()
    print('PASS: identity, active case, vote, tally, sealed on reload')
    if os.getenv('JUROR_SCREENSHOT'): page.screenshot(path=os.environ['JUROR_SCREENSHOT'])
    for label, emoji, notice in [('TOMATO','🍅','Tomato thrown!'), ('PIGEON','🐦','Pigeon released!')]:
        btn(label).click(); expect(page.get_by_text(notice)).to_be_visible()
        assert any(item.get('emoji')==emoji for item in thrown)
    btn('LINK GITHUB ↗').click(); expect(page.get_by_text('GitHub linking unavailable')).to_be_visible()
    print('PASS: both throw broadcasts and failed GitHub link feedback')
    box = page.get_by_label('File a hot take', exact=True); submit=btn('FILE IT →')
    box.fill('    a'); expect(submit).to_be_disabled()
    box.fill('🐦'*140); expect(page.get_by_text('140 / 140',exact=True)).to_be_visible()
    box.fill('A hot dog is a sandwich.'); error['rate']=True
    jpg = page.evaluate("""() => {const c=document.createElement('canvas'); c.width=8;c.height=8;return c.toDataURL('image/jpeg').split(',')[1]}""")
    field=page.locator('#jr-evidence'); field.set_input_files(dict(name='bad.jpg',mimeType='image/jpeg',buffer=b'not an image'))
    submit.click(); expect(page.locator('form').get_by_role('alert')).to_contain_text('Only JPEG'); assert not filings and not uploads
    field.set_input_files(dict(name='exhibit.jpg',mimeType='image/jpeg',buffer=base64.b64decode(jpg)))
    error['upload']=True; submit.click(); expect(page.locator('form').get_by_role('alert')).to_contain_text('Upload unavailable'); assert not filings
    error['upload']=False; submit.click(); expect(page.locator('form').get_by_role('alert')).to_contain_text('One take per minute'); expect(box).to_have_value('A hot dog is a sandwich.')
    assert not filings and len(uploads)==2; error['rate']=False
    submit.click(); expect(page.get_by_text('Filed! Your take is on the docket.')).to_be_visible()
    assert len(filings)==1 and len(uploads)==2 and uploads[-1][0].endswith(filings[0]['evidence_path'])
    assert filings[0]['evidence_path'].startswith(UID+'/') and filings[0]['evidence_path'].endswith('.jpg')
    expect(box).to_have_value(''); assert field.input_value()==''
    print('PASS: Unicode limit, JPEG validation, rate rejection, upload reuse on retry')
    clock(-1); votes.clear(); view(); expect(btn('GUILTY')).to_be_disabled(); expect(page.get_by_text('Voting closed.',exact=False)).to_be_visible()
    case.update(status='ruled', verdict='ACQUITTED', sentence='A bagel for the defense. Coo.')
    view(); expect(page.get_by_text('A bagel for the defense. Coo.',exact=False)).to_be_visible()
    for width in (320,390,768):
        page.set_viewport_size({'width':width,'height':844}); assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    print('PASS: expired trial, latest verdict, 320/390/768 px reflow')
    case['status']='pending'; user['identities']=[{'provider':'github'}]
    page.evaluate('localStorage.clear()'); page.goto(APP)
    expect(page.get_by_text('Pigeon #1234, Esq.',exact=True)).to_be_visible()
    expect(page.get_by_text('The bench is clear.')).to_be_visible()
    expect(btn('LINK GITHUB ↗')).to_have_count(0)
    print('PASS: linked juror badge and empty docket')
    error['auth'] = True
    page.evaluate('localStorage.clear()'); page.goto(APP)
    expect(page.get_by_text('Court unavailable')).to_be_visible(); expect(box).to_be_disabled()
    expect(submit).to_be_disabled(); expect(btn('TOMATO')).to_be_disabled()
    print('PASS: failed anonymous sign-in closes all write controls')
    assert not offsite and not pages_errors, (offsite,pages_errors)
    browser.close()
