using System.Runtime.CompilerServices;
using System.Text.Json;

namespace Casetree.Helper.Tests;

internal sealed record ExpectedTest(string Project, string Class, string Method, string Name, string Outcome, string File, int Line)
{
    /// <summary>The method as the helper names it, without fixture arguments.</summary>
    public string Id => $"{Class.Split('(')[0]}.{Method}";

    /// <summary>The arguments of a fixture from TestFixtureSource.</summary>
    public string Fixture => Class[Class.Split('(')[0].Length..];
}

internal static class Samples
{
    public static string Path { get; } =
        System.IO.Path.GetFullPath(System.IO.Path.Combine(ThisFile(), "..", "..", "..", "samples"));

    public static IEnumerable<ExpectedTest> NUnit() =>
        JsonSerializer.Deserialize<ExpectedTest[]>(
            File.ReadAllText(System.IO.Path.Combine(Path, "expected-tests.json")),
            JsonSerializerOptions.Web)!.Where(test => test.Project == "NUnit.Sample");

    private static string ThisFile([CallerFilePath] string path = "") => path;
}
