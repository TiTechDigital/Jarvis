// "Watch me once": sees what you do, only between "watch me" and "done".
// It takes down the name of what you click, the finished text of a field when you leave it, and shortcuts such as Ctrl+C.
// It never looks at single letters, and of a password box it only takes down that there was one.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Automation;

namespace Jv {
  public class Deed {
    public string k = ""; public long at; public string name = "", kind = "", place = "", button = "", value = "", was = "", app = "", prog = "", title = ""; public long win;
    public int x, y, wx, wy, ww, wh; public string[] keys;
  }
  public static class Watch {
    [StructLayout(LayoutKind.Sequential)] struct POINT { public int X, Y; }
    [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
    [DllImport("user32.dll")] static extern short GetAsyncKeyState(int k);
    [DllImport("user32.dll")] static extern bool GetCursorPos(out POINT p);
    [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(POINT p);
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint f);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
    [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr v);

    static readonly object door = new object(), pen = new object(); static readonly List<Deed> seen = new List<Deed>(); static readonly Dictionary<uint, string[]> names = new Dictionary<uint, string[]>();
    static volatile bool on; static int turn, mine; static long asked;
    static long Now() { return (long)(DateTime.UtcNow - new DateTime(1970, 1, 1)).TotalMilliseconds; }
    static bool Down(int k) { return (GetAsyncKeyState(k) & 0x8000) != 0; }
    static void Put(Deed d) { lock (door) { if (d.at == 0) d.at = Now(); if (seen.Count < 2000) seen.Add(d); } }

    public static void Start(int me) {
      Stop(); lock (door) seen.Clear(); mine = me; asked = Now(); int t = ++turn; on = true;
      Thread hand = new Thread(delegate() { Hand(t); }), field = new Thread(delegate() { Fields(t); }); hand.IsBackground = field.IsBackground = true; hand.Start(); field.Start();
    }
    public static void Stop() { if (!on) return; try { Settle(true); } catch { } on = false; turn++; }
    // What happened since he last asked. When nobody asks for half a minute, watching ends by itself.
    public static Deed[] Take() { lock (door) { asked = Now(); Deed[] l = seen.ToArray(); seen.Clear(); return l; } }
    static bool Goes(int t) { return on && t == turn && Now() - asked < 30000; }

    static void Fine() { try { SetThreadDpiAwarenessContext(new IntPtr(-4)); } catch { } }
    static string Class(IntPtr h) { StringBuilder s = new StringBuilder(128); GetClassName(h, s, 128); return s.ToString(); }
    static string Title(IntPtr h) { StringBuilder s = new StringBuilder(400); GetWindowText(h, s, 400); return s.ToString(); }
    // The name of the program: the one of its file, and the one its makers gave it.
    static string[] Program(uint pid) {
      string[] n; if (names.TryGetValue(pid, out n)) return n; n = new string[] { "", "" };
      try { Process p = Process.GetProcessById((int)pid); n[0] = p.ProcessName; try { n[1] = (p.MainModule.FileVersionInfo.FileDescription ?? "").Trim(); } catch { } } catch { } names[pid] = n; return n;
    }
    static Deed At(string k, IntPtr h) {
      Deed d = new Deed(); d.k = k; d.win = h.ToInt64(); uint pid; GetWindowThreadProcessId(h, out pid); string[] n; lock (names) n = Program(pid); d.app = n[0]; d.prog = n[1]; d.title = Title(h);
      RECT r; if (GetWindowRect(h, out r)) { d.wx = r.L; d.wy = r.T; d.ww = r.R - r.L; d.wh = r.B - r.T; }
      string c = Class(h); d.place = c == "#32768" ? "open menu" : c.EndsWith("TrayWnd") ? "taskbar" : c == "NotifyIconOverflowWindow" || c == "TopLevelWindowForWin32XamlIsland" ? "icons near the clock" : c == "Progman" || c == "WorkerW" ? "desktop" : ""; return d;
    }
    static bool Mine(IntPtr h) { uint pid; GetWindowThreadProcessId(h, out pid); return pid == (uint)mine; }

    static string Kind(string t, bool secret) {
      if (secret) return "password field"; switch (t) {
        case "Button": case "SplitButton": return "button"; case "CheckBox": return "checkbox"; case "RadioButton": return "radio"; case "MenuItem": return "menu item"; case "Hyperlink": return "link"; case "Edit": return "field"; case "Document": return "page";
        case "ComboBox": return "dropdown"; case "TabItem": return "tab"; case "ListItem": case "TreeItem": return "list item"; case "DataItem": return "cell"; case "Slider": return "slider"; case "Spinner": return "number field"; case "Text": return "label"; case "HeaderItem": return "heading"; case "Image": return "image"; case "Custom": return "item"; } return "";
    }
    static bool Press(string k) { return k != "" && k != "page" && k != "label" && k != "heading" && k != "image" && k != "item"; }
    static string Name(AutomationElement.AutomationElementInformation c) { string n = (c.Name ?? "").Trim(); if (n == "") n = (c.HelpText ?? "").Trim(); return n.Length > 120 ? n.Substring(0, 120) : n; }
    // What lies under this point. The words in a button are a thing of their own, so he climbs until he finds what you press.
    static string[] Under(int x, int y) {
      string[] spare = null; try {
        AutomationElement e = AutomationElement.FromPoint(new System.Windows.Point(x, y)); TreeWalker w = TreeWalker.ControlViewWalker;
        for (int i = 0; i < 7 && e != null; i++) {
          AutomationElement.AutomationElementInformation c = e.Current; string t = c.ControlType.ProgrammaticName.Replace("ControlType.", ""); if (t == "Window") break;
          string k = Kind(t, c.IsPassword), n = Name(c); if (Press(k) && (n != "" || k == "field" || k == "password field")) return new string[] { n, k }; if (spare == null && n != "" && k != "" && k != "page") spare = new string[] { n, k }; e = w.GetParent(e);
        }
      } catch { } return spare ?? new string[] { "", "" };
    }

    // ---- the field you write in ---------------------------------------------------------
    static AutomationElement at; static string first = "", last = "", fName = "", fKind = ""; static Deed where; static long fresh;
    static string Read(AutomationElement e) {
      object p; if (e.TryGetCurrentPattern(ValuePattern.Pattern, out p)) { ValuePattern.ValuePatternInformation v = ((ValuePattern)p).Current; return v.IsReadOnly ? null : v.Value ?? ""; }
      if (e.TryGetCurrentPattern(TextPattern.Pattern, out p)) return ((TextPattern)p).DocumentRange.GetText(20000) ?? ""; return null;
    }
    // Takes down what stands in the field now, if you changed it. over: you leave the field.
    static void Settle(bool over) {
      lock (pen) {
        if (at == null) return; if (fKind == "password field") { if (over) at = null; return; }
        string v = last; try { string now = Read(at); if (now != null && (now != "" || last == "")) v = now; } catch { }
        if (v != first) { Deed d = new Deed(); d.k = "text"; d.name = fName; d.kind = fKind; d.value = v; d.was = first; d.app = where.app; d.prog = where.prog; d.title = where.title; d.win = where.win; d.wx = where.wx; d.wy = where.wy; d.ww = where.ww; d.wh = where.wh; Put(d); }
        first = last = v; if (over) at = null;
      }
    }
    static void Fields(int t) {
      Fine(); IntPtr front = IntPtr.Zero; string title = ""; while (Goes(t)) {
        try {
          IntPtr h = GetForegroundWindow(); if (h != front && h != IntPtr.Zero && !Mine(h)) { front = h; title = Title(h); Put(At("front", h)); } else if (h == front) { string n = Title(h); if (n != title) { title = n; Put(At("title", h)); } }
          AutomationElement e = AutomationElement.FocusedElement; if (e != null) lock (pen) {
            if (at == null || !Automation.Compare(e, at)) {
              Settle(true); AutomationElement.AutomationElementInformation c = e.Current; if (c.ProcessId != mine) { string k = Kind(c.ControlType.ProgrammaticName.Replace("ControlType.", ""), c.IsPassword); string v = k == "password field" ? "" : k == "field" || k == "page" || k == "dropdown" || k == "number field" ? Read(e) : null;
                if (v != null) { at = e; first = last = v; fName = Name(c); fKind = k; where = At(k == "password field" ? "secret" : "text", h); where.name = fName; where.kind = k; if (where.k == "secret") Put(where); } }
            } else if (fKind != "password field") { string v = Read(e); if (v != null) { if (Now() < fresh) first = v; last = v; } }
          }
        } catch { lock (pen) { if (at != null && where != null) try { Settle(true); } catch { at = null; } } }
        Thread.Sleep(60);
      }
      on = on && t != turn;
    }

    // ---- the mouse and the shortcuts ------------------------------------------------------
    static readonly int[] Buttons = { 1, 2, 4 }, Alone = { 0x0D, 0x1B, 0x2E, 0x70, 0x71, 0x72, 0x73, 0x74, 0x75, 0x76, 0x77, 0x78, 0x79, 0x7A, 0x7B };
    static readonly string[] Called = { "left", "right", "middle" }, AloneNames = { "enter", "esc", "delete", "f1", "f2", "f3", "f4", "f5", "f6", "f7", "f8", "f9", "f10", "f11", "f12" };
    static void Hand(int t) {
      Fine(); bool[] was = new bool[3], held = new bool[Alone.Length], letters = new bool[256]; for (int i = 0; i < 3; i++) was[i] = Down(Buttons[i]); for (int i = 0; i < held.Length; i++) held[i] = Down(Alone[i]);
      POINT from = new POINT(), rest = new POINT(); string[] under = null; long restAt = 0, lookAt = 0;
      while (Goes(t)) {
        try {
          POINT p; GetCursorPos(out p); long now = Now(); if (Math.Abs(p.X - rest.X) > 3 || Math.Abs(p.Y - rest.Y) > 3) { rest = p; restAt = now; under = null; }
          for (int i = 0; i < 3; i++) {
            bool d = Down(Buttons[i]); if (d == was[i]) continue; was[i] = d; IntPtr h = GetAncestor(WindowFromPoint(p), 2); if (Mine(h)) continue;
            if (d) { string[] u = under != null && now - lookAt < 600 ? under : Under(p.X, p.Y); Settle(false); Deed c = At("click", h); c.at = now; c.button = Called[i]; c.x = p.X; c.y = p.Y; c.name = u[0]; c.kind = u[1]; Put(c); from = p; under = null; lookAt = 0; }
            else if (i == 0 && (Math.Abs(p.X - from.X) > 24 || Math.Abs(p.Y - from.Y) > 24)) { string[] u = Under(p.X, p.Y); Deed c = At("drop", h); c.x = p.X; c.y = p.Y; c.name = u[0]; c.kind = u[1]; Put(c); }
          }
          // While the pointer rests he already looks what is under it. A menu is gone the moment you click.
          if (!was[0] && now - restAt > 90 && now - lookAt > 500) { under = Under(p.X, p.Y); lookAt = Now(); }
          bool ctrl = Down(0x11), alt = Down(0x12), win = Down(0x5B) || Down(0x5C), shift = Down(0x10); IntPtr f = GetForegroundWindow(); if (Mine(f)) { Thread.Sleep(12); continue; }
          for (int i = 0; i < Alone.Length; i++) { bool d = Down(Alone[i]); if (d == held[i]) continue; held[i] = d; if (!d || alt || win) continue; Settle(false); Keys(f, AloneNames[i], ctrl, false, shift); }
          // Letters only together with Ctrl or Alt. Both at once is how some keyboards write signs like @, so that is left alone.
          if (ctrl != alt) for (int k = 0x30; k <= 0x5A; k++) { if (k > 0x39 && k < 0x41) continue; bool d = Down(k); if (d == letters[k]) continue; letters[k] = d; if (!d) continue; Settle(false); Keys(f, ((char)k).ToString().ToLowerInvariant(), ctrl, alt, shift); if (ctrl && (k == 'V' || k == 'X' || k == 'Z' || k == 'Y')) fresh = Now() + 350; }
          else Array.Clear(letters, 0, 256);
        } catch { }
        Thread.Sleep(12);
      }
    }
    static void Keys(IntPtr h, string k, bool ctrl, bool alt, bool shift) {
      lock (pen) if (at != null && fKind == "password field" && k != "enter") return; List<string> l = new List<string>(); if (ctrl) l.Add("ctrl"); if (alt) l.Add("alt"); if (shift) l.Add("shift"); l.Add(k); Deed d = At("keys", h); d.keys = l.ToArray(); Put(d);
    }
  }
}
