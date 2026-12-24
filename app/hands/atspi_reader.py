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
    kinds = args.get('kinds'); every = args.get('all'); stack = [(win, 0)]
    while stack and len(out) < limit and time.time() < end:
        node, depth = stack.pop()
        try:
            st = node.get_state_set()
            if depth and not st.contains(Atspi.StateType.SHOWING) and not (every and st.contains(Atspi.StateType.VISIBLE)): continue
            role = ROLES.get(node.get_role_name()); label = (node.get_name() or '').strip()
            if role and not label and role not in QUIET: label = (node.get_description() or '').strip()   # an icon without a name often explains itself
            if role and (not kinds or role in kinds):
                val = ''
                if role in ('field', 'number field', 'dropdown'):
                    t = node.get_text_iface()
                    if t: val = Atspi.Text.get_text(t, 0, min(200, Atspi.Text.get_character_count(t)))
                e = node.get_extents(Atspi.CoordType.SCREEN)
                if (label or val or role == 'field' or role == 'password field') and e.width > 0 and e.height > 0:
                    i = first + len(out) + 1; known[i] = node
                    it = {'id': i, 'kind': role, 'name': label[:120]}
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

print(json.dumps({'ready': True}), flush=True)
for line in sys.stdin:
    try:
        m = json.loads(line); r = {'read': read, 'act': act, 'focused': focused}[m['op']](m.get('args', {})); print(json.dumps({'id': m['id'], 'ok': True, 'result': r}), flush=True)
    except Exception as e: print(json.dumps({'id': m.get('id') if isinstance(m, dict) else None, 'ok': False, 'error': str(e)}), flush=True)
