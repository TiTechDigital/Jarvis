# The part of Jarvis that moves the mouse, types, reads windows and changes
# settings on Windows. It listens to Jarvis only, through its own input stream.
# When you gave him administrator rights there is a second one of these. It has no
# input stream, so it calls Jarvis on a private line and obeys nobody else.
param([string]$Line, [string]$Key, [int]$Boss)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
# Windows PowerShell 5 would otherwise wrap lists in an extra layer.
Remove-TypeData System.Array -ErrorAction SilentlyContinue
$src = @'
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

namespace Jv {
  public class Win { public long id; public string title; public string app; public int pid; public bool active; public bool minimized; public int x; public int y; public int w; public int h; }

  public static class Native {
    [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
    [StructLayout(LayoutKind.Sequential)] public struct MOUSEINPUT { public int dx, dy; public uint data, flags, time; public IntPtr extra; }
    [StructLayout(LayoutKind.Sequential)] public struct KEYBDINPUT { public ushort vk, scan; public uint flags, time; public IntPtr extra; }
    [StructLayout(LayoutKind.Explicit)] public struct UNION { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
    [StructLayout(LayoutKind.Sequential)] public struct INPUT { public uint type; public UNION u; }
    delegate bool EnumProc(IntPtr h, IntPtr l);
    [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint n, INPUT[] i, int size);
    [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
    [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
    [DllImport("user32.dll")] static extern bool GetCursorPos(out POINT p);
    [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(POINT p);
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint f);
    [DllImport("user32.dll")] static extern int GetSystemMetrics(int i);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
    [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc p, IntPtr l);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int c);
    [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int w, int t, uint f);
    [DllImport("user32.dll")] static extern bool AttachThreadInput(uint a, uint b, bool on);
    [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr h);
    [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint c);
    [DllImport("user32.dll", EntryPoint = "GetWindowLong")] static extern int GetWindowLong(IntPtr h, int i);
    [DllImport("user32.dll")] static extern bool SystemParametersInfo(uint a, uint b, ref RECT r, uint c);
    [DllImport("user32.dll")] public static extern bool LockWorkStation();
    [DllImport("shell32.dll")] static extern int SHQueryUserNotificationState(out int s);
    // What Windows itself says: may something pop up now, or is a game, a film or a presentation running?
    public static int Mood() { int s; try { return SHQueryUserNotificationState(out s) == 0 ? s : 5; } catch { return 5; } }
    [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr v);
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int n);

    [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr v);
    public static void Sharp() { Fine(); try { if (SetProcessDpiAwarenessContext(new IntPtr(-4))) return; } catch { } try { SetProcessDPIAware(); } catch { } }
    public static void Fine() { try { SetThreadDpiAwarenessContext(new IntPtr(-4)); } catch { } }

    static void Send(params INPUT[] a) { if (SendInput((uint)a.Length, a, Marshal.SizeOf(typeof(INPUT))) != a.Length) throw new Exception("Windows blocked the input. The window in front may be running as administrator."); }
    static INPUT Mouse(uint f, int x, int y, int data) { INPUT i = new INPUT(); i.type = 0; i.u.mi.dx = x; i.u.mi.dy = y; i.u.mi.flags = f; i.u.mi.data = unchecked((uint)data); return i; }
    static INPUT Key(ushort vk, ushort scan, uint f) { INPUT i = new INPUT(); i.type = 1; i.u.ki.vk = vk; i.u.ki.scan = scan; i.u.ki.flags = f; return i; }

    public static void Move(int x, int y) {
      int l = GetSystemMetrics(76), t = GetSystemMetrics(77), w = GetSystemMetrics(78), h = GetSystemMetrics(79);
      Send(Mouse(0x0001 | 0x8000 | 0x4000, (int)Math.Round((x - l) * 65535.0 / Math.Max(1, w - 1)), (int)Math.Round((y - t) * 65535.0 / Math.Max(1, h - 1)), 0));
      SetCursorPos(x, y);
    }
    // Moves like a hand does: quick at first, slower at the end, in about a sixth of a second.
    public static void Glide(int x, int y) {
      POINT p; if (!GetCursorPos(out p)) { Move(x, y); return; } double far = Math.Sqrt((double)(x - p.X) * (x - p.X) + (double)(y - p.Y) * (y - p.Y)); int n = far < 6 ? 1 : (int)Math.Min(14, 4 + far / 90);
      for (int i = 1; i <= n; i++) { double k = 1 - Math.Pow(1 - (double)i / n, 3); Move((int)Math.Round(p.X + (x - p.X) * k), (int)Math.Round(p.Y + (y - p.Y) * k)); if (i < n) Thread.Sleep(10); }
      Thread.Sleep(40);
    }
    public static string Class(IntPtr h) { StringBuilder s = new StringBuilder(128); GetClassName(h, s, 128); return s.ToString(); }
    public static void Click(string b, int n) {
      uint d = b == "right" ? 0x0008u : b == "middle" ? 0x0020u : 0x0002u;
      for (int i = 0; i < n; i++) { Send(Mouse(d, 0, 0, 0)); Thread.Sleep(30); Send(Mouse(d * 2, 0, 0, 0)); Thread.Sleep(60); }
    }
    public static void Press(string b, bool down) { uint d = b == "right" ? 0x0008u : 0x0002u; Send(Mouse(down ? d : d * 2, 0, 0, 0)); }
    // Programs take hold of a thing only when they see the pointer travel, so it goes there in small steps. The button always comes up again.
    public static void Drag(int x, int y) {
      POINT p; if (!GetCursorPos(out p)) { p.X = x; p.Y = y; } Send(Mouse(0x0002, 0, 0, 0));
      try { Thread.Sleep(90); for (int i = 1; i <= 16; i++) { Move((int)Math.Round(p.X + (x - p.X) * i / 16.0), (int)Math.Round(p.Y + (y - p.Y) * i / 16.0)); Thread.Sleep(14); } Thread.Sleep(120); } finally { Send(Mouse(0x0004, 0, 0, 0)); }
    }
    public static void Scroll(int steps) { Scroll(steps, false); }
    public static void Scroll(int steps, bool side) { for (int i = 0; i < Math.Min(40, Math.Abs(steps)); i++) { Send(Mouse(side ? 0x1000u : 0x0800u, 0, 0, (steps > 0) == side ? 120 : -120)); Thread.Sleep(12); } }
    public static void Hold(int[] vks, bool down) { foreach (int k in vks) Send(Key((ushort)k, 0, (down ? 0u : 2u) | (Extended(k) ? 1u : 0u))); Thread.Sleep(20); }
    public static void Type(string s) {
      foreach (char c in s.Replace("\r\n", "\n")) {
        if (c == '\n') { Send(Key(0x0D, 0, 0), Key(0x0D, 0, 2)); } else if (c == '\t') { Send(Key(0x09, 0, 0), Key(0x09, 0, 2)); } else { Send(Key(0, c, 4), Key(0, c, 6)); }
        Thread.Sleep(4);
      }
    }
    static bool Extended(int vk) { return (vk >= 0x21 && vk <= 0x28) || vk == 0x2D || vk == 0x2E || vk == 0x5B || (vk >= 0xAD && vk <= 0xB3); }
    public static void Keys(int[] vks) {
      foreach (int k in vks) { Send(Key((ushort)k, 0, Extended(k) ? 1u : 0u)); Thread.Sleep(10); }
      Array.Reverse(vks); foreach (int k in vks) Send(Key((ushort)k, 0, 2u | (Extended(k) ? 1u : 0u)));
    }

    public static List<Win> Windows() {
      List<Win> list = new List<Win>(); IntPtr fg = GetForegroundWindow();
      EnumWindows(delegate(IntPtr h, IntPtr l) {
        if (!IsWindowVisible(h)) return true; int ex = GetWindowLong(h, -20); bool appWin = (ex & 0x40000) != 0;
        if (((ex & 0x80) != 0 || GetWindow(h, 4) != IntPtr.Zero) && !appWin) return true;
        int cloaked = 0; try { DwmGetWindowAttribute(h, 14, out cloaked, 4); } catch { } if (cloaked != 0) return true;
        StringBuilder sb = new StringBuilder(512); GetWindowText(h, sb, 512); if (sb.Length == 0) return true;
        uint pid; GetWindowThreadProcessId(h, out pid); RECT r; GetWindowRect(h, out r); string n = ""; try { n = Process.GetProcessById((int)pid).ProcessName; } catch { }
        if (sb.ToString() == "Program Manager") return true;
        Win w = new Win(); w.id = h.ToInt64(); w.title = sb.ToString(); w.app = n; w.pid = (int)pid; w.active = h == fg; w.minimized = IsIconic(h); w.x = r.L; w.y = r.T; w.w = r.R - r.L; w.h = r.B - r.T; list.Add(w); return true;
      }, IntPtr.Zero);
      return list;
    }
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr SendMessageTimeout(IntPtr h, uint m, IntPtr w, string l, uint f, uint ms, out IntPtr r);
    // Tells every open program that the colours have changed, so that they follow at once.
    public static void Colours() { IntPtr r; SendMessageTimeout(new IntPtr(0xffff), 0x001A, IntPtr.Zero, "ImmersiveColorSet", 2, 800, out r); }
    static int Owner(IntPtr h) { uint p; GetWindowThreadProcessId(h, out p); return (int)p; }
    // What is on the screen besides the windows with a name: open menus, the taskbar, the icons near the clock, Start, the desktop.
    public static List<Win> Others(int mine) {
      List<Win> list = new List<Win>(); List<long> named = new List<long>(); foreach (Win w in Windows()) named.Add(w.id);
      EnumWindows(delegate(IntPtr h, IntPtr l) {
        if (!IsWindowVisible(h) || IsIconic(h) || named.Contains(h.ToInt64()) || Owner(h) == mine) return true;
        int cloaked = 0; try { DwmGetWindowAttribute(h, 14, out cloaked, 4); } catch { } if (cloaked != 0) return true;
        RECT r; GetWindowRect(h, out r); if (r.R - r.L < 8 || r.B - r.T < 8) return true; string c = Class(h); if (c.StartsWith("tooltips_") || c.StartsWith("IME") || c.StartsWith("MSCTFIME")) return true;
        StringBuilder sb = new StringBuilder(256); GetWindowText(h, sb, 256);
        Win w = new Win(); w.id = h.ToInt64(); w.app = c; w.pid = Owner(h); w.x = r.L; w.y = r.T; w.w = r.R - r.L; w.h = r.B - r.T;
        w.title = c == "#32768" ? "open menu" : c.EndsWith("TrayWnd") ? "taskbar" : c == "NotifyIconOverflowWindow" || c == "TopLevelWindowForWin32XamlIsland" ? "icons near the clock" : c == "Progman" || c == "WorkerW" ? "desktop" : sb.Length > 0 ? sb.ToString() : "pop-up"; list.Add(w); return true;
      }, IntPtr.Zero);
      return list;
    }
    // Is something else lying on this point? His own round window does not count.
    public static bool Covered(int x, int y, long id, int mine) { POINT p; p.X = x; p.Y = y; IntPtr h = WindowFromPoint(p); if (h == IntPtr.Zero) return true; h = GetAncestor(h, 2); return h.ToInt64() != id && Owner(h) != mine; }
    public static bool Named(long id) { foreach (Win w in Windows()) if (w.id == id) return true; return false; }
    public static void Front(long id) {
      IntPtr h = new IntPtr(id); if (IsIconic(h)) ShowWindow(h, 9);
      uint pid; uint a = GetWindowThreadProcessId(GetForegroundWindow(), out pid), me = GetCurrentThreadId();
      Send(Key(0x12, 0, 0), Key(0x12, 0, 2));      // Windows only allows a switch right after input
      if (a != me) AttachThreadInput(me, a, true); BringWindowToTop(h); SetForegroundWindow(h); if (a != me) AttachThreadInput(me, a, false);
    }
    public static void Do(long id, string what) {
      IntPtr h = new IntPtr(id);
      if (what == "focus") { Front(id); return; } if (what == "close") { PostMessage(h, 0x0010, IntPtr.Zero, IntPtr.Zero); return; }
      if (what == "minimize") { ShowWindow(h, 6); return; } if (what == "maximize") { ShowWindow(h, 3); return; } if (what == "restore") { ShowWindow(h, 9); Front(id); return; }
      ShowWindow(h, 9); RECT r = new RECT(); SystemParametersInfo(0x30, 0, ref r, 0); int half = (r.R - r.L) / 2;
      SetWindowPos(h, IntPtr.Zero, what == "left" ? r.L : r.L + half, r.T, half, r.B - r.T, 0x0044); Front(id);
    }
  }

  [Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IAudioEndpointVolume {
    int f1(); int f2(); int GetChannelCount(out int n); int SetMasterVolumeLevel(float v, Guid g); int SetMasterVolumeLevelScalar(float v, Guid g); int GetMasterVolumeLevel(out float v); int GetMasterVolumeLevelScalar(out float v);
    int SetChannelVolumeLevel(uint c, float v, Guid g); int SetChannelVolumeLevelScalar(uint c, float v, Guid g); int GetChannelVolumeLevel(uint c, out float v); int GetChannelVolumeLevelScalar(uint c, out float v);
    int SetMute([MarshalAs(UnmanagedType.Bool)] bool m, Guid g); int GetMute([MarshalAs(UnmanagedType.Bool)] out bool m);
  }
  [Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDevice { int Activate(ref Guid id, int ctx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o); }
  [Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDeviceEnumerator { int f1(); int GetDefaultAudioEndpoint(int flow, int role, out IMMDevice d); }
  [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumerator { }
  public static class Sound {
    static IAudioEndpointVolume Ep() { IMMDevice d; Marshal.ThrowExceptionForHR(((IMMDeviceEnumerator)(new MMDeviceEnumerator())).GetDefaultAudioEndpoint(0, 1, out d)); Guid g = typeof(IAudioEndpointVolume).GUID; object o; Marshal.ThrowExceptionForHR(d.Activate(ref g, 23, IntPtr.Zero, out o)); return (IAudioEndpointVolume)o; }
    public static int Get() { float v; Marshal.ThrowExceptionForHR(Ep().GetMasterVolumeLevelScalar(out v)); return (int)Math.Round(v * 100); }
    public static bool Muted() { bool m; Marshal.ThrowExceptionForHR(Ep().GetMute(out m)); return m; }
    public static void Set(int n) { Marshal.ThrowExceptionForHR(Ep().SetMasterVolumeLevelScalar(Math.Max(0, Math.Min(100, n)) / 100f, Guid.Empty)); }
    public static void Mute(bool on) { Marshal.ThrowExceptionForHR(Ep().SetMute(on, Guid.Empty)); }
  }
  // Everything Jarvis asks comes in here. What your hand does with the pointer is done at once, on its own thread.
  // It would otherwise wait behind reading a window or listing the programs, which can take seconds.
  public static class Door {
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool GetNamedPipeServerProcessId(IntPtr h, out uint id);
    // Another program could pretend to be that line. Whoever holds the other end has to be the Jarvis that started this.
    public static bool Is(IntPtr h, int boss) { uint id; return GetNamedPipeServerProcessId(h, out id) && id == (uint)boss; }
    static readonly Queue<string> later = new Queue<string>(); static readonly object key = new object(), pen = new object(); static bool shut; static System.IO.TextWriter o;
    public static void Open(System.IO.TextReader i, System.IO.TextWriter w) {
      o = w; Thread t = new Thread(delegate() {
        Native.Fine(); string l; try { while ((l = i.ReadLine()) != null) { if (l.Length > 2 && l[1] == ' ') Quick(l.Split(' ')); else lock (key) { later.Enqueue(l); Monitor.Pulse(key); } } } catch { }
        lock (key) { shut = true; Monitor.Pulse(key); }
      }); t.IsBackground = true; t.Start();
    }
    public static string Next() { lock (key) { while (later.Count == 0 && !shut) Monitor.Wait(key); return later.Count > 0 ? later.Dequeue() : null; } }
    public static void Say(string s) { lock (pen) { o.WriteLine(s); o.Flush(); } }
    static string Text(string s) { StringBuilder b = new StringBuilder("\""); foreach (char c in s) { if (c == '"' || c == '\\') b.Append('\\').Append(c); else if (c < ' ' || c > '~') b.Append("\\u").Append(((int)c).ToString("x4")); else b.Append(c); } return b.Append('"').ToString(); }
    static string All(System.IO.StreamReader r) { StringBuilder b = new StringBuilder(); char[] c = new char[4096]; int n; while ((n = r.Read(c, 0, c.Length)) > 0) if (b.Length < 4000000) b.Append(c, 0, n); return b.ToString(); }
    // A command runs beside everything else, so the mouse does not stand still until it is done.
    public static void Run(long id, string shell, string command, string dir, int ms) {
      Thread t = new Thread(delegate() {
        try {
          ProcessStartInfo i = new ProcessStartInfo(shell, "-NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command -"); i.UseShellExecute = false; i.CreateNoWindow = true; i.WorkingDirectory = dir;
          i.RedirectStandardInput = i.RedirectStandardOutput = i.RedirectStandardError = true; i.StandardOutputEncoding = i.StandardErrorEncoding = new UTF8Encoding(false);
          using (Process p = Process.Start(i)) {
            string[] got = new string[] { "", "" }; Thread a = new Thread(delegate() { try { got[0] = All(p.StandardOutput); } catch { } }), b = new Thread(delegate() { try { got[1] = All(p.StandardError); } catch { } }); a.IsBackground = b.IsBackground = true; a.Start(); b.Start();
            byte[] w = new UTF8Encoding(false).GetBytes("[Console]::OutputEncoding=[Text.Encoding]::UTF8\n" + command + "\n"); p.StandardInput.BaseStream.Write(w, 0, w.Length); p.StandardInput.BaseStream.Close();
            bool done = p.WaitForExit(ms); if (!done) { try { p.Kill(); } catch { } } a.Join(2000); b.Join(2000);
            Say("{\"id\":" + id + ",\"ok\":true,\"result\":{\"code\":" + (done ? p.ExitCode : 1) + ",\"out\":" + Text(got[0]) + ",\"err\":" + Text(done ? got[1] : got[1] + "\nIt took too long and was stopped.") + "}}");
          }
        } catch (Exception e) { Say("{\"id\":" + id + ",\"ok\":false,\"error\":" + Text(e.Message) + "}"); }
      }); t.IsBackground = true; t.Start();
    }
    static void Quick(string[] a) {
      try {
        if (a[0] == "m") Native.Move(int.Parse(a[2]), int.Parse(a[3])); else if (a[0] == "b") Native.Press(a[2], a[3] == "1"); else if (a[0] == "w") Native.Scroll(int.Parse(a[2])); else throw new Exception("Unknown request");
        Say("{\"id\":" + a[1] + ",\"ok\":true,\"result\":true}");
      } catch (Exception e) { Say("{\"id\":" + a[1] + ",\"ok\":false,\"error\":\"" + e.Message.Replace('\\', '/').Replace('"', '\'').Replace("\r", " ").Replace("\n", " ") + "\"}"); }
    }
  }
}
'@
Add-Type -TypeDefinition $src
[Jv.Native]::Sharp()
$haveUia = $false
try { Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes; $haveUia = $true } catch { }

$known = @{}; $aside = @{}; $mine = 0
# A name for things that have none: what the program says when the pointer rests on them, or what its makers called them.
function Get-Label($c, $k) {
  $n = ([string]$c.Name).Trim(); if ($n) { return $n }
  if ($k -in 'label', 'heading', 'image', 'page') { return '' }
  $n = ([string]$c.HelpText).Trim(); if ($n -or $k -eq 'field') { return $n }
  $n = [string]$c.AutomationId; if ($n -cmatch '^[A-Za-z][A-Za-z_. -]{2,40}$') { return ($n -creplace '([a-z])([A-Z])', '$1 $2' -replace '[_. -]+', ' ').Trim().ToLower() }
  ''
}
function Read-Window($a) {
  if (-not $haveUia) { throw 'Reading windows is not available on this computer.' }
  if ($a.mine) { $script:mine = [int]$a.mine }
  # What he looks up by himself between two steps must not change the numbers of the list he was given.
  $table = @{}; $n = 0; if ($a.aside) { $script:aside = $table; $n = 100000 } else { $script:known = $table }
  $h = [Jv.Native]::GetForegroundWindow()
  if ($a.window) { $m = [Jv.Native]::Windows() | Where-Object { ($_.title + ' ' + $_.app) -like ('*' + $a.window + '*') } | Select-Object -First 1; if ($m) { $h = [IntPtr]$m.id } }
  $limit = 140; if ($a.limit) { $limit = [int]$a.limit }
  $out = New-Object System.Collections.ArrayList; $title = ''; $clock = [System.Diagnostics.Stopwatch]::StartNew()
  if ($h -ne [IntPtr]::Zero) { try { $title = Read-Part $h $a '' $limit $table $n $out } catch { if (-not $a.rest) { throw } } }
  if ($a.rest) {
    foreach ($w in [Jv.Native]::Others($script:mine)) {
      if ($clock.ElapsedMilliseconds -gt 5000) { break }; if ($w.id -eq $h.ToInt64()) { continue }
      try { [void](Read-Part ([IntPtr]$w.id) $a $w.title ($out.Count + 120) $table $n $out) } catch { }
    }
  }
  @{ window = $title; items = $out }
}
function Read-Part([IntPtr]$h, $a, $place, $limit, $table, $first, $out) {
  $AE = [System.Windows.Automation.AutomationElement]; $root = $AE::FromHandle($h)
  $cache = New-Object System.Windows.Automation.CacheRequest
  foreach ($p in $AE::NameProperty, $AE::ControlTypeProperty, $AE::BoundingRectangleProperty, $AE::IsEnabledProperty, $AE::IsOffscreenProperty, $AE::IsPasswordProperty, $AE::HasKeyboardFocusProperty, $AE::HelpTextProperty, $AE::AutomationIdProperty) { $cache.Add($p) }
  $cond = New-Object System.Windows.Automation.PropertyCondition($AE::IsControlElementProperty, $true); $below = [System.Windows.Automation.TreeScope]::Descendants
  # A browser shows the inside of its page only after someone asked for it, and then needs a moment.
  if ([Jv.Native]::Class($h) -match '^(Chrome_WidgetWin|MozillaWindowClass)') {
    $isDoc = New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, [System.Windows.Automation.ControlType]::Document); $tag = "$h " + $root.Current.Name
    for ($try = 0; $try -lt 5 -and $script:shown -ne $tag; $try++) {
      try { $doc = $root.FindFirst($below, $isDoc); if ($doc -and $doc.FindFirst($below, $cond)) { break } } catch { }
      Start-Sleep -Milliseconds 300
    }
    $script:shown = $tag
  }
  # Only the kinds that were asked for: a page has thousands of pieces of text and a few buttons.
  $only = $cond
  if ($a.kinds) { try {
    $names = @(); foreach ($k in $a.kinds) { $names += switch ($k) { 'button' { 'Button', 'SplitButton' } 'link' { 'Hyperlink' } 'field' { 'Edit' } 'password field' { 'Edit' } 'dropdown' { 'ComboBox' } 'tab' { 'TabItem' } 'list item' { 'ListItem', 'TreeItem' } 'checkbox' { 'CheckBox' } 'radio' { 'RadioButton' } 'menu item' { 'MenuItem' } 'menu' { 'Menu' } 'slider' { 'Slider' } 'number field' { 'Spinner' } 'item' { 'Custom' } 'cell' { 'DataItem' } } }
    [System.Windows.Automation.Condition[]]$parts = $names | Select-Object -Unique | ForEach-Object { New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, [System.Windows.Automation.ControlType]::$_) }
    if ($parts.Length -ge 2) { $only = New-Object System.Windows.Automation.OrCondition -ArgumentList (, $parts) }
  } catch { $only = $cond } }
  $TP = [System.Windows.Automation.TogglePattern]; $SP = [System.Windows.Automation.SelectionItemPattern]; $states = $false
  try { $more = $cache.Clone(); $more.Add($TP::Pattern); $more.Add($TP::ToggleStateProperty); $more.Add($SP::Pattern); $more.Add($SP::IsSelectedProperty); $scope = $more.Activate(); try { $found = $root.FindAll($below, $only); $states = $true } finally { $scope.Dispose() } } catch { $states = $false }
  if (-not $states) { $scope = $cache.Activate(); try { $found = $root.FindAll($below, $only) } finally { $scope.Dispose() } }
  $kinds = @{ Button = 'button'; SplitButton = 'button'; CheckBox = 'checkbox'; RadioButton = 'radio'; MenuItem = 'menu item'; Hyperlink = 'link'; Edit = 'field'; Document = 'page'; ComboBox = 'dropdown'; TabItem = 'tab'; ListItem = 'list item'; TreeItem = 'list item'; DataItem = 'cell'; Slider = 'slider'; Spinner = 'number field'; Text = 'label'; Header = 'heading'; HeaderItem = 'heading'; Image = 'image'; Custom = 'item' }
  foreach ($e in $found) {
    if ($out.Count -ge $limit) { break }
    $c = $e.Cached; if ($c.IsOffscreen -and -not $a.all) { continue }
    $k = $kinds[$c.ControlType.ProgrammaticName.Replace('ControlType.', '')]; if (-not $k) { continue }
    $r = $c.BoundingRectangle; if ($r.IsEmpty -or $r.Width -lt 1) { if (-not $a.all) { continue }; $r = New-Object System.Windows.Rect(0, 0, 1, 1) }
    $name = Get-Label $c $k; if (-not $name -and $k -ne 'field') { continue }
    if ($c.IsPassword) { $k = 'password field' }; if ($a.kinds -and $a.kinds -notcontains $k) { continue }
    $x = [int]($r.X + $r.Width / 2); $y = [int]($r.Y + $r.Height / 2); if ($place -and [Jv.Native]::Covered($x, $y, $h.ToInt64(), $script:mine)) { continue }
    $n = $first + $out.Count + 1; $table[$n] = @{ e = $e; h = $h.ToInt64() }
    $it = [ordered]@{ id = $n; kind = $k; name = $name.Substring(0, [Math]::Min($(if ($a.whole) { 6000 } else { 120 }), $name.Length)); at = @($x, $y) }
    if ($place) { $it.in = $place }; if ($a.boxes) { $it.box = @([int]$r.X, [int]$r.Y, [int]$r.Width, [int]$r.Height) }
    if ($k -eq 'field') { $v = $null; if ($e.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern, [ref]$v)) { $t = [string]$v.Current.Value; if ($t) { $it.value = $t.Substring(0, [Math]::Min($(if ($a.whole) { 6000 } else { 200 }), $t.Length)) } } }
    # Is the switch on, is the tab the open one? Without this he would press what is on already.
    if ($states) { $v = $null; if ($e.TryGetCachedPattern($TP::Pattern, [ref]$v)) { $it.on = $v.Cached.ToggleState -eq 'On' } elseif ($e.TryGetCachedPattern($SP::Pattern, [ref]$v)) { if ($v.Cached.IsSelected) { $it.selected = $true } } }
    if ($c.HasKeyboardFocus) { $it.focused = $true }; if (-not $c.IsEnabled) { $it.disabled = $true }
    [void]$out.Add($it)
  }
  $root.Current.Name
}
# Where to click a thing: the point it names itself, as the middle of a link over two lines is beside it.
function Get-Spot($e) { $q = New-Object System.Windows.Point; try { if ($e.TryGetClickablePoint([ref]$q)) { return @([int]$q.X, [int]$q.Y) } } catch { }; $r = $e.Current.BoundingRectangle; if ($r.IsEmpty) { throw 'That is not on the screen any more. Read the window again.' }; @([int]($r.X + $r.Width / 2), [int]($r.Y + $r.Height / 2)) }
function Use-Item($a) {
  $i = [int]$a.id; $it = if ($i -gt 100000) { $script:aside[$i] } else { $script:known[$i] }; if (-not $it) { throw 'That item is not in the last reading. Read the window again.' }
  $e = $it.e; $c = $e.Current
  if ($a.do -eq 'info') { return @{ kind = $c.ControlType.ProgrammaticName.Replace('ControlType.', '').ToLower(); name = Get-Label $c 'button'; secret = $c.IsPassword } }
  if ($a.do -eq 'show') {
    $s = $null; if ($e.TryGetCurrentPattern([System.Windows.Automation.ScrollItemPattern]::Pattern, [ref]$s)) { $s.ScrollIntoView(); Start-Sleep -Milliseconds 220 }
    $r = $e.Current.BoundingRectangle; if ($r.IsEmpty) { return @{ done = $false } }; return @{ done = -not $e.Current.IsOffscreen; at = @([int]($r.X + $r.Width / 2), [int]($r.Y + $r.Height / 2)) }
  }
  if ($a.do -eq 'focus') { $e.SetFocus(); return @{ done = $true } }
  $p = $null; $row = $c.ControlType.ProgrammaticName -match 'ListItem|TreeItem|DataItem'
  # Rows of a list only get marked that way. A real click does what a click of yours would do.
  if ($a.do -ne 'spot' -and -not ($row -and -not $c.IsOffscreen)) {
    if ($e.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern, [ref]$p)) { $p.Invoke(); return @{ done = $true } }
    if ($e.TryGetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern, [ref]$p)) { $p.Toggle(); return @{ done = $true; once = $true } }
    if ($e.TryGetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern, [ref]$p)) { $p.Select(); return @{ done = $true } }
    if ($e.TryGetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern, [ref]$p)) { if ($p.Current.ExpandCollapseState -eq 'Expanded') { $p.Collapse() } else { $p.Expand() }; return @{ done = $true; once = $true } }
  }
  $at = Get-Spot $e
  # A window that lies behind another one comes forward first. The click would land on the wrong one otherwise.
  if ([Jv.Native]::Covered($at[0], $at[1], $it.h, $script:mine) -and [Jv.Native]::Named($it.h)) { [Jv.Native]::Front($it.h); Start-Sleep -Milliseconds 200; $at = Get-Spot $e }
  @{ done = $false; at = $at }
}
# Dark mode, Bluetooth and Wi-Fi without a trip through the settings. Says how it was.
function Switch-Setting($a) {
  $set = $a.PSObject.Properties.Name -contains 'on'
  if ($a.what -eq 'dark mode') {
    $key = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize'; $was = $false; try { $was = (Get-ItemProperty $key -ErrorAction Stop).AppsUseLightTheme -eq 0 } catch { }
    if ($set -and [bool]$a.on -ne $was) { $v = if ($a.on) { 0 } else { 1 }; foreach ($n in 'AppsUseLightTheme', 'SystemUsesLightTheme') { Set-ItemProperty $key $n $v -Type DWord }; [Jv.Native]::Colours() }
    return @{ was = $was }
  }
  $want = switch ($a.what) { 'bluetooth' { 'Bluetooth' } 'wifi' { 'WiFi' } default { throw "I cannot switch $($a.what) here." } }
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $as = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
  $wait = { param($op, $type) $t = $as.MakeGenericMethod($type).Invoke($null, @($op)); if (-not $t.Wait(8000)) { throw 'Windows took too long to answer' }; $t.Result }
  $R = [Windows.Devices.Radios.Radio, Windows.System.Devices, ContentType = WindowsRuntime]; $ok = [Windows.Devices.Radios.RadioAccessStatus, Windows.System.Devices, ContentType = WindowsRuntime]
  [void](& $wait ($R::RequestAccessAsync()) $ok)
  $radio = & $wait ($R::GetRadiosAsync()) ([System.Collections.Generic.IReadOnlyList[Windows.Devices.Radios.Radio]]) | ForEach-Object { $_ } | Where-Object { [string]$_.Kind -eq $want } | Select-Object -First 1
  if (-not $radio) { throw "I found no $($a.what) in this computer that I can switch." }
  $was = [string]$radio.State -eq 'On'
  if ($set -and [bool]$a.on -ne $was) { $to = if ($a.on) { 'On' } else { 'Off' }; $got = & $wait ($radio.SetStateAsync($to)) $ok; if ([string]$got -ne 'Allowed') { throw "Windows did not let me switch $($a.what). open_settings opens its page." } }
  @{ was = $was }
}
function Focused { if (-not $haveUia) { return @{ secret = $false } } try { @{ secret = [bool][System.Windows.Automation.AutomationElement]::FocusedElement.Current.IsPassword } } catch { @{ secret = $false } } }

