namespace Samples.Tests;

public class ExpectedTestsTests
{
    public static TheoryData<string> Projects => ["NUnit.Sample", "XunitV2.Sample", "XunitV3.Sample"];

    [Theory]
    [MemberData(nameof(Projects))]
    public async Task Names_and_outcomes_match_what_the_framework_reports(string project)
    {
        var actual = await SampleRun.Results(project, TestContext.Current.CancellationToken);

        var expected = Of(project).Select(test => SampleRun.Describe(test.Class, test.Name, test.Outcome));
        Assert.Equal(expected.Order(StringComparer.Ordinal), actual.Order(StringComparer.Ordinal));
    }

    [Theory]
    [MemberData(nameof(Projects))]
    public void Lines_point_at_the_test_method_or_its_inline_case(string project)
    {
        Assert.All(Of(project), test => Assert.True(PointsAtTest(test), test.ToString()));
    }

    [Theory]
    [MemberData(nameof(Projects))]
    public void Every_project_has_passing_failing_and_skipped_tests(string project)
    {
        Assert.Equal(["Failed", "NotExecuted", "Passed"], Of(project).Select(test => test.Outcome).Distinct().Order());
    }

    private static IEnumerable<ExpectedTest> Of(string project) =>
        ExpectedTest.All.Where(test => test.Project == project);

    // An inline case sits above its method, possibly with other attributes in between.
    private static bool PointsAtTest(ExpectedTest test)
    {
        var lines = File.ReadLines(Path.Combine(Repo.Samples, test.Project, test.File))
            .Skip(test.Line - 1)
            .Select(line => line.Trim())
            .ToList();
        var startsAtCase = lines[0].StartsWith("[TestCase(", StringComparison.Ordinal)
            || lines[0].StartsWith("[InlineData(", StringComparison.Ordinal);
        var method = startsAtCase ? lines.First(line => !line.StartsWith('[')) : lines[0];
        return method.Contains($" {test.Method}(", StringComparison.Ordinal);
    }
}
