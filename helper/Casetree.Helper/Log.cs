namespace Casetree.Helper;

/// <summary>Standard output carries only events, so logs go to standard error.</summary>
internal static class Log
{
    public static void Write(string message) => Console.Error.WriteLine($"{DateTime.Now:HH:mm:ss.fff} {message}");
}
