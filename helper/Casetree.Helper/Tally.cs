namespace Casetree.Helper;

/// <summary>Combines the results of a case, or of a plain test, in every target framework.</summary>
internal sealed class Tally(FoundCase test, int cases)
{
    private readonly HashSet<TestStatus> seen = [];
    private int remaining = cases;
    private double duration;
    private Details? details;

    public bool Started => seen.Count > 0;

    public bool Incomplete => remaining > 0;

    /// <summary>Keeps the details of the first failure, or else of the latest result.</summary>
    public ResultEvent Add(TestStatus status, double milliseconds, Details? reported)
    {
        if (!seen.Contains(TestStatus.Failed))
        {
            details = reported;
        }

        seen.Add(status);
        duration += milliseconds;
        remaining--;
        return Result(remaining <= 0);
    }

    /// <param name="complete">Whether no more cases will run.</param>
    public ResultEvent Result(bool complete)
    {
        var status = Status(complete);
        return new(test.Method.Path, test.Method.ClassName, test.Method.Name, status, duration, test.Case, status == TestStatus.Running ? null : details);
    }

    private TestStatus Status(bool complete)
    {
        if (seen.Contains(TestStatus.Failed))
        {
            return TestStatus.Failed;
        }

        return !complete ? TestStatus.Running : seen.Contains(TestStatus.Passed) ? TestStatus.Passed : TestStatus.Skipped;
    }
}
