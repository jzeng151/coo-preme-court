"""Projector integration test: controlled localhost PostgREST + Phoenix responses.
Build with PUBLIC URL http://127.0.0.1:3143 and any dummy public key, serve at 3142.
No hosted database is contacted; fixtures exist only in this browser context.
"""
import json
from datetime import datetime, timedelta, timezone
from os import getenv
from pathlib import Path
from urllib.parse import urlsplit, parse_qs
from playwright.sync_api import sync_playwright, expect

ORIGIN = getenv('STAGE_ORIGIN', 'http://127.0.0.1:3142')
API = 'http://127.0.0.1:3143'


def timestamp(offset=0):
    return (datetime.now(timezone.utc) + timedelta(seconds=offset)).isoformat()


def trial(page):
    active = dict(id=44, author='test-juror', body='Bagels require both sides toasted.', status='on_trial',
                  trial_ends_at=None, ruled_at=None, verdict=None, sentence=None, precedent_id=None,
                  evidence_path='test-juror/exhibit.png')
    count = [2, 1]
    ruled, logs, requests, peers, errors = [], [], [], [], []
    changes = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda req: requests.append(req.url))
    page.add_init_script("""window.tones=[]; const stop=OscillatorNode.prototype.stop;
    OscillatorNode.prototype.stop=function(...args){window.tones.push(this.frequency.value);return stop.apply(this,args)}""")

    def rest(route):
        u = urlsplit(route.request.url)
        table, q = u.path.split('/')[-1], parse_qs(u.query)
        headers = {'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Headers':'*','Access-Control-Expose-Headers':'content-range','Access-Control-Allow-Methods':'HEAD,GET,POST,OPTIONS'}
        if route.request.method == 'OPTIONS':
            return route.fulfill(status=204, headers=headers)
        if table == 'takes':
            rows = ruled if q.get('status') == ['eq.ruled'] else ([active] if active['status'] != 'ruled' else [])
        elif table == 'profiles': rows = [{'id':'test-juror','alias':'Pigeon #4044'}]
        elif table == 'votes':
            n = count[0 if q.get('guilty') == ['eq.true'] else 1]
            headers['content-range'] = f'0-0/{n}'
            return route.fulfill(status=200, headers=headers)
        elif table == 'court_log': rows = logs[::-1]
        elif table == 'repeat_offenders': rows = [{'alias':'Pigeon #4044','convictions':2,'cases':3}]
        elif table == 'advance_court':
            assert route.request.method == 'POST'
            active.update(status='ruled',ruled_at=timestamp(),sentence='One bagel without a schmear. Coo.',verdict='ACQUITTED',precedent_id=7)
            ruled.append(active.copy()); logs.append({'id':1,'feature':'pgvector','message':'Precedent found: Case #7'})
            return route.fulfill(status=204, headers=headers)
        elif table == 'exhibit.png':
            return route.fulfill(status=200,headers=headers,content_type='image/svg+xml',body='<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20" fill="red"/></svg>')
        else: raise AssertionError(u.path)
        route.fulfill(status=200,json=rows,headers=headers)

    def websocket(ws):
        peers.append(ws)
        def receive(raw):
            join, ref, topic, event, payload=json.loads(raw)
            if event == 'phx_join':
                specs = [dict(x,id=i+1) for i,x in enumerate(payload['config']['postgres_changes'])]
                changes.extend(specs)
                ws.send(json.dumps([join,ref,topic,'phx_reply',{'status':'ok','response':{'postgres_changes':specs}}]))
                ws.send(json.dumps([join,None,topic,'presence_state',{'phone-a':{'metas':[{'phx_ref':'a'}]},'phone-b':{'metas':[{'phx_ref':'b'}]}}]))
            elif event == 'heartbeat': ws.send(json.dumps([None,ref,topic,'phx_reply',{'status':'ok','response':{}}]))
        ws.on_message(receive)

    def send(event,payload):
        peers[-1].send(json.dumps([None,None,'realtime:court',event,payload]))

    def heard(name):
        return any(x.endswith('/audio/'+name+'.mp3') for x in requests)

    page.route(API+'/**',rest)
    page.route_web_socket('ws://127.0.0.1:3143/**',websocket)
    active['trial_ends_at'] = timestamp(7)
    page.goto(ORIGIN+'/court')
    expect(page.locator('.stage-presence')).to_contain_text('2 JURORS')
    assert page.locator('.stage-judge img').evaluate("e => e.currentSrc.endsWith('/still.png')")
    page.get_by_role('button',name='ALL RISE').click()
    judge = page.locator('.stage-judge img')
    page.wait_for_function("document.querySelector('.stage-judge img')?.currentSrc.endsWith('/listening.webp')")
    expect(page.locator('.stage-speaker')).to_contain_text('Pigeon #4044')
    expect(page.locator('.stage-exhibit img')).to_be_visible()
    expect(page.locator('.stage-dialog [aria-hidden]')).to_contain_text(active['body'])
    expect(page.locator('.stage-bar-label span').first).to_have_text('2')
    assert heard('flutter')
    count[0] = 3
    voteid=next(x['id'] for x in changes if x['table']=='votes')
    send('postgres_changes',{'ids':[voteid],'data':{'type':'INSERT','schema':'public','table':'votes','record':{'take_id':44,'guilty':True},'columns':[]}})
    expect(page.locator('.stage-bar-label span').first).to_have_text('3')
    page.wait_for_function('window.tones.includes(660) && window.tones.includes(880)',timeout=9000)
    for emoji in ['🐦','🍅']:
        send('broadcast',{'type':'broadcast','event':'throw','payload':{'emoji':emoji}})
        expect(page.locator('.stage-throw').first).to_be_visible()
        expect(page.locator('.stage-throw')).to_have_count(0,timeout=3000)
    assert heard('splat')
    page.emulate_media(reduced_motion='reduce')
    page.wait_for_function("document.querySelector('.stage-judge img').currentSrc.endsWith('/still.png')")
    send('broadcast',{'type':'broadcast','event':'throw','payload':{'emoji':'🍅'}})
    page.wait_for_timeout(120)
    expect(page.locator('.stage-throw')).to_have_count(0)
    page.get_by_role('button',name='NEXT CASE').click()
    expect(page.locator('.stage-stamp')).to_have_text('ACQUITTED')
    expect(page.locator('.stage-dialog')).to_contain_text('CITING CASE #7')
    expect(page.locator('.stage-dialog')).to_contain_text(active['sentence'])
    expect(page.locator('.stage-feed')).to_contain_text('[PGVECTOR] Precedent found: Case #7')
    expect(page.locator('.stage-records')).to_contain_text('#44')
    expect(page.locator('.stage-bar-label span').first).to_have_text('3')
    assert page.locator('.stage-shake').evaluate('e=>getComputedStyle(e).animationName')=='none'
    page.wait_for_timeout(650)
    assert all(heard(x) for x in ['order','gavel','gasp','cheer','coo']), requests
    if dest:=getenv('STAGE_VERDICT_SCREENSHOT'): page.screenshot(path=dest)
    assert judge.evaluate("e => e.currentSrc.endsWith('/still.png')")
    page.emulate_media(reduced_motion='no-preference')
    page.wait_for_function("document.querySelector('.stage-judge img').currentSrc.endsWith('/not_guilty.webp')")
    if dest:=getenv('STAGE_REACTION_SCREENSHOT'):
        page.wait_for_timeout(650)
        page.locator('.stage-scene').screenshot(path=dest)
    expect(page.locator('.stage-stamp')).to_have_count(0,timeout=12000)
    page.wait_for_function("document.querySelector('.stage-judge img').currentSrc.endsWith('/neutral.webp')")
    assert not errors, errors
    print('PASS: trial, Presence, evidence, deadline tick, realtime vote/blip, both throws, splat, reduced motion, host RPC + refresh, verdict/gasp/cheer/coo, citation, log, docket, 10s expiry.')


if __name__ == '__main__':
    with sync_playwright() as p:
        edge=Path(getenv('ProgramFiles(x86)', '.'))/'Microsoft/Edge/Application/msedge.exe'
        browser=p.chromium.launch(executable_path=str(edge) if edge.exists() else None)
        trial(browser.new_page(viewport={'width':1920,'height':1080}))
        browser.close()