$ops = @{
  ping       = { @{ uia = $haveUia; version = $PSVersionTable.PSVersion.ToString() } }
  windows    = { , @([Jv.Native]::Windows()) }
  windowDo   = { param($a) [Jv.Native]::Do([long]$a.id, $a.action); $true }
  desktop    = { (New-Object -ComObject Shell.Application).MinimizeAll(); $true }
  move       = { param($a) [Jv.Native]::Move($a.x, $a.y); $true }
  glide      = { param($a) [Jv.Native]::Glide($a.x, $a.y); $true }
  click      = { param($a) if ($a.hold) { $v = [int[]]$a.hold; [Jv.Native]::Hold($v, $true); try { [Jv.Native]::Click($a.button, $a.count) } finally { [Jv.Native]::Hold($v, $false) } } else { [Jv.Native]::Click($a.button, $a.count) }; $true }
  press      = { param($a) [Jv.Native]::Press($a.button, [bool]$a.down); $true }
  drag       = { param($a) [Jv.Native]::Drag($a.x, $a.y); $true }
  scroll     = { param($a) [Jv.Native]::Scroll($a.steps, [bool]$a.side); $true }
  type       = { param($a) [Jv.Native]::Type($a.text); $true }
  keys       = { param($a) [Jv.Native]::Keys([int[]]$a.vks); $true }
  volumeGet  = { @{ level = [Jv.Sound]::Get(); muted = [Jv.Sound]::Muted() } }
  volumeSet  = { param($a) [Jv.Sound]::Set($a.level); $true }
  mute       = { param($a) [Jv.Sound]::Mute($a.on); $true }
  apps       = { , @(Get-StartApps | ForEach-Object { @{ name = $_.Name; id = $_.AppID } }) }
  brightGet  = { [int](Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightness).CurrentBrightness }
  brightSet  = { param($a) $m = Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightnessMethods; [void](Invoke-CimMethod -InputObject $m -MethodName WmiSetBrightness -Arguments @{ Timeout = [uint32]1; Brightness = [byte]$a.level }); $true }
  battery    = { $b = Get-CimInstance Win32_Battery | Select-Object -First 1; if ($b) { @{ level = [int]$b.EstimatedChargeRemaining; charging = ($b.BatteryStatus -ne 1) } } else { $null } }
  lock       = { [void][Jv.Native]::LockWorkStation(); $true }
  sleep      = { Add-Type -AssemblyName System.Windows.Forms; [void][System.Windows.Forms.Application]::SetSuspendState('Suspend', $false, $false); $true }
  read       = { param($a) Read-Window $a }
  act        = { param($a) Use-Item $a }
  focused    = { Focused }
  setting    = { param($a) Switch-Setting $a }
  # "Watch me once": its part is made ready only when you ask for it.
  watch      = { param($a) if ($a.on) { if (-not $haveUia) { throw 'Reading windows is not available on this computer.' }; if (-not ('Jv.Watch' -as [type])) { Add-Type -Path (Join-Path $PSScriptRoot 'watch.cs') -ReferencedAssemblies UIAutomationClient, UIAutomationTypes, WindowsBase }; [Jv.Watch]::Start([int]$a.mine) } else { [Jv.Watch]::Stop() }; $true }
  watched    = { , @([Jv.Watch]::Take()) }
  # Which programs listen to your microphone right now: then you are in a call. Windows writes that down for its privacy page. What crashed is left out.
  quiet      = {
    $state = @{ 1 = 'away'; 2 = 'full'; 3 = 'game'; 4 = 'show'; 6 = 'quiet' }[[Jv.Native]::Mood()]; $m = @(); $b = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\microphone'
    $run = $null
    foreach ($d in @(Get-ChildItem $b -ErrorAction SilentlyContinue) + @(Get-ChildItem "$b\NonPackaged" -ErrorAction SilentlyContinue)) {
      try { $p = Get-ItemProperty $d.PSPath; if (-not $p.LastUsedTimeStart -or $p.LastUsedTimeStop -ne 0) { continue }; $n = $d.PSChildName
        if ($null -eq $run) { $run = @(Get-Process -ErrorAction SilentlyContinue | ForEach-Object { try { $_.Path } catch { } } | Where-Object { $_ }) }   # only when there is something to compare
        if ($n.Contains('#')) { $f = $n.Replace('#', '\'); if ($run -contains $f) { $m += $f } } else { $k = '*\WindowsApps\' + $n.Split('_')[0] + '_*'; if ($run -like $k) { $m += $n } } } catch { }
    }
    @{ state = [string]$state; mics = $m }
  }
  asks       = { [bool](Get-Process -Name consent -ErrorAction SilentlyContinue) }
  start      = { param($a) if ($a.id) { Start-Process -FilePath ('shell:AppsFolder\' + $a.id) -Verb RunAs } else { Start-Process -FilePath $a.path -WorkingDirectory (Split-Path -Parent $a.path) }; $true }
}
$utf = New-Object System.Text.UTF8Encoding($false)
if ($Line) {
  $pipe = New-Object System.IO.Pipes.NamedPipeClientStream('.', $Line, [System.IO.Pipes.PipeDirection]::InOut, [System.IO.Pipes.PipeOptions]::Asynchronous); $pipe.Connect(15000)
  if (-not [Jv.Door]::Is($pipe.SafePipeHandle.DangerousGetHandle(), $Boss)) { $pipe.Dispose(); exit 1 }
  $in = New-Object System.IO.StreamReader($pipe, $utf); $o = New-Object System.IO.StreamWriter($pipe, $utf)
} else { $in = New-Object System.IO.StreamReader([Console]::OpenStandardInput(), $utf); $o = New-Object System.IO.StreamWriter([Console]::OpenStandardOutput(), $utf) }
$o.AutoFlush = $true; $o.NewLine = "`n"
[Jv.Door]::Open($in, $o)
[Jv.Door]::Say('{"ready":true,"key":"' + $Key + '"}')
while ($null -ne ($line = [Jv.Door]::Next())) {
  if (-not $line.Trim()) { continue }
  $id = $null
  try {
    $m = $line | ConvertFrom-Json; $id = $m.id
    if ($m.op -eq 'run') { [Jv.Door]::Run([long]$id, (Get-Process -Id $PID).Path, [string]$m.args.command, [string]$m.args.dir, [int]$m.args.ms); continue }
    $op = $ops[[string]$m.op]; if (-not $op) { throw "Unknown request $($m.op)" }
    $r = & $op $m.args
    [Jv.Door]::Say((@{ id = $id; ok = $true; result = $r } | ConvertTo-Json -Depth 6 -Compress))
  } catch { [Jv.Door]::Say((@{ id = $id; ok = $false; error = [string]$_.Exception.Message } | ConvertTo-Json -Compress)) }
}
