#!/usr/bin/env python3
"""Reads the buttons, fields and links of the window in front, through the
desktop's accessibility service. JSON lines in, JSON lines out."""
import json, sys, time
import gi
gi.require_version('Atspi', '2.0')
from gi.repository import Atspi
Atspi.init()
ROLES = {'push button': 'button', 'button': 'button', 'toggle button': 'button', 'check box': 'checkbox', 'radio button': 'radio', 'menu item': 'menu item', 'check menu item': 'menu item',
         'radio menu item': 'menu item', 'menu': 'menu', 'link': 'link', 'entry': 'field', 'text': 'field', 'password text': 'password field', 'combo box': 'dropdown', 'page tab': 'tab', 'list item': 'list item',
         'table cell': 'cell', 'tree item': 'list item', 'slider': 'slider', 'spin button': 'number field', 'document web': 'page', 'heading': 'heading', 'label': 'label', 'paragraph': 'label', 'icon': 'icon', 'image': 'image', 'switch': 'switch'}
QUIET = {'heading', 'label', 'image', 'page'}
known, aside = {}, {}
PANEL = ('panel', 'shell', 'dock', 'plasma', 'waybar', 'tint2', 'desktop', 'budgie', 'cinnamon', 'launcher')

def front(name=None):
    desk = Atspi.get_desktop(0); best = None
    for _ in range(6):   # the service needs a moment the first time
        if desk.get_child_count(): break
        time.sleep(0.25); desk = Atspi.get_desktop(0)
    for i in range(desk.get_child_count()):
        app = desk.get_child_at_index(i)
        if app is None: continue
        try:
            for j in range(app.get_child_count()):
                w = app.get_child_at_index(j)
                if w is None: continue
                if name:
                    if name.lower() in ((w.get_name() or '') + ' ' + (app.get_name() or '')).lower(): return app, w
                elif w.get_state_set().contains(Atspi.StateType.ACTIVE): best = (app, w)
        except Exception: continue
    return best or (None, None)

def others(win):
    """What is on the screen besides the window in front: open menus, panels, the desktop."""
    desk = Atspi.get_desktop(0); out = []
    for i in range(desk.get_child_count()):
        try:
            app = desk.get_child_at_index(i); name = (app.get_name() or '').lower(); bar = any(p in name for p in PANEL)
            for j in range(min(app.get_child_count(), 60)):
                w = app.get_child_at_index(j)
                if w is None or w == win or not w.get_state_set().contains(Atspi.StateType.SHOWING): continue
                role = w.get_role_name()
                if role in ('frame', 'dialog', 'tool tip') and not bar: continue   # an ordinary window behind this one
                out.append((w, 'desktop' if role == 'desktop frame' or 'desktop' in name else 'taskbar' if bar else 'open menu' if 'menu' in role else 'pop-up'))
        except Exception: continue
    return sorted(out, key=lambda x: {'open menu': 0, 'pop-up': 1, 'taskbar': 2}.get(x[1], 3))

def read(args):
    # What he looks up by himself between two steps must not change the numbers of the list he was given.
    table, first = (aside, 100000) if args.get('aside') else (known, 0)
    table.clear(); app, win = front(args.get('window')); out = []
    if win is not None: part(win, args, out, table, first, '', args.get('limit') or 140, time.time() + 4)
    if args.get('rest'):
        end = time.time() + 4
        for w, place in others(win): part(w, args, out, table, first, place, len(out) + 120, end)
    return {'window': (win.get_name() or '') if win else '', 'app': (app.get_name() or '') if app else '', 'items': out}

