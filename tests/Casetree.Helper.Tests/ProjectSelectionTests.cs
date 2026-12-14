using System.Xml.Linq;

namespace Casetree.Helper.Tests;

public sealed class ProjectSelectionTests : IDisposable
{
    private const string OneTest = "class Tests { [Test] public void Works() { } }";
    private const string XmlSolution = """<Solution><!-- <Project Path="B/B.csproj" /> --><Project Path="A/A.csproj" /></Solution>""";
    private const string OldSolution = """
        Microsoft Visual Studio Solution File, Format Version 12.00
        Project("{9A19103F-16F7-4668-BE54-9A1E7A4F7556}") = "A", "A\A.csproj", "{11111111-1111-1111-1111-111111111111}"
        EndProject
        """;

    private readonly TestFolder folder = new();

    public void Dispose() => folder.Dispose();

    [Theory]
    [InlineData("A,B")]
    [InlineData("A", "One.slnx")]
    [InlineData("A", "One.sln")]
    [InlineData("A,B", "One.slnx", "Two.slnx")]
    [InlineData("A,B", "nested/One.slnx")]
    public async Task Loads_the_projects_of_a_single_top_level_solution_or_else_all(string expected, params string[] solutions)
    {
        folder.AddProject("A", OneTest);
        folder.AddProject("B", OneTest);
        foreach (var solution in solutions)
        {
            folder.Write(solution, solution.EndsWith('x') ? XmlSolution : OldSolution);
        }

        Assert.Equal(expected, await ProjectNames());
    }

    [Theory]
    [InlineData("räksmörgås 🦐")]
    [InlineData("R & D")]
    public async Task Loads_a_project_with_special_characters_in_its_path(string name)
    {
        folder.AddProject($"{name}/{name}", OneTest);
        folder.Write($"{name}/All.slnx", new XElement(
            "Solution", new XElement("Project", new XAttribute("Path", $"{name}/{name}.csproj"))).ToString());

        Assert.Equal(name, await ProjectNames(name));
    }

    [Fact]
    public async Task Loads_a_project_that_another_project_refers_to_with_other_casing()
    {
        Assert.SkipWhen(OperatingSystem.IsLinux(), "Paths are case-sensitive on Linux.");
        folder.AddProject("First", OneTest, items: """<ProjectReference Include="../second/second.csproj" />""");
        folder.AddProject("Second", OneTest);

        Assert.Equal("First,Second", await ProjectNames());
    }

    [Fact]
    public async Task Survives_a_folder_link_that_points_to_its_parent()
    {
        folder.AddProject("A", OneTest);
        folder.LinkToSelf("A/loop");

        Assert.Equal("A", await ProjectNames());
    }

    private async Task<string> ProjectNames(string subfolder = "")
    {
        var events = await HelperProcess.Open(Path.Combine(folder.Path, subfolder));
        Assert.DoesNotContain(events, e => e.Kind == "problem");
        return string.Join(',', events.Where(e => e.Project is not null).Select(e => e.Project!.Name).Order());
    }
}
