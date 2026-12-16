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

        var events = await run.Helper.Send(new { kind = "attached" }, until: "finished");

        Assert.Equal("A", run.Waiting[^1].ProjectName);
        Assert.DoesNotContain(run.Waiting, e => e.Kind == "result");
        Assert.Equal(["Tests.Works passed"], events.Statuses());
    }

    // VSTest then runs the tests without the debugger.
    [Fact]
    public async Task Explains_why_the_debugger_could_not_attach()
    {
        using var run = await Debugging.Start();

        var events = await run.Helper.Send(new { kind = "attached", error = "No debugger." }, until: "finished");

        Assert.Contains("The debugger could not attach: No debugger.", events.Select(e => e.Message));
        Assert.Equal(["Tests.Works passed"], events.Statuses());
    }

    // VS Code's Stop only detaches the debugger, and the test would go on.
    [Fact]
    public async Task Stops_when_the_debug_session_ends_during_a_test()
    {
        using var run = await Debugging.Start(new Project("A", "class Tests { [Test] public void Never_ends() => System.Threading.Thread.Sleep(-1); }"));
        await run.Helper.Send(new { kind = "attached" }, until: "result");

        await run.Helper.Send(new { kind = "debugEnded", processId = run.TestProcess!.Id }, until: "finished");

        Assert.True(run.TestProcess!.WaitForExit(TimeSpan.FromSeconds(10)), "The test process is still running.");
    }

    // The session of the first project can end after the second project's process waits for the debugger.
    [Fact]
    public async Task Debugs_one_project_after_the_other()
    {
        using var run = await Debugging.Start(new("A", Works), new("B", "class OtherTests { [Test] public void Works() { } }"));

        var second = await run.Helper.Send(new { kind = "attached" }, until: "attach");
        Assert.True(run.TestProcess!.WaitForExit(TimeSpan.FromSeconds(30)), "The first test process is still running.");
        await run.Helper.Write(new { kind = "debugEnded", processId = run.TestProcess!.Id });
        var events = await run.Helper.Send(new { kind = "attached" }, until: "finished");

        Assert.Contains(second, e => e.Kind == "result" && e.Status == "passed");
        Assert.Equal(["OtherTests.Works passed", "Tests.Works passed"], run.Waiting.Concat(second).Concat(events).Statuses());
    }

    [Fact]
    public async Task Debugs_only_the_newest_target_framework()
    {
        using var run = await Debugging.Start(
            new Project("A", "class Tests { [Test] public void On_10() => Assert.That(Environment.Version.Major, Is.EqualTo(10)); }", "net8.0;net10.0"));

        var events = await run.Helper.Send(new { kind = "attached" }, until: "finished");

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
        using var run = await Debugging.Start(new Project("A", Works, Targets: WithoutTfm));

        var events = await run.Helper.Send(new { kind = "attached" }, until: "finished");

        Assert.Equal(["Tests.Works passed"], events.Statuses());
    }

    [Fact]
    public async Task Stops_while_it_waits_for_the_debugger()
    {
        using var run = await Debugging.Start();

        var events = await run.Helper.Send(new { kind = "stop" }, until: "finished");

        Assert.DoesNotContain(events, e => e.Kind is "result" or "runProblem");
        Assert.True(run.TestProcess!.WaitForExit(TimeSpan.FromSeconds(10)), "The test process is still running.");
    }

    private sealed record Project(string Name, string Tests, string Framework = "net10.0", string? Targets = null);

    /// <summary>A debug run of the projects, up to the first attach event and its waiting test process.</summary>
    private sealed class Debugging : IDisposable
    {
        private readonly TestFolder folder = new();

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
                if (project.Targets is { } targets)
                {
                    run.folder.Write($"{project.Name}/Directory.Build.targets", targets);
                }
            }

            await run.Helper.Start(await run.Helper.Load(run.folder.Path), debug: true);
            run.Waiting = await run.Helper.Read(until: "attach");
            run.TestProcess = Process.GetProcessById(run.Waiting[^1].ProcessId!.Value);
            return run;
        }

        public void Dispose()
        {
            TestProcess?.Dispose();
            Helper.Dispose();
            folder.Dispose();
        }
    }
}
