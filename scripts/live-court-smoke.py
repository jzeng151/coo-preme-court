"""Real local two-browser trial; requires Docker, Supabase CLI via npx, npm ci and Playwright.
Use CHROMIUM_PATH for an installed browser. No hosted writes, OpenAI key or intercepted traffic.
"""
import json
import os
from pathlib import Path
import secrets
import shutil
import subprocess
import tempfile
from urllib.request import urlopen
import time
from uuid import uuid4
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
PROJECT = 'coo-live-' + uuid4().hex[:8]
NPX = shutil.which('npx')
CLI = [NPX, '--yes', 'supabase@latest']
NODE = shutil.which('node')
PORT = 3193
DBPORT = 55182
APIPORT = 55181

def run(*args, **kwargs):
    return subprocess.check_output(args, text=True, **kwargs).strip()

def exercise(work):
    client = [*CLI, '--workdir', str(work)]
    folder = work/'supabase'
    shutil.copytree(ROOT/'supabase/migrations', folder/'migrations')
    (folder/'config.toml').write_text(f'project_id="{PROJECT}"\n[api]\nport={APIPORT}\n[db]\nport={DBPORT}\nshadow_port=55180\n[auth]\nenable_anonymous_sign_ins=true\n')
    db = 'supabase_db_'+PROJECT
    def sql(statement):
        return run('docker','exec','-i',db,'psql','-XqAt','-v','ON_ERROR_STOP=1','-U','postgres',input=statement)
    server = edge = None
    try:
        run(*client,'start','-x','mailpit,imgproxy,studio,postgres-meta,logflare,vector,supavisor,edge-runtime')
        state = dict(line.split('=',1) for line in run(*client,'status','-o','env').splitlines() if '=' in line)
        env = {**os.environ,'NEXT_PUBLIC_SUPABASE_URL': f'http://127.0.0.1:{APIPORT}', 'NEXT_PUBLIC_SUPABASE_ANON_KEY':state['ANON_KEY'].strip('"')}
        secret = secrets.token_hex(32)
        edge = run('docker','run','-d','--rm','--network','supabase_network_'+PROJECT,'--name','judge-'+PROJECT,'-e','JUDGE_WEBHOOK_SECRET','-e','SUPABASE_SERVICE_ROLE_KEY','-e',f'SUPABASE_URL=http://supabase_kong_{PROJECT}:8000','-v',f'{ROOT / "supabase/functions/judge"}:/judge:ro','public.ecr.aws/supabase/edge-runtime:v1.70.0','start','--main-service','/judge',env={**os.environ,'JUDGE_WEBHOOK_SECRET':secret,'SUPABASE_SERVICE_ROLE_KEY':state['SERVICE_ROLE_KEY'].strip('"')})
        sql('create extension if not exists pg_net with schema extensions')
        headers=json.dumps({'Content-Type':'application/json','x-judge-secret':secret})
        sql(f"CREATE TRIGGER smoke_judge AFTER UPDATE ON public.takes FOR EACH ROW EXECUTE FUNCTION supabase_functions.http_request('http://judge-{PROJECT}:9000/judge','POST','{headers}','{{}}','25000');")
        nextcli = str(ROOT/'node_modules/next/dist/bin/next')
        run(NODE,nextcli,'build','--webpack',cwd=ROOT,env=env)
        server=subprocess.Popen([NODE,nextcli,'start','-H','127.0.0.1','-p',str(PORT)],cwd=ROOT,env=env)
        origin=f'http://127.0.0.1:{PORT}'
        for _ in range(50):
            try:
                with urlopen(origin,timeout=1): break
            except OSError: time.sleep(.2)
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),headless=True)
            screen=browser.new_page(viewport={'width':1920,'height':1080}); screen.goto(origin+'/court'); screen.get_by_role('button',name='ALL RISE').click()
            phone=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True); phone.goto(origin)
            take='Everything bagels belong at jury duty.'
            phone.locator('textarea').fill(take); phone.get_by_role('button',name='FILE IT').click(); expect(phone.get_by_text('Filed! Your take is on the docket.')).to_be_visible()
            expect(screen.locator('.stage-presence b')).to_have_text('1',timeout=15000)
            vote=phone.get_by_role('button',name='ACQUITTED',exact=True)
            try: expect(vote).to_be_enabled(timeout=18000)
            except AssertionError:
                print('Queue:',sql('select id,status from public.takes'),flush=True)
                print('Scheduler:',sql('select jobname,schedule,active from cron.job; select status,return_message from cron.job_run_details order by runid desc limit 2'),flush=True)
                raise
            vote.click(); expect(phone.get_by_text('YOUR VOTE IS SEALED')).to_be_visible()
            phone.reload(); expect(phone.get_by_text('YOUR VOTE IS SEALED')).to_be_visible(timeout=12000)
            expect(screen.locator('.stage-stamp')).to_have_text('ACQUITTED',timeout=60000)
            expect(phone.get_by_text('ACQUITTED',exact=True)).to_be_visible(timeout=12000)
            assert sql("select count(*) from public.votes")=='1'
            assert sql("select count(*) from public.court_log where feature='Edge Function'")=='1'
            print('PASS: real anonymous phone joined; projector counted exactly one juror; filed, voted, reloaded sealed; cron + webhook ruled ACQUITTED on both screens.')
            browser.close()
        sql((ROOT/'scripts/seed.sql').read_text());sql((ROOT/'scripts/seed.sql').read_text());assert sql("select count(*) from public.takes t join auth.users u on u.id=t.author where u.raw_app_meta_data->>'court_fixture'='demo-v1'")=='3';print('PASS: local three-case seed is repeatable.')
    finally:
        if server: server.terminate();server.wait(timeout=15)
        if edge: run('docker','rm','-f',edge)
        run(*client,'stop','--no-backup')

if __name__=='__main__':
    cache=ROOT/'supabase/.temp';cache.mkdir(exist_ok=True,parents=True)
    with tempfile.TemporaryDirectory(dir=cache) as work: exercise(Path(work))
