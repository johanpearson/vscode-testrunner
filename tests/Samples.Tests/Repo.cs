using System.Runtime.CompilerServices;

namespace Samples.Tests;

internal static class Repo
{
    public static string Samples { get; } = Path.GetFullPath(Path.Combine(ThisFolder(), "..", "..", "samples"));

    private static string ThisFolder([CallerFilePath] string path = "") => Path.GetDirectoryName(path)!;
}
