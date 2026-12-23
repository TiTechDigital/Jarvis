# The part of Jarvis that moves the mouse, types, reads windows and changes
# settings on Windows. It listens to Jarvis only, through its own input stream.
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
    public static void Drag(int x, int y) { Send(Mouse(0x0002, 0, 0, 0)); Thread.Sleep(80); Move(x, y); Thread.Sleep(80); Send(Mouse(0x0004, 0, 0, 0)); }
    public static void Scroll(int steps) { for (int i = 0; i < Math.Min(40, Math.Abs(steps)); i++) { Send(Mouse(0x0800, 0, 0, steps > 0 ? -120 : 120)); Thread.Sleep(12); } }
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
    static readonly Queue<string> later = new Queue<string>(); static readonly object key = new object(), pen = new object(); static bool shut; static System.IO.TextWriter o;
    public static void Open(System.IO.TextReader i, System.IO.TextWriter w) {
      o = w; Thread t = new Thread(delegate() {
        Native.Fine(); string l; try { while ((l = i.ReadLine()) != null) { if (l.Length > 2 && l[1] == ' ') Quick(l.Split(' ')); else lock (key) { later.Enqueue(l); Monitor.Pulse(key); } } } catch { }
        lock (key) { shut = true; Monitor.Pulse(key); }
      }); t.IsBackground = true; t.Start();
    }
    public static string Next() { lock (key) { while (later.Count == 0 && !shut) Monitor.Wait(key); return later.Count > 0 ? later.Dequeue() : null; } }
    public static void Say(string s) { lock (pen) { o.WriteLine(s); o.Flush(); } }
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

$known = @{}
function Read-Window($a) {
  if (-not $haveUia) { throw 'Reading windows is not available on this computer.' }
  $script:known = @{}
  $h = [Jv.Native]::GetForegroundWindow(); $title = ''
  if ($a.window) { $m = [Jv.Native]::Windows() | Where-Object { ($_.title + ' ' + $_.app) -like ('*' + $a.window + '*') } | Select-Object -First 1; if ($m) { $h = [IntPtr]$m.id } }
  $AE = [System.Windows.Automation.AutomationElement]; $root = $AE::FromHandle($h)
  $cache = New-Object System.Windows.Automation.CacheRequest
  foreach ($p in $AE::NameProperty, $AE::ControlTypeProperty, $AE::BoundingRectangleProperty, $AE::IsEnabledProperty, $AE::IsOffscreenProperty, $AE::IsPasswordProperty, $AE::HasKeyboardFocusProperty) { $cache.Add($p) }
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
    $names = @(); foreach ($k in $a.kinds) { $names += switch ($k) { 'button' { 'Button', 'SplitButton' } 'link' { 'Hyperlink' } 'field' { 'Edit' } 'password field' { 'Edit' } 'dropdown' { 'ComboBox' } 'tab' { 'TabItem' } 'list item' { 'ListItem', 'TreeItem' } 'checkbox' { 'CheckBox' } 'radio' { 'RadioButton' } 'menu item' { 'MenuItem' } 'menu' { 'Menu' } 'slider' { 'Slider' } 'number field' { 'Spinner' } 'cell' { 'DataItem' } } }
    [System.Windows.Automation.Condition[]]$parts = $names | Select-Object -Unique | ForEach-Object { New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, [System.Windows.Automation.ControlType]::$_) }
    if ($parts.Length -ge 2) { $only = New-Object System.Windows.Automation.OrCondition -ArgumentList (, $parts) }
  } catch { $only = $cond } }
  $scope = $cache.Activate()
  try { $found = $root.FindAll($below, $only) } finally { $scope.Dispose() }
  $limit = 140; if ($a.limit) { $limit = [int]$a.limit }
  $kinds = @{ Button = 'button'; SplitButton = 'button'; CheckBox = 'checkbox'; RadioButton = 'radio'; MenuItem = 'menu item'; Hyperlink = 'link'; Edit = 'field'; Document = 'page'; ComboBox = 'dropdown'; TabItem = 'tab'; ListItem = 'list item'; TreeItem = 'list item'; DataItem = 'cell'; Slider = 'slider'; Spinner = 'number field'; Text = 'label'; Header = 'heading'; HeaderItem = 'heading'; Image = 'image' }
  $out = New-Object System.Collections.ArrayList; $n = 0
  foreach ($e in $found) {
    if ($n -ge $limit) { break }
    $c = $e.Cached; if ($c.IsOffscreen -and -not $a.all) { continue }
    $k = $kinds[$c.ControlType.ProgrammaticName.Replace('ControlType.', '')]; if (-not $k) { continue }
    $r = $c.BoundingRectangle; if ($r.IsEmpty -or $r.Width -lt 1) { if (-not $a.all) { continue }; $r = New-Object System.Windows.Rect(0, 0, 1, 1) }
    $name = [string]$c.Name; if (-not $name -and $k -ne 'field') { continue }
    if ($c.IsPassword) { $k = 'password field' }; if ($a.kinds -and $a.kinds -notcontains $k) { continue }
    $n++; $script:known[$n] = $e
    $it = [ordered]@{ id = $n; kind = $k; name = $name.Substring(0, [Math]::Min(120, $name.Length)); at = @([int]($r.X + $r.Width / 2), [int]($r.Y + $r.Height / 2)) }
    if ($k -eq 'field') { $v = $null; if ($e.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern, [ref]$v)) { $t = [string]$v.Current.Value; if ($t) { $it.value = $t.Substring(0, [Math]::Min(200, $t.Length)) } } }
    if ($c.HasKeyboardFocus) { $it.focused = $true }; if (-not $c.IsEnabled) { $it.disabled = $true }
    [void]$out.Add($it)
  }
  @{ window = $root.Current.Name; items = $out }
}
function Use-Item($a) {
  $e = $script:known[[int]$a.id]; if (-not $e) { throw 'That item is not in the last reading. Read the window again.' }
  $c = $e.Current
  if ($a.do -eq 'info') { return @{ kind = $c.ControlType.ProgrammaticName.Replace('ControlType.', '').ToLower(); name = $c.Name; secret = $c.IsPassword } }
  if ($a.do -eq 'show') {
    $s = $null; if ($e.TryGetCurrentPattern([System.Windows.Automation.ScrollItemPattern]::Pattern, [ref]$s)) { $s.ScrollIntoView(); Start-Sleep -Milliseconds 220 }
    $r = $e.Current.BoundingRectangle; if ($r.IsEmpty) { return @{ done = $false } }; return @{ done = -not $e.Current.IsOffscreen; at = @([int]($r.X + $r.Width / 2), [int]($r.Y + $r.Height / 2)) }
  }
  if ($a.do -eq 'focus') { $e.SetFocus(); return @{ done = $true } }
  $p = $null
  if ($e.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern, [ref]$p)) { $p.Invoke(); return @{ done = $true } }
  if ($e.TryGetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern, [ref]$p)) { $p.Toggle(); return @{ done = $true } }
  if ($e.TryGetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern, [ref]$p)) { $p.Select(); return @{ done = $true } }
  if ($e.TryGetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern, [ref]$p)) { $p.Expand(); return @{ done = $true } }
  $r = $c.BoundingRectangle; @{ done = $false; at = @([int]($r.X + $r.Width / 2), [int]($r.Y + $r.Height / 2)) }
}
function Focused { if (-not $haveUia) { return @{ secret = $false } } try { @{ secret = [bool][System.Windows.Automation.AutomationElement]::FocusedElement.Current.IsPassword } } catch { @{ secret = $false } } }

