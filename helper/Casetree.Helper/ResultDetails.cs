using Microsoft.VisualStudio.TestPlatform.ObjectModel;

namespace Casetree.Helper;

/// <summary>Reads what a test reported, capped so that very long output cannot slow down the panel.</summary>
internal static class ResultDetails
{
    private const int Limit = 100_000;

    public static Details Of(TestResult result) => new(
        Start(result.ErrorMessage),
        Start(StackTraceOnce(result)),
        End(Messages(result, TestResultMessage.StandardOutCategory)),
        End(Messages(result, TestResultMessage.StandardErrorCategory)),
        End(Messages(result, TestResultMessage.AdditionalInfoCategory)));

    private static string? Messages(TestResult result, string category) =>
        string.Concat(result.Messages.Where(message => message.Category == category).Select(message => message.Text)) is { Length: > 0 } text
            ? text
            : null;

    // NUnit's adapter adds each assertion's trace as "1) ...", which repeats the test's own trace when it has one.
    private static string? StackTraceOnce(TestResult result) =>
        result.ErrorStackTrace?.Split("\n1) ") is [var own, var numbered] && numbered.TrimEnd() == own.TrimEnd()
            ? numbered
            : result.ErrorStackTrace;

    private static string? Start(string? text) =>
        text is { Length: > Limit } ? $"{text[..Limit]}\nThe last {text.Length - Limit} characters were cut." : text;

    // The end of the output is kept, because that is usually where a test failed.
    private static string? End(string? text) =>
        text is { Length: > Limit } ? $"The first {text.Length - Limit} characters were cut.\n{text[^Limit..]}" : text;
}
