using System.Text.Json;

namespace Casetree.Helper.Tests;

public sealed class OpenFolderTests
{
    private static readonly string Samples = Path.GetFullPath(Path.Combine(RepoRoot(), "samples"));

    [Fact]
    public async Task Finds_every_NUnit_method_in_the_samples()
    {
        var events = await HelperProcess.Open(Samples);

        Assert.Equal(["project", "loaded"], events.Select(e => e.Kind));
        Assert.Equal("NUnit.Sample", events[0].Project!.Name);
        Assert.Equal(ExpectedMethods(), Methods(events[0].Project!));
    }

    [Theory]
    [InlineData("no solution", "A,B")]
    [InlineData("one solution", "A", "One.slnx")]
    [InlineData("one old solution", "A", "One.sln")]
    [InlineData("two solutions", "A,B", "One.slnx", "Two.slnx")]
    public async Task Loads_the_projects_of_a_single_solution_or_else_all(string _, string expected, params string[] solutions)
    {
        using var folder = new TestFolder();
        folder.AddProject("A", "class ATests { [Test] public void Works() { } }");
        folder.AddProject("B", "class BTests { [Test] public void Works() { } }");
        foreach (var solution in solutions)
        {
            folder.Write(solution, "<Solution><Project Path=\"A\\A.csproj\" /></Solution>");
        }

        var events = await HelperProcess.Open(folder.Path);

        Assert.Equal(expected.Split(','), events.Where(e => e.Project is not null).Select(e => e.Project!.Name).Order());
    }

    [Fact]
    public async Task Reads_classes_of_a_project_that_was_never_restored_or_built()
    {
        using var folder = new TestFolder();
        folder.AddProject("A", """
            namespace Shop;
            public abstract class Rules { [Test] public void Inherited() { } }
            public partial class Orders : Rules { [TestCase(1)] [TestCase(2)] public void Own(int x) { } }
            public partial class Orders { [TestCaseSource("X")] public void Second(int x) { } public void Helper() { } }
            public class Outer { public class Inner { [Fast] public void Custom() { } } }
            public class NoTests { }
            public interface ITestBuilder { }
            public class FastAttribute : System.Attribute, ITestBuilder { }
            """);

        var events = await HelperProcess.Open(folder.Path);

        Assert.Equal(
            ["Shop.Orders.Inherited", "Shop.Orders.Own", "Shop.Orders.Second", "Shop.Outer+Inner.Custom"],
            Methods(events[0].Project!));
        Assert.Empty(Directory.GetFiles(folder.Path, "A.dll", SearchOption.AllDirectories));
    }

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

    private static IEnumerable<string> Methods(TestProject project) => project.Classes
        .SelectMany(c => c.Methods.Select(method => $"{c.Namespace}.{c.Name}.{method}"))
        .Order(StringComparer.Ordinal);

    private static List<string> ExpectedMethods()
    {
        using var json = JsonDocument.Parse(File.ReadAllText(Path.Combine(Samples, "expected-tests.json")));
        return json.RootElement.EnumerateArray()
            .Where(test => test.GetProperty("project").GetString() == "NUnit.Sample")
            .Select(test => $"{test.GetProperty("class").GetString()!.Split('(')[0]}.{test.GetProperty("method")}")
            .Distinct()
            .Order(StringComparer.Ordinal)
            .ToList();
    }

    private static string RepoRoot([System.Runtime.CompilerServices.CallerFilePath] string path = "") =>
        Path.Combine(Path.GetDirectoryName(path)!, "..", "..");
}
