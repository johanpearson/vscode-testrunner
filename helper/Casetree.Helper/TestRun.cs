using Microsoft.TestPlatform.VsTestConsole.TranslationLayer;
using Microsoft.VisualStudio.TestPlatform.ObjectModel;
using Microsoft.VisualStudio.TestPlatform.ObjectModel.Client;
using Microsoft.VisualStudio.TestPlatform.ObjectModel.Logging;

namespace Casetree.Helper;

/// <summary>The tests to run from one project. Known has every test of the project.</summary>
internal sealed record ProjectRun(TestProject Tests, TestProject Known, IReadOnlyList<string> Assemblies);

/// <summary>One run in VSTest. This is the only code that uses VSTest.</summary>
internal sealed class TestRun(IReadOnlyList<ProjectRun> projects, Action<Event> write, CancellationToken stop)
    : ITestDiscoveryEventsHandler2, ITestRunEventsHandler
{
    // shortcut: the limit is fixed, read it from a setting when there are settings (#21)
    private static readonly string Settings = $"""
        <RunSettings><RunConfiguration>
          <MaxCpuCount>{Math.Min(4, Environment.ProcessorCount)}</MaxCpuCount>
        </RunConfiguration></RunSettings>
        """;

    // VSTest runs nothing at all if it cannot start one of the assemblies, for example a library.
    private readonly Dictionary<string, MethodMatcher> matchers = projects
        .SelectMany(
            project => project.Assemblies.Where(assembly => File.Exists(Path.ChangeExtension(assembly, ".runtimeconfig.json"))),
            (project, assembly) => (assembly, new MethodMatcher(project.Known)))
        .ToDictionary(StringComparer.OrdinalIgnoreCase);

    private readonly HashSet<TestMethod> selected = [.. projects.SelectMany(project => Methods(project.Tests))];
    private readonly SourceMethods source = new();
    private readonly List<TestCase> found = [];
    private Dictionary<TestMethod, Tally> tallies = [];

    public void Run(string vstest)
    {
        var console = new VsTestConsoleWrapper(vstest);
        // Aborting ends the test processes. Canceling the test run instead would wait for a test that never ends.
        // Ending the session also ends a discovery, which cannot be aborted.
        var end = new Lazy<bool>(() =>
        {
            console.AbortTestRun();
            console.EndSession();
            return true;
        });
        try
        {
            console.StartSession();
            Log("VSTest session started");
            using var stopping = stop.Register(() => _ = end.Value);
            if (matchers.Count > 0)
            {
                console.DiscoverTests(matchers.Keys, Settings, null, this);
            }

            stop.ThrowIfCancellationRequested();
            Log($"Discovered {found.Count} tests");
            var cases = found.Where(test => Method(test) is { } method && selected.Contains(method)).ToList();
            tallies = cases.GroupBy(test => Method(test)!).ToDictionary(test => test.Key, test => new Tally(test.Key, test.Count()));
            ReportMissing();
            if (cases.Count > 0)
            {
                console.RunTests(cases, Settings, this);
            }

            stop.ThrowIfCancellationRequested();
        }
        finally
        {
            _ = end.Value;
        }
    }

    public void HandleDiscoveredTests(IEnumerable<TestCase>? discoveredTestCases) => found.AddRange(discoveredTestCases ?? []);

    public void HandleDiscoveryComplete(DiscoveryCompleteEventArgs discoveryCompleteEventArgs, IEnumerable<TestCase>? lastChunk) =>
        HandleDiscoveredTests(lastChunk);

    public void HandleTestRunStatsChange(TestRunChangedEventArgs? testRunChangedArgs)
    {
        foreach (var result in testRunChangedArgs?.NewTestResults ?? [])
        {
            if (Method(result.TestCase) is { } method && tallies.TryGetValue(method, out var tally))
            {
                write(tally.Add(Status(result.Outcome), result.Duration.TotalMilliseconds));
            }
        }

        // A test that was not selected can be listed too, if it has the same ID as a selected one.
        var active = (testRunChangedArgs?.ActiveTests ?? []).Select(Method).OfType<TestMethod>();
        foreach (var tally in active.Select(method => tallies.GetValueOrDefault(method)).OfType<Tally>().Where(tally => tally.Incomplete))
        {
            write(tally.Result(complete: false));
        }
    }

    // The last results arrive only here.
    public void HandleTestRunComplete(
        TestRunCompleteEventArgs testRunCompleteArgs,
        TestRunChangedEventArgs? lastChunkArgs,
        ICollection<AttachmentSet>? runContextAttachments,
        ICollection<string>? executorUris)
    {
        HandleTestRunStatsChange(lastChunkArgs);
        // NUnit leaves out explicit cases, so a method can be done before all its cases have a result.
        // After a crash the missing cases are unknown, and the method gets no status.
        if (!testRunCompleteArgs.IsAborted)
        {
            foreach (var tally in tallies.Values.Where(tally => tally is { Incomplete: true, Started: true }))
            {
                write(tally.Result(complete: true));
            }
        }
    }

    public void HandleLogMessage(TestMessageLevel level, string? message)
    {
        // Ending the session is reported as an error too.
        if (level == TestMessageLevel.Error && !stop.IsCancellationRequested)
        {
            write(new RunProblemEvent((message ?? "").Split('\n')[0].Trim()));
        }
    }

    public void HandleRawMessage(string rawMessage)
    {
    }

    public int LaunchProcessWithDebuggerAttached(TestProcessStartInfo testProcessStartInfo) => throw new NotSupportedException();

    private void ReportMissing()
    {
        foreach (var project in projects)
        {
            var missing = Methods(project.Tests).Where(method => !tallies.ContainsKey(method)).ToList();
            if (missing.Count > 0)
            {
                write(new RunProblemEvent($"{project.Tests.Name}: {Explain(project, missing)}"));
            }
        }
    }

    private string Explain(ProjectRun project, List<TestMethod> missing)
    {
        if (!found.Exists(test => project.Assemblies.Contains(test.Source)))
        {
            return "no tests were found after the build. "
                + "Check that the project refers to Microsoft.NET.Test.Sdk and NUnit3TestAdapter.";
        }

        var names = string.Join(", ", missing.Take(10).Select(method => $"{method.ClassName}.{method.Name}"));
        return $"these tests were not found after the build: {names}{(missing.Count > 10 ? ", ..." : "")}";
    }

    private static IEnumerable<TestMethod> Methods(TestProject project) => project.Classes
        .SelectMany(test => test.Methods, (test, method) => new TestMethod(project.Path, test.FullName, method));

    private static TestStatus Status(TestOutcome outcome) => outcome switch
    {
        TestOutcome.Passed => TestStatus.Passed,
        TestOutcome.Failed => TestStatus.Failed,
        _ => TestStatus.Skipped,
    };

    // Not cached by ID, because different methods can have tests with the same ID.
    private TestMethod? Method(TestCase test) => matchers[test.Source].Find(NUnitNames.Read(test, source));

    private static void Log(string message) => Console.Error.WriteLine($"{DateTime.Now:HH:mm:ss.fff} {message}");
}
