namespace Casetree.Helper;

/// <summary>Combines the results of a case, or of a plain test, in every target framework.</summary>
internal sealed class Tally(FoundCase test, int cases)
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
        new(test.Method.Path, test.Method.ClassName, test.Method.Name, Status(complete), duration, test.Case);

    private TestStatus Status(bool complete)
    {
        if (seen.Contains(TestStatus.Failed))
        {
            return TestStatus.Failed;
        }

        return !complete ? TestStatus.Running : seen.Contains(TestStatus.Passed) ? TestStatus.Passed : TestStatus.Skipped;
    }
}
