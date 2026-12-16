using System.Text.Json;

namespace Casetree.Helper;

internal static class TargetFrameworks
{
    /// <summary>The assembly of the newest .NET target framework, or none when no assembly can start.</summary>
    public static IReadOnlyList<string> Newest(IReadOnlyList<string> assemblies) =>
        [.. assemblies.Select(assembly => (Assembly: assembly, Version: VersionOf(assembly)))
            .Where(target => target.Version is not null)
            .OrderBy(target => target.Version)
            .Select(target => target.Assembly)
            .TakeLast(1)];

    // The runtime config says "tfm": "net10.0". An assembly without a config cannot start, such as a library.
    // A config without a tfm still starts, so it counts as the oldest.
    private static Version? VersionOf(string assembly)
    {
        var config = Path.ChangeExtension(assembly, ".runtimeconfig.json");
        if (!File.Exists(config))
        {
            return null;
        }

        using var json = JsonDocument.Parse(File.ReadAllText(config));
        var tfm = json.RootElement.TryGetProperty("runtimeOptions", out var options) && options.TryGetProperty("tfm", out var value)
            ? value.GetString()
            : null;
        return Version.TryParse(tfm?.Split('-')[0].TrimStart('n', 'e', 't'), out var version) ? version : new Version();
    }
}