def part(win, args, out, known, first, place, limit, end):
    kinds = args.get('kinds'); every = args.get('all'); stack = [(win, 0)]; most = 6000 if args.get('whole') else 0   # whole: the text of a mail, not only the beginning of every piece
    while stack and len(out) < limit and time.time() < end:
        node, depth = stack.pop()
        try:
            st = node.get_state_set()
            if depth and not st.contains(Atspi.StateType.SHOWING) and not (every and st.contains(Atspi.StateType.VISIBLE)): continue
            role = ROLES.get(node.get_role_name()); label = (node.get_name() or '').strip()
            if most and not label and role in (None, 'label', 'cell'):   # running text has no name of its own in a browser
                t = node.get_text_iface(); label = Atspi.Text.get_text(t, 0, min(most, Atspi.Text.get_character_count(t))).replace('\ufffc', ' ').strip() if t else ''
                if label: role = role or 'label'
            if role and not label and role not in QUIET: label = (node.get_description() or '').strip()   # an icon without a name often explains itself
            if role and (not kinds or role in kinds):
                val = ''
                if role in ('field', 'number field', 'dropdown'):
                    t = node.get_text_iface()
                    if t: val = Atspi.Text.get_text(t, 0, min(most or 200, Atspi.Text.get_character_count(t)))
                e = node.get_extents(Atspi.CoordType.SCREEN)
                if (label or val or role == 'field' or role == 'password field') and e.width > 0 and e.height > 0:
                    i = first + len(out) + 1; known[i] = node
                    it = {'id': i, 'kind': role, 'name': label[:most or 120]}
                    if val: it['value'] = val
                    if st.contains(Atspi.StateType.FOCUSED): it['focused'] = True
                    if role in ('checkbox', 'radio', 'switch') or st.contains(Atspi.StateType.CHECKED): it['on'] = bool(st.contains(Atspi.StateType.CHECKED))
                    elif st.contains(Atspi.StateType.SELECTED): it['selected'] = True
                    if role not in QUIET and not st.contains(Atspi.StateType.SENSITIVE): it['disabled'] = True
                    if place: it['in'] = place
                    if args.get('boxes'): it['box'] = [e.x, e.y, e.width, e.height]
                    it['at'] = [e.x + e.width // 2, e.y + e.height // 2]; out.append(it)
            n = node.get_child_count()
            for k in range(min(n, 400) - 1, -1, -1):
                c = node.get_child_at_index(k)
                if c is not None: stack.append((c, depth + 1))
        except Exception: continue

def act(args):
    n = (aside if int(args['id']) > 100000 else known).get(int(args['id']))
    if n is None: raise RuntimeError('That item is not in the last reading. Read the window again.')
    role = n.get_role_name()
    if args['do'] == 'info': return {'kind': ROLES.get(role, role), 'name': n.get_name() or n.get_description() or '', 'secret': role == 'password text'}
    if args['do'] == 'show':   # brings something further down the page into view
        c = n.get_component_iface(); c.scroll_to(Atspi.ScrollType.ANYWHERE); time.sleep(0.2); n.clear_cache_single() if hasattr(n, 'clear_cache_single') else n.clear_cache(); e = n.get_extents(Atspi.CoordType.SCREEN)
        return {'done': True, 'at': [e.x + e.width // 2, e.y + e.height // 2]}
    if args['do'] == 'focus': return {'done': bool(n.get_component_iface().grab_focus())}
    a = n.get_action_iface()
    if a and args['do'] != 'spot':
        names = [Atspi.Action.get_action_name(a, i) for i in range(Atspi.Action.get_n_actions(a))]
        for want in ('click', 'press', 'activate', 'jump', 'toggle', 'open'):
            if want in names: return {'done': bool(Atspi.Action.do_action(a, names.index(want)))}
    e = n.get_extents(Atspi.CoordType.SCREEN)
    return {'done': False, 'at': [e.x + e.width // 2, e.y + e.height // 2]}

def focused(args):
    app, win = front(); stack = [win] if win else []; end = time.time() + 1.5
    while stack and time.time() < end:
        n = stack.pop()
        try:
            if n.get_state_set().contains(Atspi.StateType.FOCUSED): return {'secret': n.get_role_name() == 'password text', 'kind': ROLES.get(n.get_role_name(), n.get_role_name())}
            for k in range(min(n.get_child_count(), 300)): stack.append(n.get_child_at_index(k))
        except Exception: continue
    return {'secret': False}

# ---- "Watch me once" --------------------------------------------------------------------
# A second one of these runs only between "watch me" and "done". It takes down the name of what you click, the finished
# text of a field when you leave it, and shortcuts such as Ctrl+C. It never looks at single letters, and of a password
# box it only takes down that there was one. It needs X11: Wayland does not tell any program where you click.
PRESS = {'button', 'checkbox', 'radio', 'menu item', 'menu', 'link', 'field', 'password field', 'dropdown', 'tab', 'list item', 'cell', 'slider', 'number field', 'icon', 'switch'}
ALONE = {'enter': 0xff0d, 'esc': 0xff1b, 'delete': 0xffff, **{f'f{n}': 0xffbd + n for n in range(1, 13)}}

def watch():
    import ctypes, ctypes.util, os, select
    X = ctypes.CDLL(ctypes.util.find_library('X11') or 'libX11.so.6'); L, I, U = ctypes.c_ulong, ctypes.c_int, ctypes.c_uint; P = ctypes.POINTER
    X.XOpenDisplay.restype = ctypes.c_void_p; X.XDefaultRootWindow.restype = L; X.XDefaultRootWindow.argtypes = [ctypes.c_void_p]
    X.XQueryPointer.argtypes = [ctypes.c_void_p, L, P(L), P(L), P(I), P(I), P(I), P(I), P(U)]; X.XQueryKeymap.argtypes = [ctypes.c_void_p, ctypes.c_char_p]; X.XKeysymToKeycode.argtypes = [ctypes.c_void_p, L]
    d = X.XOpenDisplay(None)
    if not d: raise RuntimeError('no X11 display')
    root = X.XDefaultRootWindow(d); mine = os.getppid(); seen = []; now = lambda: int(time.time() * 1000)
    code = {k: X.XKeysymToKeycode(d, s) for k, s in {**ALONE, **{chr(c): c for c in [*range(48, 58), *range(97, 123)]}}.items()}
    def pointer():
        r, c = L(), L(); x, y, a, b = I(), I(), I(), I(); m = U(); X.XQueryPointer(d, root, r, c, x, y, a, b, m); return x.value, y.value, m.value
    def pid(o):
        try: return o.get_process_id()
        except Exception: return 0
    def about(k, app, w, place=''):
        o = {'k': k, 'at': now(), 'app': '', 'prog': '', 'title': '', 'win': 0, 'place': place}
        try:
            e = w.get_extents(Atspi.CoordType.SCREEN); n = app.get_name() or ''; o.update(title=w.get_name() or '', win=hash(w) & 0xffffff, wx=e.x, wy=e.y, ww=e.width, wh=e.height, prog=n)
            try: o['app'] = os.path.basename(os.readlink(f'/proc/{pid(app)}/exe'))
            except Exception: o['app'] = n
            if o['app'].startswith('python'): o['app'] = n
        except Exception: pass
        return o
    def kind(n):
        try: return ROLES.get(n.get_role_name(), '')
        except Exception: return ''
    def name(n):
        try: return ((n.get_name() or '').strip() or (n.get_description() or '').strip())[:120]
        except Exception: return ''
    def down(w, x, y):   # the deepest thing in this window that lies under the point
        n, end = w, time.time() + 0.15
        while time.time() < end:
            hit = None
            try:
                c = n.get_component_iface(); hit = c.get_accessible_at_point(x, y, Atspi.CoordType.SCREEN) if c else None
                if hit is None or hit == n:
                    hit = None
                    for k in range(min(n.get_child_count(), 200) - 1, -1, -1):
                        q = n.get_child_at_index(k); e = q.get_extents(Atspi.CoordType.SCREEN) if q else None
                        if e and e.width > 0 and e.x <= x < e.x + e.width and e.y <= y < e.y + e.height and q.get_state_set().contains(Atspi.StateType.SHOWING): hit = q; break
            except Exception: pass
            if hit is None or hit == n: return n
            n = hit
        return n
    def menu(w, x, y):   # an open menu lies over the window, but belongs to the bar it came from
        stack, n = [(w, 0, False)], 0
        while stack and n < 400:
            q, deep, inside = stack.pop(); n += 1
            try:
                r = q.get_role_name(); bar = r in ('menu bar', 'menu', 'popup menu')
                if inside and r != 'menu bar' and q.get_state_set().contains(Atspi.StateType.SHOWING):
                    e = q.get_extents(Atspi.CoordType.SCREEN)
                    if e.width > 0 and e.x <= x < e.x + e.width and e.y <= y < e.y + e.height and name(q) and not (r == 'menu' and any(q.get_child_at_index(k).get_state_set().contains(Atspi.StateType.SELECTED) for k in range(min(q.get_child_count(), 60)))): return q
                if deep < 7 and (inside or bar or deep < 4):
                    for k in range(min(q.get_child_count(), 60)): c = q.get_child_at_index(k); c is not None and stack.append((c, deep + 1, inside or bar))
            except Exception: continue
        return None
    def under(x, y):
        """What lies under this point, and in which window. The words in a button are a thing of their own, so he climbs until he finds what you press."""
        app, win = front(); all_ = [(w, p) for w, p in others(win)] if win else []; best = None
        for w, place in [o for o in all_ if o[1] in ('open menu', 'pop-up')] + ([(win, '')] if win else []) + [o for o in all_ if o[1] not in ('open menu', 'pop-up')]:
            try:
                e = w.get_extents(Atspi.CoordType.SCREEN)
                if not (e.x <= x < e.x + e.width and e.y <= y < e.y + e.height): continue
            except Exception: continue
            n = (menu(w, x, y) if w == win else None) or down(w, x, y); spare = None
            for _ in range(7):
                if n is None or n == w: break
                k, t = kind(n), name(n)
                if k in PRESS and (t or 'field' in k): return t, k, w.get_application() or app, w, place
                if spare is None and t and k: spare = (t, k)
                try: n = n.get_parent()
                except Exception: break
            best = best or ((*spare, w.get_application() or app, w, place) if spare else ('', '', w.get_application() or app, w, place))
        return best or ('', '', app, win, '')
    # ---- the field you write in
    f = {'n': None}
    def text(n):
        try: t = n.get_text_iface(); return Atspi.Text.get_text(t, 0, min(20000, Atspi.Text.get_character_count(t))) if t else None
        except Exception: return None
    def settle(over):
        if f['n'] is None: return
        if not f['secret']:
            v = text(f['n']); v = f['last'] if v is None or (v == '' and f['last']) else v
            if v != f['first']: seen.append({**f['where'], 'k': 'text', 'at': now(), 'value': v, 'was': f['first']})
            f['first'] = f['last'] = v
        if over: f['n'] = None
    def field(app, win):
        n, stack, end = None, [win], time.time() + 0.12
        try:
            if f['n'] is not None and f['n'].get_state_set().contains(Atspi.StateType.FOCUSED): n = f['n']
        except Exception: pass
        while n is None and stack and time.time() < end:
            q = stack.pop()
            try:
                if q.get_state_set().contains(Atspi.StateType.FOCUSED) and q != win: n = q; break
                for k in range(min(q.get_child_count(), 200)): c = q.get_child_at_index(k); c is not None and stack.append(c)
            except Exception: continue
        if n is None or n != f['n']:
            settle(True); k = kind(n) if n is not None else ''
            if k in ('field', 'number field', 'dropdown', 'password field'):
                s = k == 'password field'; v = '' if s else text(n)
                if v is not None:
                    f.update(n=n, secret=s, first=v, last=v, where={**about('secret' if s else 'text', app, win), 'name': name(n), 'kind': k}); s and seen.append(dict(f['where']))
        elif not f['secret']:
            v = text(n)
            if v is not None:
                if now() < f.get('fresh', 0): f['first'] = v
                f['last'] = v
    def keys(k, m):
        if f['n'] is not None and f['secret'] and k != 'enter': return
        app, win = front(); win is not None and pid(app) != mine and seen.append({**about('keys', app, win), 'keys': [n for n, b in (('ctrl', 4), ('alt', 8), ('shift', 1)) if m & b] + [k]})
    was, held, start, rest, restAt, look, lookAt, frontAt, last, title, buf = 0, set(), (0, 0), (0, 0), 0, None, 0, 0, None, '', b''
    print(json.dumps({'ready': True}), flush=True); BUT = {'left': 256, 'middle': 512, 'right': 1024}
    while True:
        if select.select([0], [], [], 0.012)[0]:
            b = os.read(0, 65536)
            if not b: return
            buf += b
            while b'\n' in buf:
                line, buf = buf.split(b'\n', 1); m = json.loads(line)
                if m['op'] == 'end': settle(True)
                print(json.dumps({'id': m['id'], 'ok': True, 'result': seen}), flush=True); seen = []
        try:
            x, y, m = pointer(); t = now()
            if abs(x - rest[0]) > 3 or abs(y - rest[1]) > 3: rest, restAt, look = (x, y), t, None
            for b, bit in BUT.items():
                if (m & bit) == (was & bit): continue
                if m & bit:
                    u = look if look and t - lookAt < 600 else under(x, y); settle(False)
                    if u[2] is not None and pid(u[2]) != mine: seen.append({**about('click', u[2], u[3], u[4]), 'at': t, 'button': b, 'x': x, 'y': y, 'name': u[0], 'kind': u[1]})
                    start, look = (x, y), None
                elif b == 'left' and (abs(x - start[0]) > 24 or abs(y - start[1]) > 24):
                    u = under(x, y); u[2] is not None and pid(u[2]) != mine and seen.append({**about('drop', u[2], u[3], u[4]), 'x': x, 'y': y, 'name': u[0], 'kind': u[1]})
            was = m
            if not m & 0x700 and t - restAt > 90 and t - lookAt > 500: look, lookAt = under(x, y), now()   # while the pointer rests: a menu is gone the moment you click
            km = ctypes.create_string_buffer(32); X.XQueryKeymap(d, km); on = lambda k: bool(km.raw[code[k] >> 3] & (1 << (code[k] & 7))) if code[k] else False
            for k in ALONE:
                if on(k) and k not in held: held.add(k); m & (8 | 64) or (settle(False), keys(k, m & ~8))
                elif not on(k): held.discard(k)
            if bool(m & 4) != bool(m & 8):   # letters only together with Ctrl or Alt
                for k in code:
                    if k in ALONE: continue
                    if on(k) and k not in held:
                        held.add(k); settle(False); keys(k, m)
                        if m & 4 and k in 'vxzy': f['fresh'] = now() + 350
                    elif not on(k): held.discard(k)
            else: held -= {k for k in code if k not in ALONE}
            if t - frontAt > 80:
                frontAt = t; app, win = front()
                if win is not None and pid(app) != mine:
                    n = win.get_name() or ''
                    if win != last: last, title = win, n; seen.append(about('front', app, win))
                    elif n != title: title = n; seen.append(about('title', app, win))
                    field(app, win)
        except Exception: continue

if 'watch' in sys.argv: watch(); sys.exit()
print(json.dumps({'ready': True}), flush=True)
for line in sys.stdin:
    try:
        m = json.loads(line); r = {'read': read, 'act': act, 'focused': focused}[m['op']](m.get('args', {})); print(json.dumps({'id': m['id'], 'ok': True, 'result': r}), flush=True)
    except Exception as e: print(json.dumps({'id': m.get('id') if isinstance(m, dict) else None, 'ok': False, 'error': str(e)}), flush=True)
