using System.Collections.Concurrent;
using System.Diagnostics;
using System.Text;
using System.Text.Json;

namespace Casetree.Helper.Tests;

internal sealed record TestClass(string Namespace, string Name, TestMethod[] Methods);

internal sealed record TestMethod(string Name, Case[] Cases)
{
    public static TestMethod[] All(params string[] names) => [.. names.Select(name => new TestMethod(name, []))];
}

internal sealed record Case(string Name, string? Fixture, int? Occurrence);

internal sealed record TestProject(string Path, string Name, TestClass[] Classes);

internal sealed record TestLocation(string ClassName, string? Method, Case? Case, string File, int Line, int Character, bool DataSource = false, Extent[]? Extents = null);

internal sealed record Position(int Line, int Character);

internal sealed record Extent(string File, Position Start, Position End);

internal sealed record HelperEvent(
    string Kind,
    TestProject? Project,
    TestLocation[]? Locations,
    string? Message,
    string? Path,
    string? ClassName,
    string? Method,
    string? Status,
    double Duration,
    Case? Case,
    Details? Details,
    int? ProcessId = null,
    string? ProjectName = null);

internal sealed record Details(string? Message, string? StackTrace, string? Output, string? Errors, string? Info);

internal static class HelperEvents
{
    public static TestProject[] Projects(this IEnumerable<HelperEvent> events) =>
        [.. events.Select(e => e.Project).OfType<TestProject>()];

    /// <summary>Each case as "Namespace.Class.Method fixture|name#occurrence", in order.</summary>
    public static IEnumerable<string> Cases(this TestProject project) => project.Classes
        .SelectMany(c => c.Methods, (c, method) => (Id: $"{c.Namespace}.{c.Name}.{method.Name}", method.Cases))
        .SelectMany(method => method.Cases.Select(test => $"{method.Id} {Name(test)}"))
        .Order(StringComparer.Ordinal);

    /// <summary>The last status of each case, named as in <see cref="Cases"/>.</summary>
    public static IEnumerable<string> CaseStatuses(this IEnumerable<HelperEvent> events) => events
        .Where(e => e is { Kind: "result", Case: not null })
        .GroupBy(e => $"{e.ClassName}.{e.Method} {Name(e.Case!)}")
        .Select(test => $"{test.Key} {test.Last().Status}")
        .Order(StringComparer.Ordinal);

    /// <summary>The status of each method, as the panel shows it: failed when one case failed.</summary>
    public static IEnumerable<string> Statuses(this IEnumerable<HelperEvent> events) => events
        .Where(e => e.Kind == "result")
        .GroupBy(e => $"{e.ClassName}.{e.Method}")
        .Select(method => $"{method.Key} {Combined([.. method.GroupBy(e => e.Case).Select(test => test.Last().Status!)])}")
        .Order();

    private static string Name(Case test) => $"{test.Fixture}|{test.Name}#{test.Occurrence ?? 1}";

    private static string Combined(List<string> statuses) =>
        statuses.Contains("running") ? "running" : statuses.Contains("failed") ? "failed" : statuses.Contains("passed") ? "passed" : "skipped";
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
            StandardErrorEncoding = Utf8,
        })!);

    /// <summary>The lines the helper wrote to standard error so far.</summary>
    public IReadOnlyCollection<string> Log => errors;

    public static async Task<List<HelperEvent>> Open(string folder)
    {
        using var helper = Start();
        return await helper.Load(folder);
    }

    public Task<List<HelperEvent>> Load(string folder) => Send(new { kind = "open", folder }, until: "loaded");

    /// <summary>Starts a run of everything that was loaded, without waiting for it.</summary>
    public Task Start(List<HelperEvent> loaded, bool debug = false) => Write(new { kind = "run", projects = loaded.Projects(), debug });

    /// <summary>Sends a command without waiting for an event.</summary>
    public Task Write(object command) => process.StandardInput.WriteLineAsync(JsonSerializer.Serialize(command, JsonSerializerOptions.Web));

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
