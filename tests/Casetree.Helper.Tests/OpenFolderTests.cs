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
            public class Box { [Test] public void Works() { } }
            public class Box<T> { [Smoke] public void Works() { } }
            public class SmokeAttribute : TestAttribute { }
            public interface ITestBuilder { }
            public class FastAttribute : System.Attribute, ITestBuilder { }
            """);

        var events = await HelperProcess.Open(folder.Path);

        Assert.Equal(
            ["Shop.Box.Works", "Shop.Box<T>.Works", "Shop.Orders.Inherited", "Shop.Orders.Own", "Shop.Orders.Second", "Shop.Outer+Inner.Custom"],
            Methods(events[0].Project!));
        Assert.Empty(Directory.GetFiles(folder.Path, "A.dll", SearchOption.AllDirectories));
    }

    [Fact]
    public async Task Reads_the_tests_of_every_target_framework_once()
    {
        using var folder = new TestFolder();
        folder.AddProject("A", """
            class Tests
            {
                [Test] public void Always() { }
            #if NET9_0_OR_GREATER
                [Test] public void Only_new() { }
            #else
                [Test] public void Only_old() { }
            #endif
            }
            """, framework: "net8.0;net10.0");

        var events = await HelperProcess.Open(folder.Path);

        Assert.Equal(["project", "loaded"], events.Select(e => e.Kind));
        Assert.Equal([".Tests.Always", ".Tests.Only_new", ".Tests.Only_old"], Methods(events[0].Project!));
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
