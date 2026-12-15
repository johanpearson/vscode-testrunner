using System.Diagnostics;
using System.Text;
using System.Text.Json;

namespace Casetree.Helper.Tests;

internal sealed record TestClass(string Namespace, string Name, string[] Methods);

internal sealed record TestProject(string Path, string Name, TestClass[] Classes);

internal sealed record HelperEvent(
    string Kind,
    TestProject? Project,
    string? Message,
    string? Path,
    string? ClassName,
    string? Method,
    string? Status,
    double Duration);

internal static class HelperEvents
{
    public static TestProject[] Projects(this IEnumerable<HelperEvent> events) =>
        [.. events.Select(e => e.Project).OfType<TestProject>()];

    /// <summary>The last status of each method.</summary>
    public static IEnumerable<string> Statuses(this IEnumerable<HelperEvent> events) => events
        .Where(e => e.Kind == "result")
        .GroupBy(e => $"{e.ClassName}.{e.Method}")
        .Select(method => $"{method.Key} {method.Last().Status}")
        .Order();
}

internal sealed class HelperProcess : IDisposable
{
    // The extension writes UTF-8 without a byte order mark, whatever the system's own encoding is.
    private static readonly UTF8Encoding Utf8 = new(encoderShouldEmitUTF8Identifier: false);

    private readonly Process process;

    private HelperProcess(Process process) => this.process = process;

    public static HelperProcess Start(string dotnet = "dotnet") => new(Process.Start(
        new ProcessStartInfo(dotnet, [Path.Combine(AppContext.BaseDirectory, "Casetree.Helper.dll")])
        {
            RedirectStandardInput = true,
            RedirectStandardOutput = true,
            // VS Code starts the helper without a console, which gives it the system's own encoding.
            CreateNoWindow = true,
            StandardInputEncoding = Utf8,
            StandardOutputEncoding = Utf8,
        })!);

    public static async Task<List<HelperEvent>> Open(string folder)
    {
        using var helper = Start();
        return await helper.Load(folder);
    }

    public Task<List<HelperEvent>> Load(string folder) => Send(new { kind = "open", folder }, until: "loaded");

    /// <summary>Starts a run of everything that was loaded, without waiting for it.</summary>
    public Task Start(List<HelperEvent> loaded) => process.StandardInput.WriteLineAsync(
        JsonSerializer.Serialize(new { kind = "run", projects = loaded.Projects() }, JsonSerializerOptions.Web));

    public Task<List<HelperEvent>> Run(params TestProject[] projects) => Send(new { kind = "run", projects }, until: "finished");

    public Task<List<HelperEvent>> Send(object command, string until) => Send(JsonSerializer.Serialize(command, JsonSerializerOptions.Web), until);

    public async Task<List<HelperEvent>> Send(string command, string until)
    {
        await process.StandardInput.WriteLineAsync(command);
        return await Read(until);
    }

    /// <summary>Reads events up to and including the first one of this kind, or until the helper stops.</summary>
    public async Task<List<HelperEvent>> Read(string until)
    {
        using var timeout = Limit();
        List<HelperEvent> events = [];
        while (events.LastOrDefault()?.Kind != until
            && await process.StandardOutput.ReadLineAsync(timeout.Token) is { } line)
        {
            events.Add(JsonSerializer.Deserialize<HelperEvent>(line, JsonSerializerOptions.Web)!);
        }

        return events;
    }

    public async Task<int> Close()
    {
        process.StandardInput.Close();
        using var timeout = Limit();
        await process.WaitForExitAsync(timeout.Token);
        return process.ExitCode;
    }

    /// <summary>A helper that stops responding fails the test, instead of making the whole run hang.</summary>
    private static CancellationTokenSource Limit()
    {
        var timeout = CancellationTokenSource.CreateLinkedTokenSource(TestContext.Current.CancellationToken);
        timeout.CancelAfter(TimeSpan.FromMinutes(2));
        return timeout;
    }

    public void Dispose()
    {
        if (!process.HasExited)
        {
            process.Kill(entireProcessTree: true);
            process.WaitForExit(TimeSpan.FromSeconds(30));
        }

        process.Dispose();
    }
}
