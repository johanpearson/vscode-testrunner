using System.Diagnostics;

namespace Casetree.Helper.Tests;

[Collection(nameof(Runs))]
public sealed class DebugTests
{
    private const string Works = "class Tests { [Test] public void Works() { } }";

    [Fact]
    public async Task Waits_for_the_debugger_and_then_runs_the_tests()
    {
        using var run = await Debugging.Start();

        var events = await run.Answer();

        Assert.Equal("A", run.Waiting[^1].ProjectName);
        Assert.DoesNotContain(run.Waiting, e => e.Kind == "result");
        Assert.Equal(["Tests.Works passed"], events.Statuses());
    }

    // VSTest then runs the tests without the debugger.
    [Fact]
    public async Task Explains_why_the_debugger_could_not_attach()
    {
        using var run = await Debugging.Start();

        var events = await run.Answer(error: "No debugger.");

        Assert.Contains("The debugger could not attach: No debugger.", events.Select(e => e.Message));
        Assert.Equal(["Tests.Works passed"], events.Statuses());
    }

    // VS Code's Stop only detaches the debugger, and the test would go on.
    [Fact]
    public async Task Stops_when_the_debug_session_ends_during_a_test()
    {
        using var run = await Debugging.Start(new Project("A", "class Tests { [Test] public void Never_ends() => System.Threading.Thread.Sleep(-1); }"));
        await run.Answer(until: "result");

        await run.Helper.Send(new { kind = "debugEnded", processId = run.TestProcess!.Id }, until: "finished");

        Assert.True(run.TestProcess!.WaitForExit(TimeSpan.FromSeconds(10)), "The test process is still running.");
    }

    // The session of the first project can end after the second project's process waits for the debugger.
    [Fact]
    public async Task Debugs_one_project_after_the_other()
    {
        using var run = await Debugging.Start(new("A", Works), new("B", "class OtherTests { [Test] public void Works() { } }"));

        using var first = run.TestProcess!;
        var second = await run.Answer(until: "attach");
        Assert.True(first.WaitForExit(TimeSpan.FromSeconds(30)), "The first test process is still running.");
        await run.Helper.Write(new { kind = "debugEnded", processId = first.Id });
        var events = await run.Answer();

        Assert.Contains(second, e => e.Kind == "result" && e.Status == "passed");
        Assert.Equal(["OtherTests.Works passed", "Tests.Works passed"], run.Waiting.Concat(second).Concat(events).Statuses());
    }

    [Fact]
    public async Task Debugs_only_the_newest_target_framework()
    {
        using var run = await Debugging.Start(
            new Project("A", "class Tests { [Test] public void On_10() => Assert.That(Environment.Version.Major, Is.EqualTo(10)); }", "net8.0;net10.0"));

        var events = await run.Answer();

        Assert.Equal(["Tests.On_10 passed"], events.Statuses());
    }

    // The SDK always writes the tfm, but a hand-made runtime config can leave it out. The test still runs normally.
    [Fact]
    public async Task Debugs_a_project_whose_runtime_config_has_no_target_framework()
    {
        const string WithoutTfm = """
            <Project>
              <Target Name="DropTfm" AfterTargets="Build" Condition="'$(TargetFramework)' != ''">
                <WriteLinesToFile File="$(ProjectRuntimeConfigFilePath)" Overwrite="true"
                  Lines="{&quot;runtimeOptions&quot;:{&quot;framework&quot;:{&quot;name&quot;:&quot;Microsoft.NETCore.App&quot;,&quot;version&quot;:&quot;10.0.0&quot;}}}" />
              </Target>
            </Project>
            """;
        using var run = await Debugging.Start(new Project("A", Works, File: ("Directory.Build.targets", WithoutTfm)));

        var events = await run.Answer();

        Assert.Equal(["Tests.Works passed"], events.Statuses());
    }

    [Fact]
    public async Task Debugs_the_Debug_build_when_the_project_builds_Release_by_default()
    {
        const string Tests = """
            class Tests
            {
            #if DEBUG
                [Test] public void Debug() { }
            #else
                [Test] public void Release() { }
            #endif
            }
            """;
        using var run = await Debugging.Start(
            new Project("A", Tests, File: ("Directory.Build.props", "<Project><PropertyGroup><Configuration>Release</Configuration></PropertyGroup></Project>")));

        var events = await run.Answer();

        Assert.Equal(["Tests.Debug passed"], events.Statuses());
    }

    [Fact]
    public async Task Stops_while_it_waits_for_the_debugger()
    {
        using var run = await Debugging.Start();

        var events = await run.Helper.Send(new { kind = "stop" }, until: "finished");

        Assert.DoesNotContain(events, e => e.Kind is "result" or "runProblem");
        Assert.True(run.TestProcess!.WaitForExit(TimeSpan.FromSeconds(10)), "The test process is still running.");
    }

    // VS Code can answer after a stop, when the next debug run already waits.
    [Fact]
    public async Task Ignores_an_answer_for_a_test_process_of_an_earlier_run()
    {
        using var run = await Debugging.Start();
        await run.Helper.Send(new { kind = "stop" }, until: "finished");
        await run.Helper.Write(new { kind = "attached", processId = run.TestProcess!.Id });

        await run.Next();
        var events = await run.Answer(error: "Second.");

        Assert.Contains("The debugger could not attach: Second.", events.Select(e => e.Message));
    }

    private sealed record Project(string Name, string Tests, string Framework = "net10.0", (string Name, string Text)? File = null);

    /// <summary>A debug run of the projects, up to the first attach event and its waiting test process.</summary>
    private sealed class Debugging : IDisposable
    {
        private readonly TestFolder folder = new();
        private List<HelperEvent> loaded = [];

        public HelperProcess Helper { get; } = HelperProcess.Start();

        public List<HelperEvent> Waiting { get; private set; } = [];

        // Read at once, so that a test process that is gone fails the test.
        public Process? TestProcess { get; private set; }

        public static async Task<Debugging> Start(params Project[] projects)
        {
            var run = new Debugging();
            foreach (var project in projects is [] ? [new("A", Works)] : projects)
            {
                run.folder.AddRunnableProject(project.Name, project.Tests, project.Framework);
                if (project.File is var (file, text))
                {
                    run.folder.Write($"{project.Name}/{file}", text);
                }
            }

            run.loaded = await run.Helper.Load(run.folder.Path);
            await run.Next();
            return run;
        }

        /// <summary>Starts another debug run and waits for its first test process.</summary>
        public async Task Next()
        {
            await Helper.Start(loaded, debug: true);
            Waiting = await Helper.Read(until: "attach");
            Waited(Waiting);
        }

        /// <summary>Answers the waiting test process, then reads up to the event.</summary>
        public async Task<List<HelperEvent>> Answer(string until = "finished", string? error = null)
        {
            var events = await Helper.Send(new { kind = "attached", processId = TestProcess!.Id, error }, until);
            Waited(events);
            return events;
        }

        private void Waited(List<HelperEvent> events)
        {
            if (events is [.., { Kind: "attach", ProcessId: { } id }])
            {
                TestProcess = Process.GetProcessById(id);
            }
        }

        public void Dispose()
        {
            TestProcess?.Dispose();
            Helper.Dispose();
            folder.Dispose();
        }
    }
}
