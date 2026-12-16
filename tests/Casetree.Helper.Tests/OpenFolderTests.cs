namespace Casetree.Helper.Tests;

// The run tests build the samples, which this class reads.
[Collection(nameof(Runs))]
public sealed class OpenFolderTests
{
    [Fact]
    public async Task Finds_every_NUnit_method_in_the_samples()
    {
        var events = await HelperProcess.Open(Samples.Path);

        Assert.Equal(["project", "loaded"], events.Select(e => e.Kind));
        Assert.Equal("NUnit.Sample", events[0].Project!.Name);
        Assert.Equal(Samples.NUnit().Select(test => test.Id).Distinct().Order(StringComparer.Ordinal), Methods(events[0].Project!));
    }

    [Fact]
    public async Task Locates_classes_methods_and_inline_cases_in_the_samples_also_when_inherited()
    {
        var events = await HelperProcess.Open(Samples.Path);

        // A method whose cases all open the same line has that line itself. The others are inline cases that open their attributes.
        var expected = Samples.NUnit()
            .GroupBy(test => test.Id)
            .SelectMany(cases => cases.Select(test => test.Line).Distinct().Count() == 1
                ? [(cases.Key, Test: cases.First())]
                : cases.Select(test => ($"{cases.Key} {test.Name}", Test: test)))
            .DistinctBy(test => test.Item1)
            .ToDictionary(test => test.Item1, test => $"{test.Test.File}:{test.Test.Line}");
        expected["Shop.Orders.WebOrderTests"] = "InheritedTests.cs:10";
        var located = Located(events[0], dataSource: false);
        Assert.Equal(expected, expected.Keys.ToDictionary(name => name, name => located.GetValueOrDefault(name, "not found")));
    }

    [Fact]
    public async Task Locates_data_sources_and_the_cases_written_out_in_them_in_the_samples()
    {
        var events = await HelperProcess.Open(Samples.Path);

        // "No discount" appears twice and FreeShipping yields from a loop, so those cases have no place of their own.
        Assert.Equal(
            new Dictionary<string, string>
            {
                ["Shop.Pricing.CurrencyTests"] = "CurrencyTests.cs:8",
                ["Shop.Pricing.PriceTests.Currency_has_three_letters"] = "SharedCases.cs:5",
                ["Shop.Pricing.PriceTests.Discount_is_applied"] = "PriceTests.cs:9",
                ["Shop.Pricing.PriceTests.Discount_is_applied 10% off orders over 500"] = "PriceTests.cs:11",
                ["Shop.Pricing.PriceTests.Discount_is_applied v2.1 rounding (legacy)"] = "PriceTests.cs:12",
                ["Shop.Pricing.PriceTests.Discount_is_applied customer says \"half price\""] = "PriceTests.cs:13",
                ["Shop.Pricing.PriceTests.Ships_for_free"] = "PriceTests.cs:18",
                ["Shop.Pricing.PriceTests.Vat_is_a_quarter"] = "PriceTests.cs:7",
            },
            Located(events[0], dataSource: true));
    }

    private static Dictionary<string, string> Located(HelperEvent project, bool dataSource) => project.Locations!
        .Where(location => location.DataSource == dataSource)
        .ToDictionary(Name, location => $"{Path.GetFileName(location.File)}:{location.Line + 1}");

    private static string Name(TestLocation location) => (location.Method, location.Case) switch
    {
        (null, _) => location.ClassName,
        (var method, null) => $"{location.ClassName}.{method}",
        (var method, var test) => $"{location.ClassName}.{method} {test.Name}",
    };

    [Fact]
    public async Task Reads_inline_cases_with_the_names_NUnit_gives_them()
    {
        var events = await HelperProcess.Open(Samples.Path);

        // Only inline cases open lines of their own.
        var expected = Samples.NUnit()
            .GroupBy(test => test.Id)
            .Where(cases => cases.Select(test => test.Line).Distinct().Count() > 1)
            .SelectMany(cases => cases.Select(test => $"{test.Id} |{test.Name}#1"))
            .Distinct()
            .Order(StringComparer.Ordinal);
        Assert.Equal(expected, events[0].Project!.Cases());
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
    public async Task Gives_each_class_and_method_the_lines_of_every_declaration_with_its_attributes()
    {
        using var folder = new TestFolder();
        folder.AddProject("A", """
            namespace Shop;
            public abstract class Rules
            {
                [Test]
                public void Inherited() { }
            }
            public partial class Orders : Rules
            {
                [TestCase(1)]
                [TestCase(2)]
                public void Own(int x)
                {
                }
            }
            public partial class Orders { [Test] public void Second() { } }
            public class Outer { public class Inner { [Test] public void Nested() { } } }
            """);

        var events = await HelperProcess.Open(folder.Path);

        Assert.Equal(
            [
                "Shop.Orders 7-14 15-15",
                "Shop.Orders.Inherited 4-5",
                "Shop.Orders.Own 9-13",
                "Shop.Orders.Second 15-15",
                "Shop.Outer+Inner 16-16",
                "Shop.Outer+Inner.Nested 16-16",
            ],
            events[0].Locations!
                .Select(location => string.Join(' ', [Name(location), .. (location.Extents ?? []).Select(extent => $"{extent.Start.Line + 1}-{extent.End.Line + 1}")]))
                .Order(StringComparer.Ordinal));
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
        .SelectMany(c => c.Methods.Select(method => $"{c.Namespace}.{c.Name}.{method.Name}"))
        .Order(StringComparer.Ordinal);
}
