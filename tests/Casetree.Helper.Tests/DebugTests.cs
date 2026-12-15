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

    /// <summary>Starts a debug run of one passing test, and reads the events up to its attach event.</summary>
    private static async Task<List<HelperEvent>> StartDebugging(HelperProcess helper, TestFolder folder)
    {
        folder.AddRunnableProject("A", "class Tests { [Test] public void Works() { } }");
        await helper.Start(await helper.Load(folder.Path), debug: true);
        return await helper.Read(until: "attach");
    }
}
