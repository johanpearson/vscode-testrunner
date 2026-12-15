namespace Casetree.Helper.Tests;

[Collection(nameof(Runs))]
public sealed class RunProblemTests
{
    [Fact]
    public async Task Reports_build_errors_and_runs_the_projects_that_were_built()
    {
        var events = await RunBesideGoodProject("Broken [x]", "class Tests { [Test] public void Works() { int number = \"text\"; } }");

        var problem = Assert.Single(events, e => e.Kind == "runProblem").Message!;
        Assert.Contains("Broken [x].cs(2,", problem, StringComparison.Ordinal);
        Assert.EndsWith("error CS0029: Cannot implicitly convert type 'string' to 'int'", problem, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Runs_the_other_projects_when_one_cannot_be_restored()
    {
        var events = await RunBesideGoodProject(
            "Unrestorable",
            "class Tests { [Test] public void Works() { } }",
            TestFolder.Adapter() + """<PackageReference Include="Casetree.No.Such.Package" Version="1.0.0" />""");

        Assert.Contains(events, e => e.Kind == "runProblem" && e.Message!.Contains("Casetree.No.Such.Package", StringComparison.Ordinal));
    }

    [Fact]
    public async Task Explains_why_nothing_could_be_built()
    {
        using var folder = new TestFolder();
        folder.AddRunnableProject("A", "class Tests { [Test] public void Works() { } }");
        using var helper = HelperProcess.Start();
        var projects = (await helper.Load(folder.Path)).Projects();
        folder.Write("global.json", """{"sdk":{"version":"99.0.100"}}""");

        var events = await helper.Run(projects);

        Assert.Contains("99.0.100", Assert.Single(events, e => e.Kind == "runProblem").Message!, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Names_the_tests_that_the_engine_does_not_have()
    {
        using var folder = new TestFolder();
        folder.AddRunnableProject("A", "class Tests { [Test] public void Works() { } [Test] public void Renamed() { } }");
        folder.AddProject("NoAdapter", "class Tests { [NUnit.Framework.Test] public void Works() { } }");
        using var helper = HelperProcess.Start();
        var projects = (await helper.Load(folder.Path)).Projects();
        folder.AddRunnableProject("A", "class Tests { [Test] public void Works() { } }");

        var events = await helper.Run(projects);

        Assert.Equal(["Tests.Works passed"], events.Statuses());
        Assert.Equal(
            [
                "A: these tests were not found after the build: Tests.Renamed",
                "NoAdapter: no tests were found after the build. Check that the project refers to Microsoft.NET.Test.Sdk and NUnit3TestAdapter.",
            ],
            events.Where(e => e.Kind == "runProblem").Select(e => e.Message!).Order());
    }

    [Fact]
    public async Task Names_a_project_that_was_not_loaded()
    {
        using var helper = HelperProcess.Start();
        await helper.Load(Samples.Path);

        var events = await helper.Run(new TestProject("/no/such.csproj", "Gone", []));

        Assert.Equal(["phase", "runProblem", "finished"], events.Select(e => e.Kind));
        Assert.Equal("Gone was not loaded, so it cannot run. Open the folder again.", events[1].Message);
    }

    [Fact]
    public async Task Reports_a_test_process_that_crashes()
    {
        var events = await RunBesideGoodProject("Crash", "class Tests { [TestCase(1)] public void Exits(int x) => Environment.Exit(x); }");

        Assert.Contains(events, e => e.Kind == "runProblem" && e.Message!.Contains("crashed", StringComparison.Ordinal));
        Assert.Equal("finished", events[^1].Kind);
    }

    private static async Task<List<HelperEvent>> RunBesideGoodProject(string name, string code, string? packages = null)
    {
        using var folder = new TestFolder();
        folder.AddRunnableProject(name, code, packages: packages);
        folder.AddRunnableProject("Good & well", "class GoodTests { [Test] public void Works() { } }");
        var events = await folder.Run();
        Assert.Equal(["GoodTests.Works passed"], events.Statuses());
        return events;
    }
}
