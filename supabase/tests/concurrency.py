"""Run against an EMPTY, disposable local Supabase Docker DB (stdlib only)."""
import re
import subprocess
import sys
import time
import uuid

container = sys.argv[1] if len(sys.argv) == 2 else ''
if not re.fullmatch(r'supabase_db_[\w-]+', container):
    sys.exit('usage: python concurrency.py supabase_db_<local-project>')
cmd = ['docker', 'exec', '-i', container, 'psql', '-XqtA', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1']


def sql(query):
    return subprocess.run(cmd, input=query, text=True, stdout=subprocess.PIPE,
                          check=True, timeout=15).stdout.strip()


def session():
    return subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                            stderr=subprocess.PIPE, text=True)


def send(proc, query):
    proc.stdin.write(query + '\n')
    proc.stdin.flush()


def ready(proc, query):
    send(proc, query + '\n\\echo ready')
    for line in proc.stdout:
        if line.strip() == 'ready':
            return
    raise RuntimeError(proc.stderr.read())


if sql('select count(*) from public.takes;') != '0':
    sys.exit('Refusing: run on a fresh, empty local docket.')
a, b = str(uuid.uuid4()), str(uuid.uuid4())
ctx = f"begin; set local role authenticated; set local request.jwt.claim.sub='{a}';"
job = ''
if sql("select to_regclass('cron.job') is not null;") == 't':
    job = sql("select jobid from cron.job where jobname='advance-court' and active;")
if job:
    sql(f'select cron.alter_job({int(job)},active:=false);')
first, second = session(), session()
try:
    sql(f"insert into auth.users(id) values ('{a}'),('{b}');")
    ready(first, ctx + "insert into public.takes(body) values ('First simultaneous filing.');")
    send(second, "set application_name='coo_test_overlap';" + ctx +
         "insert into public.takes(body) values ('Second simultaneous filing.'); commit;")
    # Prove the second INSERT actually reached the lock before committing the first.
    deadline = time.monotonic() + 10
    while sql("select exists(select from pg_stat_activity where application_name='coo_test_overlap' and wait_event_type='Lock');") != 't':
        if time.monotonic() >= deadline:
            raise RuntimeError('Concurrent filings did not overlap')
        time.sleep(0.05)
    ready(first, 'commit;')
    _, err = second.communicate(timeout=10)
    assert second.returncode != 0 and 'One take per minute.' in err, err
    assert sql('select count(*) from public.takes;') == '1'
    print('PASS overlapping filings: one accepted, one rate limited')

    sql(f"insert into public.takes(author,body) values ('{b}','Next queued case.');")
    logs_before = int(sql("select count(*) from public.court_log where feature='Cron';"))
    ready(first, 'begin; set local role anon; select public.advance_court();')
    # First caller still holds its transaction open; racing manual ticks must not
    # block, log, or call the other pending case even though the first is invisible.
    sql("set statement_timeout='3s'; set role anon; select public.advance_court();")
    ready(first, 'commit;')
    assert sql("select count(*) from public.takes where status='on_trial';") == '1'
    assert sql("select count(*) from public.takes where status='pending';") == '1'
    assert int(sql("select count(*) from public.court_log where feature='Cron';")) == logs_before + 1
    print('PASS overlapping ticks: one trial, one pending case, one log')
finally:
    for proc in (first, second):
        if proc.poll() is None:
            proc.communicate(timeout=10)
    sql(f"delete from public.takes where author in ('{a}','{b}'); delete from auth.users where id in ('{a}','{b}');")
    if job:
        sql(f'select cron.alter_job({int(job)},active:=true);')
