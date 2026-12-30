param([long]$CloseHwnd = 0)

$ErrorActionPreference = 'Stop'

Add-Type -TypeDefinition @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

public static class EclipseWindowNative
{
    [StructLayout(LayoutKind.Sequential)]
    public struct RECT
    {
        public int Left;
        public int Top;
        public int Right;
        public int Bottom;
    }

    public delegate bool EnumWindowsProc(IntPtr hwnd, IntPtr lParam);

    [DllImport("user32.dll")]
    public static extern bool EnumWindows(EnumWindowsProc callback, IntPtr lParam);
    [DllImport("user32.dll")]
    public static extern bool IsWindowVisible(IntPtr hwnd);
    [DllImport("user32.dll")]
    public static extern bool IsIconic(IntPtr hwnd);
    [DllImport("user32.dll")]
    public static extern bool GetWindowRect(IntPtr hwnd, out RECT rect);
    [DllImport("user32.dll")]
    public static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern int GetWindowText(IntPtr hwnd, StringBuilder text, int count);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern int GetWindowTextLength(IntPtr hwnd);
    [DllImport("user32.dll")]
    public static extern IntPtr GetAncestor(IntPtr hwnd, uint flags);
    [DllImport("user32.dll")]
    public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")]
    public static extern uint GetDpiForWindow(IntPtr hwnd);
    [DllImport("user32.dll")]
    public static extern bool SetProcessDpiAwarenessContext(IntPtr context);
    [DllImport("user32.dll")]
    public static extern bool PostMessage(IntPtr hwnd, uint msg, IntPtr wParam, IntPtr lParam);

    public static bool CloseWindow(long hwnd)
    {
        const uint WM_CLOSE = 0x0010;
        return PostMessage(new IntPtr(hwnd), WM_CLOSE, IntPtr.Zero, IntPtr.Zero);
    }

    public sealed class Info
    {
        public long Hwnd;
        public uint Pid;
        public uint RootPid;
        public string Title;
        public int Left;
        public int Top;
        public int Right;
        public int Bottom;
        public uint Dpi;
    }

    public static List<Info> GetWindows()
    {
        try { SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch { }

        var windows = new List<Info>();
        EnumWindows(delegate(IntPtr hwnd, IntPtr lParam)
        {
            if (!IsWindowVisible(hwnd) || IsIconic(hwnd)) return true;

            uint pid = 0;
            GetWindowThreadProcessId(hwnd, out pid);

            uint rootPid = 0;
            IntPtr root = GetAncestor(hwnd, 3);
            if (root != IntPtr.Zero) GetWindowThreadProcessId(root, out rootPid);

            var title = new StringBuilder(GetWindowTextLength(hwnd) + 1);
            GetWindowText(hwnd, title, title.Capacity);

            RECT rect;
            if (!GetWindowRect(hwnd, out rect)) return true;

            uint dpi = 96;
            try
            {
                dpi = GetDpiForWindow(hwnd);
                if (dpi == 0) dpi = 96;
            }
            catch { }

            windows.Add(new Info
            {
                Hwnd = hwnd.ToInt64(),
                Pid = pid,
                RootPid = rootPid,
                Title = title.ToString(),
                Left = rect.Left,
                Top = rect.Top,
                Right = rect.Right,
                Bottom = rect.Bottom,
                Dpi = dpi
            });
            return true;
        }, IntPtr.Zero);

        return windows;
    }
}
"@

if ($CloseHwnd -ne 0)
{
    $closed = [EclipseWindowNative]::CloseWindow($CloseHwnd)
    ConvertTo-Json -InputObject @{ success = [bool]$closed; hwnd = [string]$CloseHwnd } -Compress
    return
}

$windows = [EclipseWindowNative]::GetWindows()
$processNames = @{}
$foreground = [EclipseWindowNative]::GetForegroundWindow().ToInt64()

foreach ($window in $windows)
{
    $processId = [int]$window.Pid
    if (-not $processNames.ContainsKey($processId))
    {
        $processNames[$processId] = (Get-Process -Id $processId -ErrorAction SilentlyContinue).ProcessName
    }

    $window | Add-Member -NotePropertyName ProcessName -NotePropertyValue $processNames[$processId] -Force
    $window | Add-Member -NotePropertyName Foreground -NotePropertyValue ($window.Hwnd -eq $foreground) -Force
}

$array = @($windows.ToArray())
ConvertTo-Json -InputObject $array -Compress
