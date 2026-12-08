// OnlineBroadcast Studio - application audio helper.
// Captures the sound of one app (and its child processes) using the Windows
// "process loopback" API (Windows 10 2004+ / Windows 11), and writes it to stdout
// as raw 32-bit float stereo PCM at 48 kHz. Status lines go to stderr as JSON.
//
//   ob-appaudio.exe --list                 JSON list of apps (with/without sound)
//   ob-appaudio.exe --capture Spotify.exe  capture by program name (follows restarts)
//   ob-appaudio.exe --pid 1234             capture one process tree
//
// The helper exits when stdin closes, so it never outlives Studio.
// Build: csc /nologo /optimize /target:exe /out:ob-appaudio.exe AppAudio.cs
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

namespace OnlineBroadcast
{
    [ComImport, Guid("1CB9AD4C-DBFA-4c32-B178-C2F568A703B2"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioClient
    {
        void Initialize(int shareMode, uint streamFlags, long hnsBufferDuration, long hnsPeriodicity, IntPtr pFormat, IntPtr audioSessionGuid);
        void GetBufferSize(out uint frames);
        void GetStreamLatency(out long latency);
        void GetCurrentPadding(out uint padding);
        void IsFormatSupported(int shareMode, IntPtr pFormat, out IntPtr closest);
        void GetMixFormat(out IntPtr format);
        void GetDevicePeriod(out long def, out long min);
        void Start();
        void Stop();
        void Reset();
        void SetEventHandle(IntPtr handle);
        void GetService([In] ref Guid iid, [MarshalAs(UnmanagedType.IUnknown)] out object service);
    }

    [ComImport, Guid("C8ADBD64-E71E-48a0-A4DE-185C395CD317"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioCaptureClient
    {
        void GetBuffer(out IntPtr data, out uint frames, out uint flags, out ulong devicePosition, out ulong qpcPosition);
        void ReleaseBuffer(uint frames);
        void GetNextPacketSize(out uint frames);
    }

    [ComImport, Guid("72A22D78-CDE4-431D-B8CC-843A71199B6D"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IActivateAudioInterfaceAsyncOperation
    {
        void GetActivateResult(out int activateResult, [MarshalAs(UnmanagedType.IUnknown)] out object activatedInterface);
    }

    [ComImport, Guid("41D949AB-9862-444A-80F6-C261334DA5EB"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IActivateAudioInterfaceCompletionHandler
    {
        void ActivateCompleted(IActivateAudioInterfaceAsyncOperation operation);
    }

    [ComImport, Guid("94ea2b94-e9cc-49e0-c0ff-ee64ca8f5b90"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAgileObject { }

    [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDeviceEnumerator
    {
        void EnumAudioEndpoints(int dataFlow, int stateMask, out IMMDeviceCollection devices);
        void GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice device);
    }

    [ComImport, Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDeviceCollection
    {
        void GetCount(out uint count);
        void Item(uint index, out IMMDevice device);
    }

    [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDevice
    {
        void Activate([In] ref Guid iid, int clsCtx, IntPtr activationParams, [MarshalAs(UnmanagedType.IUnknown)] out object iface);
    }

    [ComImport, Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioSessionManager2
    {
        void GetAudioSessionControl(IntPtr sessionGuid, int flags, out IntPtr control);
        void GetSimpleAudioVolume(IntPtr sessionGuid, int flags, out IntPtr volume);
        void GetSessionEnumerator(out IAudioSessionEnumerator sessions);
    }

    [ComImport, Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioSessionEnumerator
    {
        void GetCount(out int count);
        void GetSession(int index, [MarshalAs(UnmanagedType.IUnknown)] out object session);
    }

    [ComImport, Guid("bfb7ff88-7239-4fc9-8fa2-07c950be9c6d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioSessionControl2
    {
        void GetState(out int state);
        void GetDisplayName(out IntPtr name);
        void SetDisplayName(IntPtr a, IntPtr b);
        void GetIconPath(out IntPtr path);
        void SetIconPath(IntPtr a, IntPtr b);
        void GetGroupingParam(out Guid g);
        void SetGroupingParam(IntPtr a, IntPtr b);
        void RegisterAudioSessionNotification(IntPtr a);
        void UnregisterAudioSessionNotification(IntPtr a);
        void GetSessionIdentifier(out IntPtr id);
        void GetSessionInstanceIdentifier(out IntPtr id);
        void GetProcessId(out uint pid);
    }

    [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
    class MMDeviceEnumeratorCom { }

    [ComVisible(true), ClassInterface(ClassInterfaceType.None)]
    class ActivationHandler : IActivateAudioInterfaceCompletionHandler, IAgileObject
    {
        public readonly ManualResetEvent Done = new ManualResetEvent(false);
        public int Result;
        public object Client;
        public void ActivateCompleted(IActivateAudioInterfaceAsyncOperation operation)
        {
            try { int hr; object o; operation.GetActivateResult(out hr, out o); Result = hr; Client = o; }
            catch (Exception e) { Result = Marshal.GetHRForException(e); }
            Done.Set();
        }
    }

    static class Program
    {
        [DllImport("Mmdevapi.dll", ExactSpelling = true, PreserveSig = false)]
        static extern void ActivateAudioInterfaceAsync([MarshalAs(UnmanagedType.LPWStr)] string deviceInterfacePath,
            [MarshalAs(UnmanagedType.LPStruct)] Guid riid, IntPtr activationParams,
            IActivateAudioInterfaceCompletionHandler completionHandler, out IActivateAudioInterfaceAsyncOperation operation);

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        struct PROCESSENTRY32W
        {
            public uint dwSize; public uint cntUsage; public uint th32ProcessID; public IntPtr th32DefaultHeapID;
            public uint th32ModuleID; public uint cntThreads; public uint th32ParentProcessID; public int pcPriClassBase;
            public uint dwFlags; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string szExeFile;
        }
        [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr CreateToolhelp32Snapshot(uint flags, uint pid);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool Process32FirstW(IntPtr snap, ref PROCESSENTRY32W e);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool Process32NextW(IntPtr snap, ref PROCESSENTRY32W e);
        [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);

        static readonly Guid IID_IAudioClient = new Guid("1CB9AD4C-DBFA-4c32-B178-C2F568A703B2");
        static readonly Guid IID_IAudioCaptureClient = new Guid("C8ADBD64-E71E-48a0-A4DE-185C395CD317");
        static readonly Guid IID_IAudioSessionManager2 = new Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F");

        static volatile bool quit;
        static readonly object outLock = new object();
        static Stream stdout;

        [MTAThread]
        static int Main(string[] args)
        {
            try
            {
                if (args.Length >= 1 && args[0] == "--list") { Console.OutputEncoding = new UTF8Encoding(false); Console.Out.Write(ListApps()); return 0; }
                if (args.Length >= 1 && args[0] == "--watch") { WatchForeground(); return 0; }
                if (args.Length >= 2 && args[0] == "--title")
                {
                    // window titles of a program (Spotify shows "Artist - Song" while playing)
                    Console.OutputEncoding = new UTF8Encoding(false);
                    string name = args[1].EndsWith(".exe", StringComparison.OrdinalIgnoreCase) ? args[1].Substring(0, args[1].Length - 4) : args[1];
                    var sb = new StringBuilder("["); bool first = true;
                    foreach (var pr in Process.GetProcessesByName(name))
                    {
                        try { if (string.IsNullOrEmpty(pr.MainWindowTitle)) continue; if (!first) sb.Append(','); first = false; sb.Append(Json(pr.MainWindowTitle)); } catch { }
                    }
                    Console.Out.Write(sb.Append(']').ToString());
                    return 0;
                }
                if (args.Length >= 2 && (args[0] == "--capture" || args[0] == "--pid"))
                {
                    stdout = Console.OpenStandardOutput();
                    // Quit when Studio closes our stdin (or dies).
                    var watcher = new Thread(delegate () { try { var i = Console.OpenStandardInput(); var b = new byte[64]; while (i.Read(b, 0, b.Length) > 0) { } } catch { } quit = true; });
                    watcher.IsBackground = true; watcher.Start();
                    if (args[0] == "--pid") { CaptureTree(uint.Parse(args[1])); return 0; }
                    CaptureByName(args[1]);
                    return 0;
                }
                Console.Error.WriteLine("usage: --list | --capture <name.exe> | --pid <pid>");
                return 2;
            }
            catch (Exception e) { Status("error", 0, e.Message); return 1; }
        }

        static void Status(string state, uint pid, string detail)
        {
            Console.Error.WriteLine("{\"state\":\"" + state + "\",\"pid\":" + pid + ",\"detail\":" + Json(detail ?? "") + "}");
            Console.Error.Flush();
        }

        static string Json(string s)
        {
            var sb = new StringBuilder("\"");
            foreach (char c in s)
            {
                if (c == '"' || c == '\\') sb.Append('\\').Append(c);
                else if (c < 0x20) sb.Append("\\u").Append(((int)c).ToString("x4"));
                else sb.Append(c);
            }
            return sb.Append('"').ToString();
        }

        // ---------- foreground app watcher (for the in-game chat overlay) ----------
        [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
        [StructLayout(LayoutKind.Sequential)] struct MONITORINFO { public int cbSize; public RECT rcMonitor; public RECT rcWork; public uint dwFlags; }
        [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
        [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
        [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
        [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr h, uint flags);
        [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr m, ref MONITORINFO mi);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
        [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
        [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int index);

        // Prints one JSON line whenever the app in front (or its size) changes:
        // {"pid":..,"exe":"javaw.exe","title":"Minecraft 1.21","cls":"GLFW30","full":true,"mon":[x,y,w,h]}
        static void WatchForeground()
        {
            SetProcessDPIAware(); // real pixel coordinates
            Console.OutputEncoding = new UTF8Encoding(false);
            var watcher = new Thread(delegate () { try { var i = Console.OpenStandardInput(); var b = new byte[64]; while (i.Read(b, 0, b.Length) > 0) { } } catch { } quit = true; });
            watcher.IsBackground = true; watcher.Start();
            string last = null; int sinceLast = 0;
            var names = new Dictionary<uint, string>();
            while (!quit)
            {
                try
                {
                    IntPtr h = GetForegroundWindow();
                    string line = "{\"pid\":0}";
                    if (h != IntPtr.Zero)
                    {
                        uint pid; GetWindowThreadProcessId(h, out pid);
                        RECT r; GetWindowRect(h, out r);
                        var mi = new MONITORINFO(); mi.cbSize = Marshal.SizeOf(typeof(MONITORINFO));
                        GetMonitorInfo(MonitorFromWindow(h, 2), ref mi);
                        var cls = new StringBuilder(256); GetClassName(h, cls, 256);
                        var title = new StringBuilder(512); GetWindowText(h, title, 512);
                        string exe;
                        if (!names.TryGetValue(pid, out exe)) { try { exe = Process.GetProcessById((int)pid).ProcessName + ".exe"; } catch { exe = ""; } names[pid] = exe; if (names.Count > 200) names.Clear(); }
                        var m = mi.rcMonitor;
                        // fullscreen = covers the whole monitor AND has no title bar (a maximized normal window has one)
                        const int WS_CAPTION = 0x00C00000;
                        bool noCaption = (GetWindowLong(h, -16) & WS_CAPTION) != WS_CAPTION;
                        bool full = noCaption && r.L <= m.L && r.T <= m.T && r.R >= m.R && r.B >= m.B;
                        line = "{\"pid\":" + pid + ",\"exe\":" + Json(exe) + ",\"title\":" + Json(title.ToString()) + ",\"cls\":" + Json(cls.ToString())
                            + ",\"full\":" + (full ? "true" : "false") + ",\"mon\":[" + m.L + "," + m.T + "," + (m.R - m.L) + "," + (m.B - m.T) + "]}";
                    }
                    sinceLast += 400;
                    if (line != last || sinceLast >= 5000) { Console.Out.WriteLine(line); Console.Out.Flush(); last = line; sinceLast = 0; }
                }
                catch (IOException) { return; }
                catch { }
                Thread.Sleep(400);
            }
        }

        // ---------- processes ----------
        class Proc { public uint Pid; public uint Parent; public string Exe; }

        static Dictionary<uint, Proc> Snapshot()
        {
            var map = new Dictionary<uint, Proc>();
            IntPtr snap = CreateToolhelp32Snapshot(0x2, 0);
            if (snap == IntPtr.Zero || snap == new IntPtr(-1)) return map;
            try
            {
                var e = new PROCESSENTRY32W(); e.dwSize = (uint)Marshal.SizeOf(typeof(PROCESSENTRY32W));
                if (Process32FirstW(snap, ref e))
                    do { map[e.th32ProcessID] = new Proc { Pid = e.th32ProcessID, Parent = e.th32ParentProcessID, Exe = e.szExeFile }; }
                    while (Process32NextW(snap, ref e));
            }
            finally { CloseHandle(snap); }
            return map;
        }

        // Topmost ancestor with the same program name (e.g. the main Spotify.exe or chrome.exe).
        static uint RootOf(uint pid, Dictionary<uint, Proc> procs)
        {
            Proc p; if (!procs.TryGetValue(pid, out p)) return pid;
            for (int guard = 0; guard < 64; guard++)
            {
                Proc parent;
                if (p.Parent == 0 || p.Parent == p.Pid || !procs.TryGetValue(p.Parent, out parent)) break;
                if (!string.Equals(parent.Exe, p.Exe, StringComparison.OrdinalIgnoreCase)) break;
                p = parent;
            }
            return p.Pid;
        }

        // pid -> session state (1 = playing) for every app with an audio session on any output device.
        static Dictionary<uint, int> AudioSessions()
        {
            var result = new Dictionary<uint, int>();
            try
            {
                var en = (IMMDeviceEnumerator)new MMDeviceEnumeratorCom();
                IMMDeviceCollection devs; en.EnumAudioEndpoints(0 /*render*/, 1 /*active*/, out devs);
                uint n; devs.GetCount(out n);
                for (uint d = 0; d < n; d++)
                {
                    try
                    {
                        IMMDevice dev; devs.Item(d, out dev);
                        Guid iid = IID_IAudioSessionManager2; object o;
                        dev.Activate(ref iid, 23, IntPtr.Zero, out o);
                        IAudioSessionEnumerator sessions; ((IAudioSessionManager2)o).GetSessionEnumerator(out sessions);
                        int count; sessions.GetCount(out count);
                        for (int i = 0; i < count; i++)
                        {
                            try
                            {
                                object so; sessions.GetSession(i, out so);
                                var s2 = (IAudioSessionControl2)so;
                                uint pid; s2.GetProcessId(out pid); int state; s2.GetState(out state);
                                if (pid == 0) continue;
                                int prev; if (!result.TryGetValue(pid, out prev) || state == 1) result[pid] = state;
                            }
                            catch { }
                        }
                    }
                    catch { }
                }
            }
            catch { }
            return result;
        }

        static string ListApps()
        {
            var procs = Snapshot();
            var sessions = AudioSessions();
            var apps = new Dictionary<string, Dictionary<string, object>>(StringComparer.OrdinalIgnoreCase);
            uint self = (uint)Process.GetCurrentProcess().Id;
            foreach (var kv in sessions)
            {
                Proc p; if (!procs.TryGetValue(kv.Key, out p) || p.Pid == self) continue;
                Dictionary<string, object> a;
                if (!apps.TryGetValue(p.Exe, out a)) { a = new Dictionary<string, object>(); a["exe"] = p.Exe; a["pid"] = RootOf(p.Pid, procs); a["active"] = false; a["title"] = ""; apps[p.Exe] = a; }
                a["hasAudio"] = true;
                if (kv.Value == 1) a["active"] = true;
            }
            foreach (var pr in Process.GetProcesses())
            {
                try
                {
                    if (pr.MainWindowHandle == IntPtr.Zero || string.IsNullOrEmpty(pr.MainWindowTitle)) continue;
                    Proc p; if (!procs.TryGetValue((uint)pr.Id, out p) || p.Pid == self) continue;
                    Dictionary<string, object> a;
                    if (!apps.TryGetValue(p.Exe, out a)) { a = new Dictionary<string, object>(); a["exe"] = p.Exe; a["pid"] = RootOf(p.Pid, procs); a["active"] = false; a["hasAudio"] = false; apps[p.Exe] = a; }
                    if (string.IsNullOrEmpty((string)(a.ContainsKey("title") ? a["title"] : ""))) a["title"] = pr.MainWindowTitle;
                }
                catch { }
            }
            var sb = new StringBuilder("[");
            bool first = true;
            foreach (var a in apps.Values)
            {
                if (!first) sb.Append(','); first = false;
                sb.Append("{\"exe\":").Append(Json((string)a["exe"]))
                  .Append(",\"pid\":").Append(a["pid"])
                  .Append(",\"title\":").Append(Json(a.ContainsKey("title") ? (string)a["title"] : ""))
                  .Append(",\"hasAudio\":").Append(a.ContainsKey("hasAudio") && (bool)a["hasAudio"] ? "true" : "false")
                  .Append(",\"active\":").Append((bool)a["active"] ? "true" : "false").Append('}');
            }
            return sb.Append(']').ToString();
        }

        // ---------- capture ----------
        static uint FindRoot(string exe)
        {
            var procs = Snapshot();
            var sessions = AudioSessions();
            uint best = 0; int bestScore = -1;
            foreach (var p in procs.Values)
            {
                if (!string.Equals(p.Exe, exe, StringComparison.OrdinalIgnoreCase)) continue;
                uint root = RootOf(p.Pid, procs);
                int st; int score = sessions.TryGetValue(p.Pid, out st) ? (st == 1 ? 3 : 2) : (root == p.Pid ? 1 : 0);
                if (score > bestScore) { bestScore = score; best = root; }
            }
            return best;
        }

        static void CaptureByName(string exe)
        {
            if (!exe.EndsWith(".exe", StringComparison.OrdinalIgnoreCase)) exe += ".exe";
            bool announcedWait = false;
            while (!quit)
            {
                uint pid = FindRoot(exe);
                if (pid == 0)
                {
                    if (!announcedWait) { Status("waiting", 0, exe + " is not running"); announcedWait = true; }
                    for (int i = 0; i < 20 && !quit; i++) Thread.Sleep(100);
                    continue;
                }
                announcedWait = false;
                try { CaptureTree(pid); }
                catch (Exception e) { Status("error", pid, e.Message); for (int i = 0; i < 30 && !quit; i++) Thread.Sleep(100); }
            }
        }

        static IAudioClient Activate(uint pid)
        {
            // AUDIOCLIENT_ACTIVATION_PARAMS { type = PROCESS_LOOPBACK, { pid, INCLUDE_TARGET_PROCESS_TREE } }
            IntPtr prm = Marshal.AllocHGlobal(12);
            IntPtr pv = Marshal.AllocHGlobal(24);
            try
            {
                Marshal.WriteInt32(prm, 0, 1); Marshal.WriteInt32(prm, 4, (int)pid); Marshal.WriteInt32(prm, 8, 0);
                for (int i = 0; i < 24; i++) Marshal.WriteByte(pv, i, 0);
                Marshal.WriteInt16(pv, 0, 65); // VT_BLOB
                Marshal.WriteInt32(pv, 8, 12);
                Marshal.WriteIntPtr(pv, IntPtr.Size == 8 ? 16 : 12, prm);
                var handler = new ActivationHandler();
                IActivateAudioInterfaceAsyncOperation op;
                ActivateAudioInterfaceAsync("VAD\\Process_Loopback", IID_IAudioClient, pv, handler, out op);
                if (!handler.Done.WaitOne(5000)) throw new Exception("Windows did not answer the audio capture request");
                if (handler.Result < 0) Marshal.ThrowExceptionForHR(handler.Result);
                GC.KeepAlive(op);
                return (IAudioClient)handler.Client;
            }
            finally { Marshal.FreeHGlobal(prm); Marshal.FreeHGlobal(pv); }
        }

        static IntPtr MakeFormat(bool useFloat)
        {
            // WAVEFORMATEX, 18 bytes
            IntPtr f = Marshal.AllocHGlobal(18);
            short bits = (short)(useFloat ? 32 : 16), block = (short)(2 * bits / 8);
            Marshal.WriteInt16(f, 0, (short)(useFloat ? 3 : 1)); // IEEE float / PCM
            Marshal.WriteInt16(f, 2, 2);                          // channels
            Marshal.WriteInt32(f, 4, 48000);                      // sample rate
            Marshal.WriteInt32(f, 8, 48000 * block);              // bytes per second
            Marshal.WriteInt16(f, 12, block);
            Marshal.WriteInt16(f, 14, bits);
            Marshal.WriteInt16(f, 16, 0);
            return f;
        }

        static void CaptureTree(uint pid)
        {
            Process target = null;
            try { target = Process.GetProcessById((int)pid); } catch { }
            const uint LOOPBACK = 0x00020000, EVENTCALLBACK = 0x00040000, AUTOCONVERTPCM = 0x80000000, SRC_DEFAULT_QUALITY = 0x08000000;
            IAudioClient client = null; bool isFloat = true;
            foreach (bool tryFloat in new[] { true, false })
            {
                IntPtr fmt = MakeFormat(tryFloat);
                try
                {
                    client = Activate(pid);
                    client.Initialize(0, LOOPBACK | EVENTCALLBACK | AUTOCONVERTPCM | SRC_DEFAULT_QUALITY, 200000 /* 20 ms */, 0, fmt, IntPtr.Zero);
                    isFloat = tryFloat; break;
                }
                catch (Exception) { if (client != null) { Marshal.ReleaseComObject(client); client = null; } if (!tryFloat) throw; }
                finally { Marshal.FreeHGlobal(fmt); }
            }
            Guid iid = IID_IAudioCaptureClient; object svc;
            client.GetService(ref iid, out svc);
            var capture = (IAudioCaptureClient)svc;
            using (var ev = new AutoResetEvent(false))
            {
                client.SetEventHandle(ev.SafeWaitHandle.DangerousGetHandle());
                client.Start();
                Status("capturing", pid, isFloat ? "float" : "pcm16");
                byte[] buf = new byte[0];
                var lastCheck = Environment.TickCount;
                try
                {
                    while (!quit)
                    {
                        ev.WaitOne(100);
                        uint packet; capture.GetNextPacketSize(out packet);
                        while (packet > 0 && !quit)
                        {
                            IntPtr data; uint frames, flags; ulong pos, qpc;
                            capture.GetBuffer(out data, out frames, out flags, out pos, out qpc);
                            int outBytes = (int)frames * 8;
                            if (buf.Length < outBytes) buf = new byte[outBytes];
                            if ((flags & 0x2) != 0) Array.Clear(buf, 0, outBytes); // AUDCLNT_BUFFERFLAGS_SILENT
                            else if (isFloat) Marshal.Copy(data, buf, 0, outBytes);
                            else
                            {
                                var tmp = new short[frames * 2];
                                Marshal.Copy(data, tmp, 0, tmp.Length);
                                for (int i = 0; i < tmp.Length; i++) { float v = tmp[i] / 32768f; Buffer.BlockCopy(BitConverter.GetBytes(v), 0, buf, i * 4, 4); }
                            }
                            capture.ReleaseBuffer(frames);
                            lock (outLock) { stdout.Write(buf, 0, outBytes); stdout.Flush(); }
                            capture.GetNextPacketSize(out packet);
                        }
                        if (Environment.TickCount - lastCheck > 1000)
                        {
                            lastCheck = Environment.TickCount;
                            bool gone = false;
                            try { gone = target != null && target.HasExited; } catch { }
                            if (gone) { Status("stopped", pid, "the app closed"); break; }
                        }
                    }
                }
                catch (IOException) { quit = true; }
                finally
                {
                    try { client.Stop(); } catch { }
                    Marshal.ReleaseComObject(capture); Marshal.ReleaseComObject(client);
                }
            }
        }
    }
}
