namespace Casetree.Helper.Tests;

public sealed class ProblemTests
{
    [Fact]
    public async Task Reports_a_broken_project_and_loads_the_others()
    {
        using var folder = new TestFolder();
        folder.Write("Broken/Broken.csproj", "<Project");
        folder.AddProject("Good", "class GoodTests { [Test] public void Works() { } }");

        var events = await HelperProcess.Open(folder.Path);

        Assert.Contains(events, e => e.Kind == "problem" && e.Message!.Contains("Broken.csproj", StringComparison.Ordinal));
        Assert.Equal(["Good", null], events.Where(e => e.Kind != "problem").Select(e => e.Project?.Name));
    }

    [Fact]
    public async Task Reports_a_missing_project_and_loads_the_others()
    {
        using var folder = new TestFolder();
        folder.Write("All.slnx", """<Solution><Project Path="Gone.csproj" /><Project Path="Good/Good.csproj" /></Solution>""");
        folder.AddProject("Good", "class GoodTests { [Test] public void Works() { } }");

        var events = await HelperProcess.Open(folder.Path);

        Assert.Equal(["problem", "project", "loaded"], events.Select(e => e.Kind));
        Assert.Contains("Gone.csproj", events[0].Message!, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("not json")]
    [InlineData("""{"kind":"unknown"}""")]
    [InlineData("""{"kind":"open"}""")]
    [InlineData("""{"kind":"open","folder":"/no/such/folder"}""")]
    public async Task Reports_a_command_it_cannot_run(string command)
    {
        var events = await HelperProcess.Send(command);

        Assert.Equal("problem", events[0].Kind);
        Assert.NotEmpty(events[0].Message!);
    }
}
