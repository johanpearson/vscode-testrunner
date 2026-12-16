using Microsoft.TestPlatform.VsTestConsole.TranslationLayer;
using Microsoft.VisualStudio.TestPlatform.ObjectModel;
using Microsoft.VisualStudio.TestPlatform.ObjectModel.Client;
using Microsoft.VisualStudio.TestPlatform.ObjectModel.Logging;

namespace Casetree.Helper;

/// <summary>The tests to run from one project. Known has every test of the project.</summary>
internal sealed record ProjectRun(TestProject Tests, TestProject Known, IReadOnlyList<string> Assemblies);

/// <summary>A case of a method, or the method itself when it is a plain test without cases.</summary>
internal sealed record FoundCase(MethodId Method, Case? Case);

/// <summary>One run in VSTest. This is the only code that uses VSTest.</summary>
/// <param name="discovered">Gets the cases that VSTest lists for a project, before they run.</param>
/// <param name="debugger">The test processes to attach the debugger to, in a debug run.</param>
internal sealed class TestRun(
    IReadOnlyList<ProjectRun> projects,
    Action<Event> write,
    Action<string, ILookup<MethodId, Case>> discovered,
    Attachments? debugger,
    CancellationToken stop)
    : ITestDiscoveryEventsHandler2, ITestRunEventsHandler
{
    // shortcut: the limit is fixed, read it from a setting when there are settings (#21)
    private static readonly string Settings = SettingsFor(Math.Min(4, Environment.ProcessorCount));

    // A debug run attaches to one test process at a time.
    private static readonly string DebugSettings = SettingsFor(1);

    // VSTest runs nothing at all if it cannot start one of the assemblies, for example a library.
    private readonly Dictionary<string, MethodMatcher> matchers = projects
        .SelectMany(
            project => project.Assemblies.Where(assembly => File.Exists(Path.ChangeExtension(assembly, ".runtimeconfig.json"))),
            (project, assembly) => (assembly, new MethodMatcher(project.Known)))
        .ToDictionary(StringComparer.OrdinalIgnoreCase);

    // A method without cases runs all of them.
    private readonly Dictionary<MethodId, IReadOnlyList<Case>> selected = projects
        .SelectMany(project => project.Tests.Classes.SelectMany(
            test => test.Methods,
            (test, method) => (Id: new MethodId(project.Tests.Path, test.FullName, method.Name), method.Cases)))
        .ToDictionary(method => method.Id, method => method.Cases);

    private readonly SourceMethods source = new();
    private readonly List<TestCase> found = [];
    private readonly Dictionary<(string Source, FoundCase Test), int> finished = [];
    private List<(TestCase Test, FoundCase Key)> listed = [];
    private HashSet<MethodId> plain = [];
    private Dictionary<FoundCase, Tally> tallies = [];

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
            Log.Write("VSTest session started");
            using var stopping = stop.Register(() => _ = end.Value);
            if (matchers.Count > 0)
            {
                console.DiscoverTests(matchers.Keys, Settings, null, this);
            }

            stop.ThrowIfCancellationRequested();
            Log.Write($"Discovered {found.Count} tests");
            ReportCases();
            var cases = listed.Where(test => IsSelected(test.Key)).ToList();
            tallies = cases.GroupBy(test => test.Key).ToDictionary(test => test.Key, test => new Tally(test.Key, test.Count()));
            ReportMissing();
            if (cases.Count > 0)
            {
                var tests = cases.Select(test => test.Test);
                if (debugger is null)
                {
                    console.RunTests(tests, Settings, this);
                }
                else
                {
                    console.RunTestsWithCustomTestHost(tests, DebugSettings, this, new DebugLauncher(projects, write, debugger, stop));
                }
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
            if (Reported(result.TestCase, done: true) is { } test && tallies.TryGetValue(test, out var tally))
            {
                write(tally.Add(Status(result.Outcome), result.Duration.TotalMilliseconds, ResultDetails.Of(result)));
            }
        }

        // A test that was not selected can be listed too, if it has the same ID as a selected one.
        var active = (testRunChangedArgs?.ActiveTests ?? []).Select(test => Reported(test, done: false)).OfType<FoundCase>();
        foreach (var tally in active.Select(test => tallies.GetValueOrDefault(test)).OfType<Tally>().Where(tally => tally.Incomplete))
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
        // NUnit leaves out explicit cases, so a test can be done before all its runs have a result.
        // After a crash the missing results are unknown, and the test gets no status.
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

    // A method is a plain test when VSTest lists it once, with its own name.
    private void ReportCases()
    {
        var numbered = found.GroupBy(test => test.Source).SelectMany(Numbered).ToList();
        plain = [.. numbered.GroupBy(test => test.Key.Method)
            .Where(method => method.Select(test => test.Key.Case).Distinct().ToList() is [{ Fixture: null, Occurrence: null } only]
                && only.Name == method.Key.Name)
            .Select(method => method.Key)];
        listed = [.. numbered.Select(test => (test.Test, AsListed(test.Key)))];
        foreach (var project in projects)
        {
            var cases = listed.Where(test => project.Assemblies.Contains(test.Test.Source)).Select(test => test.Key).Distinct();
            discovered(project.Tests.Path, cases.Where(test => test.Case is not null).ToLookup(test => test.Method, test => test.Case!));
        }
    }

    // Every target framework lists the cases again. Repeated names are numbered in the order VSTest lists them.
    private IEnumerable<(TestCase Test, FoundCase Key)> Numbered(IEnumerable<TestCase> tests)
    {
        Dictionary<FoundCase, int> seen = [];
        foreach (var (test, key) in tests.Select(test => (test, Identify(test))).Where(test => test.Item2 is not null))
        {
            yield return (test, WithOccurrence(key!, seen[key!] = seen.GetValueOrDefault(key!) + 1));
        }
    }

    private static FoundCase WithOccurrence(FoundCase test, int occurrence) =>
        occurrence == 1 ? test : test with { Case = test.Case! with { Occurrence = occurrence } };

    private FoundCase AsListed(FoundCase test) => plain.Contains(test.Method) ? test with { Case = null } : test;

    // Cases with the same name share an ID and run together. A case from source has no fixture yet, so it runs in every one.
    private bool IsSelected(FoundCase test) => selected.TryGetValue(test.Method, out var cases)
        && (cases.Count == 0 || (test.Case is { } found && cases.Any(wanted => wanted.Name == found.Name
            && (wanted.Fixture is null || wanted.Fixture == found.Fixture))));

    // Results of cases with the same name arrive in the order the cases are listed.
    private FoundCase? Reported(TestCase test, bool done)
    {
        if (Identify(test) is not { } found)
        {
            return null;
        }

        var occurrence = finished.GetValueOrDefault((test.Source, found)) + 1;
        if (done)
        {
            finished[(test.Source, found)] = occurrence;
        }

        return AsListed(WithOccurrence(found, occurrence));
    }

    private void ReportMissing()
    {
        var run = tallies.Keys.Select(test => test.Method).ToHashSet();
        foreach (var project in projects)
        {
            var missing = selected.Keys.Where(method => method.Path == project.Tests.Path && !run.Contains(method)).ToList();
            if (missing.Count > 0)
            {
                write(new RunProblemEvent($"{project.Tests.Name}: {Explain(project, missing)}"));
            }
        }
    }

    private string Explain(ProjectRun project, List<MethodId> missing)
    {
        if (!found.Exists(test => project.Assemblies.Contains(test.Source)))
        {
            return "no tests were found after the build. "
                + "Check that the project refers to Microsoft.NET.Test.Sdk and NUnit3TestAdapter.";
        }

        var names = string.Join(", ", missing.Take(10).Select(method => $"{method.ClassName}.{method.Name}"));
        return $"these tests were not found after the build: {names}{(missing.Count > 10 ? ", ..." : "")}";
    }

    // Not cached by ID, because different methods can have tests with the same ID.
    private FoundCase? Identify(TestCase test)
    {
        var engine = NUnitNames.Read(test, source);
        return matchers[test.Source].Find(engine) is { } method
            ? new FoundCase(method, new Case(test.DisplayName, Fixture(engine.Fixture, method.ClassName)))
            : null;
    }

    // The arguments of a fixture, or its whole name when it was renamed or is generic.
    private static string? Fixture(string fixture, string className) =>
        fixture == className ? null : fixture.StartsWith($"{className}(", StringComparison.Ordinal) ? fixture[className.Length..] : fixture;

    private static TestStatus Status(TestOutcome outcome) => outcome switch
    {
        TestOutcome.Passed => TestStatus.Passed,
        TestOutcome.Failed => TestStatus.Failed,
        _ => TestStatus.Skipped,
    };

    private static string SettingsFor(int processes) => $"""
        <RunSettings><RunConfiguration>
          <MaxCpuCount>{processes}</MaxCpuCount>
        </RunConfiguration></RunSettings>
        """;
}
