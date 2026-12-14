using System.Diagnostics;
using System.Text.Json;

namespace Casetree.Helper.Tests;

internal sealed record TestClass(string Namespace, string Name, string[] Methods);

internal sealed record TestProject(string Path, string Name, TestClass[] Classes);

internal sealed record HelperEvent(string Kind, TestProject? Project, string? Message);

internal static class HelperProcess
{
    public static Task<List<HelperEvent>> Open(string folder) =>
        Send(JsonSerializer.Serialize(new { kind = "open", folder }));

    public static async Task<List<HelperEvent>> Send(string command)
    {
        var start = new ProcessStartInfo("dotnet", [Path.Combine(AppContext.BaseDirectory, "Casetree.Helper.dll")])
        {
            RedirectStandardInput = true,
            RedirectStandardOutput = true,
        };
        using var process = Process.Start(start)!;
        await process.StandardInput.WriteLineAsync(command);
        process.StandardInput.Close();
        var output = await process.StandardOutput.ReadToEndAsync(TestContext.Current.CancellationToken);
        await process.WaitForExitAsync(TestContext.Current.CancellationToken);
        Assert.Equal(0, process.ExitCode);
        return
        [
            .. output.Split('\n', StringSplitOptions.RemoveEmptyEntries)
                .Select(line => JsonSerializer.Deserialize<HelperEvent>(line, JsonSerializerOptions.Web)!),
        ];
    }
}
