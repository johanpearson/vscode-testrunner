using System.Diagnostics;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;

namespace Casetree.Helper.Tests;

internal sealed record TestClass(string Namespace, string Name, string[] Methods);

internal sealed record TestProject(string Path, string Name, TestClass[] Classes);

internal sealed record HelperEvent(string Kind, TestProject? Project, string? Message);

internal static class HelperProcess
{
    // The extension writes UTF-8 without a byte order mark, whatever the system's own encoding is.
    private static readonly UTF8Encoding Utf8 = new(encoderShouldEmitUTF8Identifier: false);

    public static Task<List<HelperEvent>> Open(string folder) =>
        Send($$"""{"kind":"open","folder":"{{JsonEncodedText.Encode(folder, JavaScriptEncoder.UnsafeRelaxedJsonEscaping)}}"}""");

    public static async Task<List<HelperEvent>> Send(string command)
    {
        var (events, exitCode) = await Run("dotnet", command);
        Assert.Equal(0, exitCode);
        return events;
    }

    public static async Task<(List<HelperEvent> Events, int ExitCode)> Run(string dotnet, string command)
    {
        var start = new ProcessStartInfo(dotnet, [Path.Combine(AppContext.BaseDirectory, "Casetree.Helper.dll")])
        {
            RedirectStandardInput = true,
            RedirectStandardOutput = true,
            // VS Code starts the helper without a console, which gives it the system's own encoding.
            CreateNoWindow = true,
            StandardInputEncoding = Utf8,
            StandardOutputEncoding = Utf8,
        };
        using var process = Process.Start(start)!;
        await process.StandardInput.WriteLineAsync(command);
        process.StandardInput.Close();
        var output = await process.StandardOutput.ReadToEndAsync(TestContext.Current.CancellationToken);
        await process.WaitForExitAsync(TestContext.Current.CancellationToken);
        List<HelperEvent> events =
        [
            .. output.Split('\n', StringSplitOptions.RemoveEmptyEntries)
                .Select(line => JsonSerializer.Deserialize<HelperEvent>(line, JsonSerializerOptions.Web)!),
        ];
        return (events, process.ExitCode);
    }
}
