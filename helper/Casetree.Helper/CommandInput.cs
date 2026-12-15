using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;

namespace Casetree.Helper;

/// <summary>Where the commands from the extension arrive.</summary>
internal static partial class CommandInput
{
    /// <summary>
    /// On macOS and Linux, every process the helper starts inherits its standard input, and VSTest gives it to the
    /// test processes. A test that reads it would take the commands. So the commands are read from a copy, and
    /// standard input becomes empty. Windows does not pass it on.
    /// </summary>
    public static Stream Open()
    {
        if (OperatingSystem.IsWindows() || Duplicate(0) is not (>= 0 and var copy))
        {
            return Console.OpenStandardInput();
        }

        using var empty = File.OpenHandle("/dev/null");
        _ = ReplaceWith((int)empty.DangerousGetHandle(), 0);
        return new FileStream(new SafeFileHandle(copy, ownsHandle: true), FileAccess.Read, bufferSize: 1);
    }

    [LibraryImport("libc", EntryPoint = "dup")]
    [DefaultDllImportSearchPaths(DllImportSearchPath.SafeDirectories)]
    private static partial int Duplicate(int descriptor);

    [LibraryImport("libc", EntryPoint = "dup2")]
    [DefaultDllImportSearchPaths(DllImportSearchPath.SafeDirectories)]
    private static partial int ReplaceWith(int descriptor, int target);
}
