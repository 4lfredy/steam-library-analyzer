namespace SteamLibraryAnalyzer;

static class Program
{
    [STAThread]
    static void Main()
    {
        using var mutex = new Mutex(true, "Local\\SteamLibraryAnalyzer_SingleInstance", out bool createdNew);
        if (!createdNew)
        {
            MessageBox.Show("آنالایزر کتابخانه استیم از قبل در حال اجراست.", "Steam Library Analyzer", MessageBoxButtons.OK, MessageBoxIcon.Information);
            return;
        }

        ApplicationConfiguration.Initialize();
        Application.SetUnhandledExceptionMode(UnhandledExceptionMode.CatchException);
        Application.ThreadException += (_, e) => AppLog.Write("ThreadException: " + e.Exception);
        AppDomain.CurrentDomain.UnhandledException += (_, e) => AppLog.Write("UnhandledException: " + e.ExceptionObject);

        Application.Run(new MainForm());
    }
}

static class AppLog
{
    private static readonly string Dir = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "SteamLibraryAnalyzer");

    public static string LogPath => Path.Combine(Dir, "shell.log");

    public static void Write(string message)
    {
        try
        {
            Directory.CreateDirectory(Dir);
            File.AppendAllText(LogPath, $"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] {message}{Environment.NewLine}");
        }
        catch
        {
            // logging must never crash the shell
        }
    }
}
