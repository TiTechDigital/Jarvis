#!/usr/bin/python3 -I
# The administrator part of Jarvis on Linux. pkexec starts it, after the system asked you for your password in its own
# window. Jarvis never sees that password, and it is saved nowhere. From then on this runs what needs root, until he
# closes: it listens to one pipe that only he holds, and when that pipe ends, it ends.
#   in:  {"id": 1, "command": "...", "dir": "/home/you", "ms": 120000, "keep": false}
#   out: {"id": 1, "ok": true, "result": {"code": 0, "out": "...", "err": "..."}}
#        {"id": 2, "always": true}   the system lets him in without the password from now on, false: it asks again
# keep: this one is never broken off, because a package manager that dies half way can leave a system that does not start.
import json, os, pwd, signal, subprocess, sys, threading, time

MOST = 4 << 20
RULE = '/etc/polkit-1/rules.d/49-tijarvis.rules'
lock, running = threading.Lock(), {}
env = {k: v for k, v in os.environ.items() if k in ('LANG', 'LANGUAGE', 'TERM') or k.startswith('LC_')}
env.update(PATH='/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin', HOME=pwd.getpwuid(os.geteuid()).pw_dir, SHELL='/bin/bash')
try:
    who = pwd.getpwuid(int(os.environ['PKEXEC_UID']))
    env.update(SUDO_USER=who.pw_name, SUDO_UID=str(who.pw_uid), SUDO_GID=str(who.pw_gid))
except (KeyError, ValueError):
    pass


def say(m):
    with lock:
        try:
            sys.stdout.write(json.dumps(m) + '\n')
            sys.stdout.flush()
        except (OSError, ValueError):
            pass


def drain(pipe, into):
    n = 0
    for b in iter(lambda: pipe.read1(65536), b''):
        if n < MOST:
            into.append(b[:MOST - n])
        n += len(b)


def end(p):
    try:
        os.killpg(p.pid, signal.SIGTERM)
    except OSError:
        pass


def run(m):
    keep, late = bool(m.get('keep')), False
    try:
        d = m.get('dir') or '/'
        p = subprocess.Popen(['/bin/bash', '-c', m['command']], cwd=d if os.path.isdir(d) else '/', env=env, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE, start_new_session=True)
    except Exception as e:
        return say({'id': m.get('id'), 'ok': False, 'error': str(e)})
    running[p.pid] = (p, keep)
    out, err = [], []
    pipes = [threading.Thread(target=drain, args=a, daemon=True) for a in ((p.stdout, out), (p.stderr, err))]
    for t in pipes:
        t.start()
    try:
        p.wait(float(m.get('ms') or 120000) / 1000)
    except subprocess.TimeoutExpired:
        late = True
        if not keep:
            end(p)
            try:
                p.wait(5)
            except subprocess.TimeoutExpired:
                pass
    # A program it left in the background may hold the pipes for ever.
    for t in pipes:
        t.join(1)
    text = lambda l: b''.join(list(l)).decode('utf-8', 'replace')
    more = '' if not late else '\nIt is still running.' if keep else '\nIt took too long and was stopped.'
    say({'id': m.get('id'), 'ok': True, 'result': {'code': 124 if late else p.returncode, 'out': text(out), 'err': text(err) + more}})
    if late and keep:
        p.wait()
    running.pop(p.pid, None)


def always(m):
    """One rule for one person and one thing: this file, started by whoever typed the password, while they sit at the computer."""
    try:
        if m['always']:
            name = pwd.getpwuid(int(os.environ['PKEXEC_UID'])).pw_name
            os.makedirs(os.path.dirname(RULE), mode=0o755, exist_ok=True)
            with open(RULE + '.new', 'w') as f:
                f.write('// Written by TiJarvis, because you switched on "Never ask for the password on this computer".\n'
                        'polkit.addRule(function(action, subject) {\n'
                        '  if (action.id == "it.titechdigital.tijarvis.admin" && subject.user == ' + json.dumps(name) + ' && subject.local && subject.active) return polkit.Result.YES;\n'
                        '});\n')
            os.chmod(RULE + '.new', 0o644)
            os.replace(RULE + '.new', RULE)
        elif os.path.exists(RULE):
            os.remove(RULE)
    except Exception as e:
        return say({'id': m.get('id'), 'ok': False, 'error': str(e)})
    say({'id': m.get('id'), 'ok': True, 'result': True})


say({'ready': True, 'uid': os.geteuid()})
for line in sys.stdin.buffer:
    try:
        m = json.loads(line)
    except ValueError:
        continue
    if isinstance(m, dict) and isinstance(m.get('always'), bool):
        always(m)
    elif isinstance(m, dict) and isinstance(m.get('command'), str):
        threading.Thread(target=run, args=(m,), daemon=True).start()
# He closed, or you took the rights back.
left = [p for p, keep in list(running.values()) if keep or end(p)]
while any(p.poll() is None for p in left):
    time.sleep(.2)
os._exit(0)
