namespace Casetree.Helper;

/// <summary>Combines the results of all cases of a method, in every target framework.</summary>
internal sealed class Tally(TestMethod method, int cases)
{
    private readonly HashSet<TestStatus> seen = [];
    private int remaining = cases;
    private double duration;

    public bool Started => seen.Count > 0;

    public bool Incomplete => remaining > 0;

    public ResultEvent Add(TestStatus status, double milliseconds)
    {
        seen.Add(status);
        duration += milliseconds;
        remaining--;
        return Result(remaining <= 0);
    }

    /// <param name="complete">Whether no more cases will run.</param>
    public ResultEvent Result(bool complete) =>
        new(method.Path, method.ClassName, method.Name, Status(complete), duration);

    private TestStatus Status(bool complete)
    {
        if (seen.Contains(TestStatus.Failed))
        {
            return TestStatus.Failed;
        }

        return !complete ? TestStatus.Running : seen.Contains(TestStatus.Passed) ? TestStatus.Passed : TestStatus.Skipped;
    }
}
