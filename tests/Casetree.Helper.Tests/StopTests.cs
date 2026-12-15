using System.Diagnostics;
using System.Globalization;

namespace Casetree.Helper.Tests;

[Collection(nameof(Runs))]
public sealed class StopTests
{
    // The first test tells which process it runs in. The second never ends. It sleeps, because a test process that
    // Stop failed to end would otherwise take a whole processor and freeze a small machine.
    private const string EndlessTests = """
        class Tests
        {
            [Test] public void A_tells_its_process() => System.IO.File.WriteAllText(
                System.IO.Path.Combine(TestContext.CurrentContext.TestDirectory, "process.txt"), Environment.ProcessId.ToString());
            [Test] public void B_never_ends() => System.Threading.Thread.Sleep(System.Threading.Timeout.Infinite);
        }
        """;

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Ends_a_test_that_never_ends_and_its_process(bool withCommand)
    {
        using var folder = new TestFolder();
        folder.AddRunnableProject("A", EndlessTests);
        using var helper = HelperProcess.Start();
        await helper.Start(await helper.Load(folder.Path));
        using var testProcess = await TestProcess(folder);

        var events = withCommand ? await helper.Send(new { kind = "stop" }, until: "finished") : [];
        await helper.Close();

        Assert.DoesNotContain(events, e => e.Kind == "runProblem");
        Assert.True(testProcess.WaitForExit(TimeSpan.FromSeconds(10)), "The test process is still running.");
    }

    [Fact]
    public async Task Ends_a_build_and_can_run_again()
    {
        using var folder = new TestFolder();
        folder.AddRunnableProject("A", "class Tests { [Test] public void Works() { } }");
        using var helper = HelperProcess.Start();
        var loaded = await helper.Load(folder.Path);
        await helper.Start(loaded);

        var stopped = await helper.Send(new { kind = "stop" }, until: "finished");

        Assert.Equal(["phase", "finished"], stopped.Select(e => e.Kind));
        Assert.Equal(["Tests.Works passed"], (await helper.Run(loaded.Projects())).Statuses());
    }

    [Fact]
    public async Task Keeps_its_commands_from_a_test_that_reads_input()
    {
        Assert.SkipWhen(OperatingSystem.IsMacOS(), "A test can take the helper's commands on macOS, see #29.");
        using var folder = new TestFolder();
        folder.AddRunnableProject("A", """
            class Tests
            {
                [Test] public void Reads() => Assert.That(Console.In.ReadLine(), Is.Null.Or.Empty);
            }
            """);
        using var helper = HelperProcess.Start();
        await helper.Start(await helper.Load(folder.Path));
        await helper.Read(until: "result");

        var events = await helper.Send(new { kind = "stop" }, until: "finished");

        Assert.DoesNotContain("Tests.Reads failed", events.Statuses());
    }

    [Fact]
    public async Task Shows_which_test_is_running()
    {
        using var folder = new TestFolder();
        folder.AddRunnableProject("A", EndlessTests);
        using var helper = HelperProcess.Start();
        await helper.Start(await helper.Load(folder.Path));

        var events = await helper.Read(until: "result");
        events.AddRange(await helper.Read(until: "result"));

        Assert.Equal(["Tests.A_tells_its_process passed", "Tests.B_never_ends running"], events.Statuses());
    }

    private static async Task<Process> TestProcess(TestFolder folder)
    {
        var timeout = Stopwatch.StartNew();
        while (timeout.Elapsed < TimeSpan.FromMinutes(1))
        {
            await Task.Delay(200, TestContext.Current.CancellationToken);
            if (Directory.GetFiles(folder.Path, "process.txt", SearchOption.AllDirectories) is [var file]
                && int.TryParse(await File.ReadAllTextAsync(file, TestContext.Current.CancellationToken), CultureInfo.InvariantCulture, out var id))
            {
                return Process.GetProcessById(id);
            }
        }

        throw new TimeoutException("The tests did not start.");
    }
}
