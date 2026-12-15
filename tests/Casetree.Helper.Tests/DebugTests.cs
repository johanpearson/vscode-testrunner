using System.Diagnostics;

namespace Casetree.Helper.Tests;

[Collection(nameof(Runs))]
public sealed class DebugTests
{
    [Fact]
    public async Task Waits_for_the_debugger_and_then_runs_the_tests()
    {
        using var folder = new TestFolder();
        folder.AddRunnableProject("A", "class Tests { [Test] public void Works() { } }");
        using var helper = HelperProcess.Start();
        await helper.Start(await helper.Load(folder.Path), debug: true);

        var waiting = await helper.Read(until: "attach");
        using var testProcess = Process.GetProcessById(waiting[^1].ProcessId!.Value);
        var events = await helper.Send(new { kind = "attached" }, until: "finished");

        Assert.Equal("A", waiting[^1].ProjectName);
        Assert.DoesNotContain(waiting, e => e.Kind == "result");
        Assert.Equal(["Tests.Works passed"], events.Statuses());
    }
}
