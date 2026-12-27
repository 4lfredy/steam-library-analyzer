using System.Diagnostics;
using System.Drawing;
using System.Net.Http;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace SteamLibraryAnalyzer;

public sealed class MainForm : Form
{
    private const int DWMWA_USE_IMMERSIVE_DARK_MODE = 20;
    private const int DWMWA_USE_IMMERSIVE_DARK_MODE_OLD = 19;
    private const int DWMWA_CAPTION_COLOR = 35;
    private const string AppHost = "https://app.local/";

    [DllImport("dwmapi.dll")]
    private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int attrValue, int attrSize);

    private readonly WebView2 _webView = new();
    private readonly HttpClient _http = new() { Timeout = TimeSpan.FromSeconds(25) };
    private readonly string _dataDir = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "SteamLibraryAnalyzer");
    private bool _closing;

    public MainForm()
    {
        Text = "Steam Library Analyzer — آنالایزر کتابخانه استیم";
        try
        {
            Icon = Icon.ExtractAssociatedIcon(Environment.ProcessPath!) ?? SystemIcons.Application;
        }
        catch
        {
            Icon = SystemIcons.Application;
        }

        StartPosition = FormStartPosition.CenterScreen;
        Size = new Size(1440, 920);
        MinimumSize = new Size(1080, 680);
        BackColor = Color.FromArgb(11, 26, 46);
        AutoScaleMode = AutoScaleMode.None;
        DoubleBuffered = true;
        KeyPreview = true;

        _webView.Dock = DockStyle.Fill;
        _webView.DefaultBackgroundColor = Color.FromArgb(11, 26, 46);
        Controls.Add(_webView);

        Load += async (_, _) => await InitAsync();
        FormClosing += OnFormClosing;
        KeyDown += (_, e) =>
        {
            if (_webView.CoreWebView2 == null)
            {
                return;
            }
            if (e.KeyCode == Keys.F5)
            {
                _webView.CoreWebView2.Reload();
                e.Handled = true;
            }
            else if (e.KeyCode == Keys.F12)
            {
                _webView.CoreWebView2.OpenDevToolsWindow();
                e.Handled = true;
            }
        };
    }

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        try
        {
            int on = 1;
            if (DwmSetWindowAttribute(Handle, DWMWA_USE_IMMERSIVE_DARK_MODE, ref on, sizeof(int)) != 0)
            {
                DwmSetWindowAttribute(Handle, DWMWA_USE_IMMERSIVE_DARK_MODE_OLD, ref on, sizeof(int));
            }
            int caption = 0x002E1A0B;
            DwmSetWindowAttribute(Handle, DWMWA_CAPTION_COLOR, ref caption, sizeof(int));
        }
        catch
        {
            // dark title bar is cosmetic only
        }
    }

    private static void OpenExternal(string uri)
    {
        if (!Uri.TryCreate(uri, UriKind.Absolute, out var parsed) ||
            (parsed.Scheme != Uri.UriSchemeHttp && parsed.Scheme != Uri.UriSchemeHttps))
        {
            return;
        }
        try
        {
            Process.Start(new ProcessStartInfo(parsed.AbsoluteUri) { UseShellExecute = true });
        }
        catch (Exception ex)
        {
            AppLog.Write("OpenExternal: " + ex.Message);
        }
    }

    private async Task InitAsync()
    {
        Directory.CreateDirectory(_dataDir);
        try
        {
            var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(_dataDir, "WebView2"));
            await _webView.EnsureCoreWebView2Async(env);
            var core = _webView.CoreWebView2;

            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.AreDevToolsEnabled = true;
            core.Settings.IsZoomControlEnabled = false;
            core.Settings.IsPinchZoomEnabled = false;
            core.Settings.IsSwipeNavigationEnabled = false;
            core.Settings.IsBuiltInErrorPageEnabled = false;
            core.Settings.IsPasswordAutosaveEnabled = false;
            core.Settings.IsGeneralAutofillEnabled = false;

            core.NewWindowRequested += (_, args) =>
            {
                args.Handled = true;
                OpenExternal(args.Uri);
            };
            core.NavigationStarting += (_, args) =>
            {
                if (args.Uri.StartsWith(AppHost, StringComparison.OrdinalIgnoreCase))
                {
                    return;
                }
                args.Cancel = true;
                OpenExternal(args.Uri);
            };
            core.WebMessageReceived += OnWebMessage;
            core.ProcessFailed += (_, args) =>
            {
                AppLog.Write("WebView2 process failed: " + args.ProcessFailedKind);
                if (args.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited && !_closing)
                {
                    BeginInvoke(new Action(() =>
                    {
                        try
                        {
                            core.Reload();
                        }
                        catch
                        {
                            // ignore
                        }
                    }));
                }
            };

            string wwwroot = Path.Combine(AppContext.BaseDirectory, "wwwroot");
            if (!File.Exists(Path.Combine(wwwroot, "index.html")))
            {
                ShowError("پوشهٔ رابط کاربری (wwwroot) پیدا نشد. برنامه را دوباره نصب کنید.");
                return;
            }
            core.SetVirtualHostNameToFolderMapping("app.local", wwwroot, CoreWebView2HostResourceAccessKind.DenyCors);
            core.Navigate(AppHost + "index.html");
        }
        catch (Exception ex)
        {
            AppLog.Write("WebView2 init failed: " + ex);
            MessageBox.Show("WebView2 Runtime در دسترس نیست.\n" + ex.Message, "Steam Library Analyzer", MessageBoxButtons.OK, MessageBoxIcon.Error);
            Close();
        }
    }

    private void ShowError(string message)
    {
        AppLog.Write("Error: " + message);
        if (_webView.CoreWebView2 == null)
        {
            MessageBox.Show(message, "Steam Library Analyzer", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return;
        }
        string html = $$"""
            <!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><style>
            body{margin:0;height:100vh;display:flex;align-items:center;justify-content:center;background:#0b0f14;color:#e2e8f0;font-family:Segoe UI,Tahoma,sans-serif}
            .box{max-width:560px;padding:32px;border-radius:20px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.1);text-align:center}
            h1{font-size:20px;margin:0 0 12px;color:#fca5a5} p{line-height:2;color:#94a3b8;white-space:pre-wrap}
            </style></head><body><div class="box"><h1>خطا در راه‌اندازی Steam Library Analyzer</h1><p>{{System.Net.WebUtility.HtmlEncode(message)}}</p></div></body></html>
            """;
        _webView.CoreWebView2.NavigateToString(html);
    }

    private async void OnWebMessage(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        string id = "";
        try
        {
            using var doc = JsonDocument.Parse(e.WebMessageAsJson);
            var root = doc.RootElement;
            if (root.ValueKind == JsonValueKind.String)
            {
                using var inner = JsonDocument.Parse(root.GetString() ?? "{}");
                root = inner.RootElement.Clone();
            }
            id = root.TryGetProperty("id", out var idEl) ? idEl.GetString() ?? "" : "";
            string type = root.TryGetProperty("type", out var tEl) ? tEl.GetString() ?? "" : "";
            switch (type)
            {
                case "saveFile":
                {
                    string name = root.TryGetProperty("name", out var nEl) ? nEl.GetString() ?? "export.txt" : "export.txt";
                    string content = root.TryGetProperty("content", out var cEl) ? cEl.GetString() ?? "" : "";
                    bool saved = SaveTextFile(name, content);
                    Reply(id, saved, saved ? "saved" : "cancelled");
                    break;
                }
                case "httpGet":
                {
                    string url = root.TryGetProperty("url", out var uEl) ? uEl.GetString() ?? "" : "";
                    var (ok, body, status) = await HttpGetAsync(url);
                    Reply(id, ok, body, status);
                    break;
                }
                case "openExternal":
                {
                    OpenExternal(root.TryGetProperty("url", out var ou) ? ou.GetString() ?? "" : "");
                    Reply(id, true, "ok");
                    break;
                }
                case "openFolder":
                {
                    string path = root.TryGetProperty("path", out var pEl) ? pEl.GetString() ?? "" : "";
                    bool opened = OpenFolder(path);
                    Reply(id, opened, opened ? "opened" : "not found");
                    break;
                }
                case "getInfo":
                {
                    Reply(id, true, JsonSerializer.Serialize(new { version = "1.0.0", dataDir = _dataDir }));
                    break;
                }
                case "scanSteam":
                {
                    Reply(id, true, ScanSteam());
                    break;
                }
                default:
                    Reply(id, false, "", 0, "unknown type");
                    break;
            }
        }
        catch (Exception ex)
        {
            AppLog.Write("WebMessage: " + ex);
            Reply(id, false, "", 0, ex.Message);
        }
    }

    private void Reply(string id, bool ok, string data, int status = 0, string? error = null)
    {
        if (_webView.CoreWebView2 == null)
        {
            return;
        }
        try
        {
            string json = JsonSerializer.Serialize(new { id, ok, data, status, error });
            _webView.CoreWebView2.PostWebMessageAsJson(json);
        }
        catch (Exception ex)
        {
            AppLog.Write("Reply: " + ex.Message);
        }
    }

    private bool SaveTextFile(string name, string content)
    {
        using var dlg = new SaveFileDialog
        {
            FileName = Path.GetFileName(name),
            Filter = "All files (*.*)|*.*",
            OverwritePrompt = true,
        };
        if (dlg.ShowDialog(this) != DialogResult.OK)
        {
            return false;
        }
        File.WriteAllText(dlg.FileName, content, new UTF8Encoding(false));
        return true;
    }

    private static bool OpenFolder(string path)
    {
        try
        {
            if (string.IsNullOrWhiteSpace(path) || !Directory.Exists(path))
            {
                return false;
            }
            Process.Start(new ProcessStartInfo("explorer.exe", "\"" + path + "\"") { UseShellExecute = true });
            return true;
        }
        catch (Exception ex)
        {
            AppLog.Write("OpenFolder: " + ex.Message);
            return false;
        }
    }

    private static string Str(Dictionary<string, object> d, string key) =>
        d.TryGetValue(key, out var v) && v is string s ? s : "";

    private static long Long(Dictionary<string, object> d, string key) =>
        d.TryGetValue(key, out var v) && v is string s && long.TryParse(s, out var n) ? n : 0L;

    private static Dictionary<string, object>? Dig(Dictionary<string, object> root, params string[] path)
    {
        Dictionary<string, object> cur = root;
        foreach (var p in path)
        {
            if (!cur.TryGetValue(p, out var next) || next is not Dictionary<string, object> d)
            {
                return null;
            }
            cur = d;
        }
        return cur;
    }

    private static Dictionary<string, object> ParseVdf(string text)
    {
        int i = 0, n = text.Length;
        var root = new Dictionary<string, object>(StringComparer.OrdinalIgnoreCase);
        var stack = new Stack<Dictionary<string, object>>();
        stack.Push(root);
        string? pendingKey = null;
        while (i < n)
        {
            char c = text[i];
            if (char.IsWhiteSpace(c))
            {
                i++;
                continue;
            }
            if (c == '/' && i + 1 < n && text[i + 1] == '/')
            {
                while (i < n && text[i] != '\n')
                {
                    i++;
                }
                continue;
            }
            if (c == '{')
            {
                var child = new Dictionary<string, object>(StringComparer.OrdinalIgnoreCase);
                if (pendingKey != null)
                {
                    stack.Peek()[pendingKey] = child;
                    pendingKey = null;
                }
                stack.Push(child);
                i++;
                continue;
            }
            if (c == '}')
            {
                if (stack.Count > 1)
                {
                    stack.Pop();
                }
                i++;
                continue;
            }
            string token;
            if (c == '"')
            {
                var sb = new StringBuilder();
                i++;
                while (i < n && text[i] != '"')
                {
                    if (text[i] == '\\' && i + 1 < n)
                    {
                        char e = text[i + 1];
                        sb.Append(e switch { 'n' => '\n', 't' => '\t', '\\' => '\\', '"' => '"', _ => e });
                        i += 2;
                    }
                    else
                    {
                        sb.Append(text[i]);
                        i++;
                    }
                }
                i++;
                token = sb.ToString();
            }
            else
            {
                int start = i;
                while (i < n && !char.IsWhiteSpace(text[i]) && text[i] != '{' && text[i] != '}')
                {
                    i++;
                }
                token = text.Substring(start, i - start);
            }
            if (pendingKey == null)
            {
                pendingKey = token;
            }
            else
            {
                stack.Peek()[pendingKey] = token;
                pendingKey = null;
            }
        }
        return root;
    }

    private static string ScanSteam()
    {
        string steamRoot = "";
        try
        {
            using var key = Microsoft.Win32.Registry.CurrentUser.OpenSubKey(@"Software\Valve\Steam");
            steamRoot = key?.GetValue("SteamPath") as string ?? "";
        }
        catch
        {
            // registry unavailable
        }
        if (string.IsNullOrEmpty(steamRoot) || !Directory.Exists(steamRoot))
        {
            foreach (var cand in new[] { @"C:\Program Files (x86)\Steam", @"C:\Program Files\Steam" })
            {
                if (Directory.Exists(cand))
                {
                    steamRoot = cand;
                    break;
                }
            }
        }
        if (string.IsNullOrEmpty(steamRoot))
        {
            return JsonSerializer.Serialize(new { ok = false, error = "پوشهٔ Steam پیدا نشد" });
        }

        var libraries = new List<string>();
        string lf = Path.Combine(steamRoot, "steamapps", "libraryfolders.vdf");
        if (File.Exists(lf))
        {
            try
            {
                var root = ParseVdf(File.ReadAllText(lf));
                var lfd = Dig(root, "libraryfolders");
                if (lfd != null)
                {
                    foreach (var kv in lfd)
                    {
                        if (kv.Value is Dictionary<string, object> lib && lib.TryGetValue("path", out var p) && p is string ps && Directory.Exists(ps))
                        {
                            libraries.Add(ps);
                        }
                    }
                }
            }
            catch (Exception ex)
            {
                AppLog.Write("libraryfolders: " + ex.Message);
            }
        }
        if (!libraries.Contains(steamRoot, StringComparer.OrdinalIgnoreCase))
        {
            libraries.Insert(0, steamRoot);
        }

        var games = new Dictionary<string, Dictionary<string, object>>();
        foreach (var lib in libraries)
        {
            string appsDir = Path.Combine(lib, "steamapps");
            if (!Directory.Exists(appsDir))
            {
                continue;
            }
            foreach (var acf in Directory.EnumerateFiles(appsDir, "appmanifest_*.acf"))
            {
                try
                {
                    var root = ParseVdf(File.ReadAllText(acf));
                    var app = Dig(root, "AppState");
                    if (app == null)
                    {
                        continue;
                    }
                    string appid = Str(app, "appid");
                    if (appid.Length == 0)
                    {
                        continue;
                    }
                    games[appid] = new Dictionary<string, object>
                    {
                        ["appid"] = appid,
                        ["name"] = Str(app, "name"),
                        ["sizeOnDisk"] = Long(app, "SizeOnDisk"),
                        ["lastPlayed"] = Long(app, "LastPlayed"),
                        ["installdir"] = Str(app, "installdir"),
                        ["library"] = lib,
                        ["installed"] = true,
                    };
                }
                catch (Exception ex)
                {
                    AppLog.Write("appmanifest: " + ex.Message);
                }
            }
        }

        string bestUser = "";
        Dictionary<string, object>? bestApps = null;
        int bestCount = -1;
        string userdata = Path.Combine(steamRoot, "userdata");
        if (Directory.Exists(userdata))
        {
            foreach (var dir in Directory.EnumerateDirectories(userdata))
            {
                string lc = Path.Combine(dir, "config", "localconfig.vdf");
                if (!File.Exists(lc))
                {
                    continue;
                }
                try
                {
                    var root = ParseVdf(File.ReadAllText(lc));
                    var apps = Dig(root, "UserLocalConfigStore", "Software", "Valve", "Steam", "apps");
                    if (apps == null)
                    {
                        continue;
                    }
                    if (apps.Count > bestCount)
                    {
                        bestCount = apps.Count;
                        bestUser = Path.GetFileName(dir);
                        bestApps = apps;
                    }
                }
                catch (Exception ex)
                {
                    AppLog.Write("localconfig: " + ex.Message);
                }
            }
        }
        if (bestApps != null)
        {
            foreach (var kv in bestApps)
            {
                if (kv.Value is not Dictionary<string, object> a)
                {
                    continue;
                }
                long playtime = Long(a, "Playtime");
                long last = Long(a, "LastPlayed");
                long p2w = Long(a, "Playtime2wks");
                if (!games.TryGetValue(kv.Key, out var g))
                {
                    if (playtime <= 0 && last <= 0)
                    {
                        continue;
                    }
                    g = new Dictionary<string, object>
                    {
                        ["appid"] = kv.Key,
                        ["name"] = "",
                        ["sizeOnDisk"] = 0L,
                        ["lastPlayed"] = 0L,
                        ["installdir"] = "",
                        ["library"] = "",
                        ["installed"] = false,
                    };
                    games[kv.Key] = g;
                }
                g["playtimeMin"] = playtime;
                g["playtime2wks"] = p2w;
                if (last > 0)
                {
                    g["lastPlayed"] = last;
                }
            }
        }

        return JsonSerializer.Serialize(new
        {
            ok = true,
            steamRoot,
            user = bestUser,
            libraries,
            games = games.Values.ToList(),
        });
    }

    private async Task<(bool ok, string body, int status)> HttpGetAsync(string url)
    {
        if (!Uri.TryCreate(url, UriKind.Absolute, out var uri) ||
            (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps))
        {
            return (false, "invalid url", 0);
        }
        try
        {
            using var req = new HttpRequestMessage(HttpMethod.Get, uri);
            req.Headers.UserAgent.ParseAdd("SteamLibraryAnalyzer/1.0");
            using var resp = await _http.SendAsync(req);
            string body = await resp.Content.ReadAsStringAsync();
            return (resp.IsSuccessStatusCode, body, (int)resp.StatusCode);
        }
        catch (Exception ex)
        {
            return (false, ex.Message, 0);
        }
    }

    private void OnFormClosing(object? sender, FormClosingEventArgs e)
    {
        _closing = true;
    }
}
