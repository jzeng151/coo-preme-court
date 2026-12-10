"""Local judge smoke: disposable Supabase, PostgREST, pgvector, Edge Runtime; no cloud keys."""
import argparse
import json
import math
import os
from pathlib import Path
import shutil
import socket
import subprocess
import tempfile
import time
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from uuid import uuid4

JUDGE = Path(__file__).resolve().parents[1]
SUPABASE = JUDGE.parents[1]
IMAGE = 'public.ecr.aws/supabase/edge-runtime:v1.70.0'
SECRET = 'local-judge-smoke-fixture'


def run(*args, **kwargs):
    return subprocess.check_output(args, text=True, **kwargs).strip()


def port():
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        return sock.getsockname()[1]


def exercise(project, work):
    cli = [shutil.which('supabase')] if shutil.which('supabase') else [shutil.which('npx'), '--yes', '--package=supabase', '--', 'supabase']
    local = ['--workdir', str(work)]

    def sql(query):
        return run('docker', 'exec', f'supabase_db_{project}', 'psql', '-XqAt', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-c', query)

    cid = None
    try:
        run(*cli, 'start', *local, '-x', 'realtime,imgproxy,mailpit,postgres-meta,studio,logflare,vector,supavisor,edge-runtime')
        state = dict(line.split('=', 1) for line in run(*cli, 'status', *local, '-o', 'env').splitlines() if '=' in line)
        env = dict(os.environ, SUPABASE_SERVICE_ROLE_KEY=state['SERVICE_ROLE_KEY'].strip('"'))
        cid = run('docker', 'run', '-d', '--rm', '--network', f'supabase_network_{project}', '-p', '127.0.0.1::9000',
                  '-e', f'JUDGE_WEBHOOK_SECRET={SECRET}', '-e', f'SUPABASE_URL=http://supabase_kong_{project}:8000', '-e', 'SUPABASE_SERVICE_ROLE_KEY',
                  '-v', f'{JUDGE}:/judge:ro', IMAGE, 'start', '--main-service', '/judge', env=env)
        url = 'http://127.0.0.1:' + run('docker', 'port', cid, '9000/tcp').split(':')[-1] + '/judge'
        for _ in range(60):
            try:
                urlopen(url, timeout=1).close()
            except HTTPError as exc:
                if exc.code == 405:
                    break
                raise
            except OSError:
                time.sleep(0.5)
        else:
            raise RuntimeError('edge runtime did not start')

        def post(case_id, secret):
            event = {'type': 'UPDATE', 'schema': 'public', 'table': 'takes', 'record': {'id': case_id, 'status': 'deliberating', 'body': 'Not the stored body.'}}
            req = Request(url, data=json.dumps(event).encode(), headers={'content-type': 'application/json', 'x-judge-secret': secret})
            try:
                with urlopen(req, timeout=25) as response:
                    return response.status
            except HTTPError as exc:
                return exc.code

        prior = None
        for _ in range(12):
            juror = str(uuid4())
            case_id = int(sql(f"insert into auth.users(id) values('{juror}'); insert into public.takes(author,body,status,trial_ends_at) values('{juror}','Pineapple belongs on a New York slice.','on_trial',now()+interval '60 seconds') returning id"))
            if prior:
                sql(f"insert into public.votes(take_id,voter,guilty) values({case_id},'{juror}',false)")
            sql(f"update public.takes set status='deliberating' where id={case_id}")
            assert post(case_id, 'wrong') == 401
            assert post(case_id, SECRET) == 200
            assert post(case_id, SECRET) == 204
            status, verdict, vec, ref, sentence = json.loads(sql(f"select json_build_array(status,verdict,embedding::text,precedent_id,sentence) from public.takes where id={case_id}"))
            assert status == 'ruled' and verdict == ('ACQUITTED' if prior else 'GUILTY')
            if not vec:  # Cold downloads may outlast the six-second decision budget.
                time.sleep(2)
                continue
            vector = json.loads(vec)
            norm = math.sqrt(sum(x*x for x in vector))
            assert len(vector) == 384 and abs(norm-1) < 0.001 and len(set(vector)) > 100
            if prior:
                assert ref == prior and f'Case #{prior}' in sentence
                assert sql(f"select count(*) from public.court_log where message='Case #{case_id}: ACQUITTED'") == '1'
                assert sql(f"select count(*) from public.court_log where message='Precedent found: Case #{prior}'") == '1'
                print(f'PASS: 401 unauthorized, 204 replay; gte-small 384 dimensions, norm {norm:.6f}; case #{case_id} ACQUITTED citing #{prior}; no duplicate log.')
                return
            prior = case_id
        raise RuntimeError('real embedding or precedent unavailable')
    finally:
        if cid:
            run('docker', 'rm', '-f', cid)
        run(*cli, 'stop', *local, '--no-backup')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--migrations', type=Path, default=SUPABASE/'migrations')
    migrations = parser.parse_args().migrations
    if not (migrations/'002_court.sql').exists():
        parser.error('integrate database migrations or pass --migrations <directory>')
    project = f'coo-judge-smoke-{uuid4().hex[:8]}'
    scratch = SUPABASE/'.temp'
    scratch.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=scratch) as temp:
        work = Path(temp)
        shutil.copytree(migrations, work/'supabase/migrations')
        (work/'supabase/config.toml').write_text(f'project_id="{project}"\n[api]\nport={port()}\n[db]\nport={port()}\nshadow_port={port()}\n')
        exercise(project, work)
