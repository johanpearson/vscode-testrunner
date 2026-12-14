using System.Diagnostics;
using System.Xml.Linq;

namespace Samples.Tests;

/// <summary>Runs a sample project with dotnet test and reads what the framework reported.</summary>
internal static class SampleRun
{
    private static readonly XNamespace Trx = "http://microsoft.com/schemas/VisualStudio/TeamTest/2010";

    public static async Task<IEnumerable<string>> Results(string project, CancellationToken cancel)
    {
        var folder = Directory.CreateTempSubdirectory("casetree-samples-");
        try
        {
            var output = await DotnetTest(project, folder.FullName, cancel);
            var report = Path.Combine(folder.FullName, "results.trx");
            Assert.True(File.Exists(report), output);
            return Read(XDocument.Load(report));
        }
        finally
        {
            folder.Delete(recursive: true);
        }
    }

    // The exit code is ignored because the samples contain failing tests on purpose.
    private static async Task<string> DotnetTest(string project, string folder, CancellationToken cancel)
    {
        var start = new ProcessStartInfo("dotnet") { RedirectStandardOutput = true };
        string[] arguments =
        [
            "test",
            Path.Combine(Repo.Samples, project, project + ".csproj"),
            "--logger", "trx;LogFileName=results.trx",
            "--results-directory", folder,
        ];
        foreach (var argument in arguments)
        {
            start.ArgumentList.Add(argument);
        }

        using var process = Process.Start(start)!;
        var output = await process.StandardOutput.ReadToEndAsync(cancel);
        await process.WaitForExitAsync(cancel);
        return output;
    }

    private static List<string> Read(XDocument report)
    {
        var classes = report.Descendants(Trx + "UnitTest").ToDictionary(
            test => (string)test.Attribute("id")!,
            test => (string)test.Element(Trx + "TestMethod")!.Attribute("className")!);
        return
        [
            .. report.Descendants(Trx + "UnitTestResult").Select(result => Describe(
                classes[(string)result.Attribute("testId")!],
                (string)result.Attribute("testName")!,
                (string)result.Attribute("outcome")!)),
        ];
    }

    public static string Describe(string @class, string name, string outcome) => $"{@class} | {name} | {outcome}";
}
