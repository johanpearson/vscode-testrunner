using System.Text.RegularExpressions;

namespace Samples.Tests;

public partial class ExpectedTestsTests
{
    public static TheoryData<string> Projects =>
        [.. Directory.GetDirectories(SamplesFolder.Path, "*.Sample").Select(folder => Path.GetFileName(folder))];

    [Theory]
    [MemberData(nameof(Projects))]
    public async Task Names_and_outcomes_match_what_the_framework_reports(string project)
    {
        var actual = await SampleRun.RunAsync(project, TestContext.Current.CancellationToken);

        var expected = ExpectedFor(project).Select(test => SampleRun.Describe(test.Class, test.Name, test.Outcome));
        Assert.Equal(expected.Order(StringComparer.Ordinal), actual.Order(StringComparer.Ordinal));
    }

    [Theory]
    [MemberData(nameof(Projects))]
    public void Lines_point_at_the_test_method_or_its_inline_case(string project)
    {
        Assert.All(ExpectedFor(project), test => Assert.True(PointsAtTest(test), test.ToString()));
    }

    [Theory]
    [MemberData(nameof(Projects))]
    public void Every_project_has_passing_failing_and_skipped_tests(string project)
    {
        Assert.Equal(["Failed", "NotExecuted", "Passed"], ExpectedFor(project).Select(test => test.Outcome).Distinct().Order());
    }

    private static IEnumerable<ExpectedTest> ExpectedFor(string project) =>
        ExpectedTest.All.Where(test => test.Project == project);

    // An inline case sits above its method, possibly with other attributes in between.
    private static bool PointsAtTest(ExpectedTest test)
    {
        var lines = File.ReadLines(Path.Combine(SamplesFolder.Path, test.Project, test.File))
            .Skip(test.Line - 1)
            .Select(line => line.Trim())
            .ToList();
        var method = IsInlineCase(lines[0], test.Name) ? lines.First(line => !line.StartsWith('[')) : lines[0];
        return method.Contains($" {test.Method}(", StringComparison.Ordinal);
    }

    // The name is either set in the attribute or ends with the attribute's arguments, as in "Adds(first: 1, second: 2)".
    private static bool IsInlineCase(string line, string name)
    {
        var arguments = name.Contains('(') ? name[(name.IndexOf('(') + 1)..^1] : name;
        return InlineAttribute().IsMatch(line)
            && WithoutSpaces(line).Contains(WithoutSpaces(ParameterName().Replace(arguments, "")), StringComparison.Ordinal);
    }

    private static string WithoutSpaces(string text) => text.Replace(" ", "", StringComparison.Ordinal);

    [GeneratedRegex(@"^\[(TestCase|InlineData)\(")]
    private static partial Regex InlineAttribute();

    [GeneratedRegex(@"\b\w+: ")]
    private static partial Regex ParameterName();
}
