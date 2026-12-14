using System.Runtime.CompilerServices;

namespace Samples.Tests;

internal static class SamplesFolder
{
    public static string Path { get; } =
        System.IO.Path.GetFullPath(System.IO.Path.Combine(ThisFile(), "..", "..", "..", "samples"));

    private static string ThisFile([CallerFilePath] string path = "") => path;
}
