using System.Collections.Concurrent;
using System.Diagnostics;
using System.Text;
using System.Text.Json;

namespace Casetree.Helper.Tests;

internal sealed record TestClass(string Namespace, string Name, string[] Methods);

internal sealed record TestProject(string Path, string Name, TestClass[] Classes);

internal sealed record TestLocation(string ClassName, string? Method, string File, int Line, int Character);

internal sealed record HelperEvent(
    string Kind,
    TestProject? Project,
    TestLocation[]? Locations,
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

    private static readonly TimeSpan Limit = TimeSpan.FromMinutes(2);

    private readonly Process process;
    private readonly ConcurrentQueue<string> errors = [];

    private HelperProcess(Process process)
    {
        this.process = process;
        process.ErrorDataReceived += (_, line) => errors.Enqueue(line.Data ?? "");
        process.BeginErrorReadLine();
    }

    public static HelperProcess Start(string dotnet = "dotnet") => new(Process.Start(
        new ProcessStartInfo(dotnet, [Path.Combine(AppContext.BaseDirectory, "Casetree.Helper.dll")])
        {
            RedirectStandardInput = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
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
        var deadline = Task.Delay(Limit, TestContext.Current.CancellationToken);
        List<HelperEvent> events = [];
        while (events.LastOrDefault()?.Kind != until)
        {
            // Not a canceled read, because macOS does not stop reading a pipe when it is canceled.
            var next = process.StandardOutput.ReadLineAsync();
            if (await Task.WhenAny(next, deadline) != next)
            {
                throw new TimeoutException(Explain($"No {until} event", events));
            }

            if (await next is not { } line)
            {
                break;
            }

            events.Add(JsonSerializer.Deserialize<HelperEvent>(line, JsonSerializerOptions.Web)!);
        }

        return events;
    }

    public async Task<int> Close()
    {
        process.StandardInput.Close();
        var exited = process.WaitForExitAsync(TestContext.Current.CancellationToken);
        if (await Task.WhenAny(exited, Task.Delay(Limit, TestContext.Current.CancellationToken)) != exited)
        {
            throw new TimeoutException(Explain("The helper did not exit", []));
        }

        return process.ExitCode;
    }

    /// <summary>A helper that stops responding fails the test with what it did last.</summary>
    private string Explain(string problem, List<HelperEvent> events) =>
        $"{problem} after {Limit.TotalMinutes} minutes. Events: {string.Join(", ", events.Select(e => e.Kind))}. "
        + $"Errors: {string.Join("\n", errors)}";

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
