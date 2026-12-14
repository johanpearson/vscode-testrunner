using System.Text.Json;

namespace Samples.Tests;

/// <summary>One entry in samples/expected-tests.json. The fields are described in samples/README.md.</summary>
public sealed record ExpectedTest(
    string Project,
    string Class,
    string Method,
    string Name,
    string Outcome,
    string File,
    int Line)
{
    public static IReadOnlyList<ExpectedTest> All { get; } =
        JsonSerializer.Deserialize<ExpectedTest[]>(
            System.IO.File.ReadAllText(Path.Combine(SamplesFolder.Path, "expected-tests.json")),
            JsonSerializerOptions.Web)!;
}
