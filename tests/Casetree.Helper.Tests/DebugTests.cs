using System.Diagnostics;

namespace Casetree.Helper.Tests;

[Collection(nameof(Runs))]
public sealed class DebugTests
{
    [Fact]
    public async Task Waits_for_the_debugger_and_then_runs_the_tests()
    {
        using var folder = new TestFolder();
        using var helper = HelperProcess.Start();
        var waiting = await StartDebugging(helper, folder);
        using var testProcess = Process.GetProcessById(waiting[^1].ProcessId!.Value);

        var events = await helper.Send(new { kind = "attached" }, until: "finished");

        Assert.Equal("A", waiting[^1].ProjectName);
        Assert.DoesNotContain(waiting, e => e.Kind == "result");
        Assert.Equal(["Tests.Works passed"], events.Statuses());
    }

    // VSTest then runs the tests without the debugger.
    [Fact]
    public async Task Explains_why_the_debugger_could_not_attach()
    {
        using var folder = new TestFolder();
        using var helper = HelperProcess.Start();
        await StartDebugging(helper, folder);

        var events = await helper.Send(new { kind = "attached", error = "No debugger." }, until: "finished");

        Assert.Contains("The debugger could not attach: No debugger.", events.Select(e => e.Message));
        Assert.Equal(["Tests.Works passed"], events.Statuses());
    }

    // VS Code's Stop only detaches the debugger, and the test would go on.
    [Fact]
    public async Task Stops_when_the_debug_session_ends_during_a_test()
    {
        using var folder = new TestFolder();
        using var helper = HelperProcess.Start();
        var waiting = await StartDebugging(helper, folder, "class Tests { [Test] public void Never_ends() => System.Threading.Thread.Sleep(-1); }");
        using var testProcess = Process.GetProcessById(waiting[^1].ProcessId!.Value);
        await helper.Send(new { kind = "attached" }, until: "result");

        await helper.Send(new { kind = "debugEnded" }, until: "finished");

        Assert.True(testProcess.WaitForExit(TimeSpan.FromSeconds(10)), "The test process is still running.");
    }

    /// <summary>Starts a debug run of the tests, and reads the events up to its attach event.</summary>
    private static async Task<List<HelperEvent>> StartDebugging(
        HelperProcess helper,
        TestFolder folder,
        string tests = "class Tests { [Test] public void Works() { } }")
    {
        folder.AddRunnableProject("A", tests);
        await helper.Start(await helper.Load(folder.Path), debug: true);
        return await helper.Read(until: "attach");
    }
}
