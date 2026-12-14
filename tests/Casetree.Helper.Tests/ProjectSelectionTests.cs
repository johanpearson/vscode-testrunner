namespace Casetree.Helper.Tests;

public sealed class ProjectSelectionTests
{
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
}