$ops = @{
  ping       = { @{ uia = $haveUia; version = $PSVersionTable.PSVersion.ToString() } }
  windows    = { , @([Jv.Native]::Windows()) }
  windowDo   = { param($a) [Jv.Native]::Do([long]$a.id, $a.action); $true }
  desktop    = { (New-Object -ComObject Shell.Application).MinimizeAll(); $true }
  move       = { param($a) [Jv.Native]::Move($a.x, $a.y); $true }
  glide      = { param($a) [Jv.Native]::Glide($a.x, $a.y); $true }
  click      = { param($a) [Jv.Native]::Click($a.button, $a.count); $true }
  press      = { param($a) [Jv.Native]::Press($a.button, [bool]$a.down); $true }
  drag       = { param($a) [Jv.Native]::Drag($a.x, $a.y); $true }
  scroll     = { param($a) [Jv.Native]::Scroll($a.steps); $true }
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
}
$utf = New-Object System.Text.UTF8Encoding($false)
$in = New-Object System.IO.StreamReader([Console]::OpenStandardInput(), $utf)
$o = New-Object System.IO.StreamWriter([Console]::OpenStandardOutput(), $utf); $o.AutoFlush = $true; $o.NewLine = "`n"
[Jv.Door]::Open($in, $o)
[Jv.Door]::Say('{"ready":true}')
while ($null -ne ($line = [Jv.Door]::Next())) {
  if (-not $line.Trim()) { continue }
  $id = $null
  try {
    $m = $line | ConvertFrom-Json; $id = $m.id
    $op = $ops[[string]$m.op]; if (-not $op) { throw "Unknown request $($m.op)" }
    $r = & $op $m.args
    [Jv.Door]::Say((@{ id = $id; ok = $true; result = $r } | ConvertTo-Json -Depth 6 -Compress))
  } catch { [Jv.Door]::Say((@{ id = $id; ok = $false; error = [string]$_.Exception.Message } | ConvertTo-Json -Compress)) }
}
