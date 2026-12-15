using System.Text.RegularExpressions;

namespace Casetree.Helper.Tests;

[Collection(nameof(Runs))]
public sealed class RunTests
{
    [Fact]
    public async Task Reports_one_status_for_every_NUnit_method_in_the_samples()
    {
        using var helper = HelperProcess.Start();
        var project = (await helper.Load(Samples.Path))[0].Project!;

        var events = await helper.Run(project);

        Assert.Equal(Samples.NUnit().GroupBy(test => test.Id, test => test.Outcome).Select(Expected).Order(), events.Statuses());
        Assert.DoesNotContain(events, e => e.Kind == "runProblem");
    }

    [Fact]
    public async Task Logs_the_build_command_its_output_and_the_end_of_the_run()
    {
        using var helper = HelperProcess.Start();
        var project = (await helper.Load(Samples.Path))[0].Project!;

        await helper.Run(project);

        string[] expected = [@" build .*tests\.proj", @"NUnit\.Sample -> .*NUnit\.Sample\.dll", "Run finished"];
        Assert.All(expected, pattern => Assert.Contains(helper.Log, line => Regex.IsMatch(line, pattern)));
    }

    [Fact]
    public async Task Logs_the_projects_in_UTF8_and_the_end_of_a_run_that_built_nothing()
    {
        using var helper = HelperProcess.Start();
        await helper.Load(Samples.Path);

        await helper.Run(new TestProject("/räksmörgås 🦐.csproj", "räksmörgås 🦐", []));

        string[] expected = [@"Run started \d{4}-\d{2}-\d{2}", "Building 1 projects: /räksmörgås 🦐.csproj", "Run finished"];
        Assert.All(expected, pattern => Assert.Contains(helper.Log, line => Regex.IsMatch(line, pattern)));
    }

    [Fact]
    public async Task Lists_and_reports_every_case_of_the_samples_after_a_run()
    {
        using var helper = HelperProcess.Start();
        var project = (await helper.Load(Samples.Path))[0].Project!;

        var events = await helper.Run(project);

        // A plain test is one result named after its method. It has no cases. Repeated names are numbered in order.
        var expected = Samples.NUnit()
            .GroupBy(test => test.Id)
            .Where(cases => cases.Count() > 1 || cases.First().Name != cases.First().Method)
            .SelectMany(cases => cases.GroupBy(test => $"{test.Id} {test.Fixture}|{test.Name}"))
            .SelectMany(same => same.Select((test, index) => (Name: $"{same.Key}#{index + 1}", Status: Status(test.Outcome))))
            .OrderBy(test => test.Name, StringComparer.Ordinal)
            .ToList();
        Assert.Equal(expected.Select(test => test.Name), events.Projects().Last().Cases());
        Assert.Equal(expected.Select(test => $"{test.Name} {test.Status}"), events.CaseStatuses());
    }

    [Fact]
    public async Task Locates_the_inline_cases_of_every_fixture_after_a_run()
    {
        using var helper = HelperProcess.Start();
        var project = (await helper.Load(Samples.Path))[0].Project!;

        var events = await helper.Run(project);

        var expected = Samples.NUnit()
            .Where(test => test is { Fixture.Length: > 0, Method: "Has_fewer_decimals_than" })
            .Select(test => $"{test.Id} {test.Fixture}|{test.Name} {test.Line}")
            .Order(StringComparer.Ordinal);
        var located = events.Last(e => e.Kind == "project").Locations!
            .Where(location => location.Case?.Fixture is not null)
            .Select(location => $"{location.ClassName}.{location.Method} {location.Case!.Fixture}|{location.Case.Name} {location.Line + 1}")
            .Order(StringComparer.Ordinal);
        Assert.Equal(expected, located);
    }

    [Fact]
    public async Task Locates_data_sources_from_the_fixture_and_never_guesses_a_case()
    {
        using var folder = new TestFolder();
        folder.AddRunnableProject("A", """
            using System.Collections; using System.Collections.Generic; using System.Linq;
            namespace Shop;
            public abstract class Base { protected static object[] Inherited = [1]; [TestCaseSource("Derived")] public void From_derived(int x) { } }
            public class Numbers : IEnumerable { public IEnumerator GetEnumerator() { yield return 1; } }
            public class Cases : Base
            {
                private static object[] Derived = [1];
                private static IEnumerable<TestCaseData> Looped() { foreach (var x in new[] { 1, 2 }) yield return new TestCaseData(x).SetName("loop"); }
                private static IEnumerable<TestCaseData> Mapped() => new[] { 1 }.Select(x => new TestCaseData(x).SetName("mapped"));
                private static IEnumerable<TestCaseData> Local() { TestCaseData Make(int i) => new TestCaseData(i).SetName("made"); foreach (var i in new[] { 1, 2 }) yield return Make(i); }
                private static IEnumerable<TestCaseData> Mixed() { var name = "fixed"; yield return new TestCaseData(1).SetName("fixed"); yield return new TestCaseData(2).SetName(name); }
                private static IEnumerable<TestCaseData> Twice() { yield return new TestCaseData(1).SetName("one"); }
                private static IEnumerable<TestCaseData> Twice(int n) { yield return new TestCaseData(n).SetName("n"); }
                [TestCaseSource(nameof(Inherited))] public void From_base(int x) { }
                [TestCaseSource(typeof(Numbers))] public void From_type(int x) { }
                [TestCaseSource(nameof(Looped))] public void From_loop(int x) { }
                [TestCaseSource(nameof(Mapped))] public void From_lambda(int x) { }
                [TestCaseSource(nameof(Local))] public void From_local_function(int x) { }
                [TestCaseSource(nameof(Mixed))] public void From_mixed(int x) { }
                [TestCaseSource(nameof(Twice), new object[] { 2 })] public void From_overload(int x) { }
            }
            [TestFixtureSource(nameof(Fixtures))]
            public class Fixed(int f)
            {
                private static object[] Fixtures = [1, 2];
                private static IEnumerable<TestCaseData> Named() { yield return new TestCaseData(3).SetName("three"); }
                [TestCaseSource(nameof(Named))] public void Uses(int x) { }
            }
            """);

        // The first run restores the project. Only then are the arguments of its attributes known.
        await folder.Run();
        using var helper = HelperProcess.Start();
        var events = await helper.Run((await helper.Load(folder.Path)).Projects());

        // A case of a fixture gets the place of the case with its name that was read from source.
        // An overloaded source, or one with a name that is not plain text, gives no place that could be wrong.
        Assert.Equal(
            [
                "Shop.Cases.From_base A.cs:4",
                "Shop.Cases.From_derived A.cs:8",
                "Shop.Cases.From_lambda A.cs:10",
                "Shop.Cases.From_local_function A.cs:11",
                "Shop.Cases.From_loop A.cs:9",
                "Shop.Cases.From_mixed A.cs:12",
                "Shop.Cases.From_type A.cs:5",
                "Shop.Fixed A.cs:26",
                "Shop.Fixed.Uses (1)|three A.cs:27",
                "Shop.Fixed.Uses (2)|three A.cs:27",
                "Shop.Fixed.Uses A.cs:27",
                "Shop.Fixed.Uses |three A.cs:27",
            ],
            events.Last(e => e.Kind == "project").Locations!
                .Where(location => location.DataSource)
                .Select(location => $"{location.ClassName}{(location.Method is null ? "" : $".{location.Method}")}"
                    + $"{(location.Case is null ? "" : $" {location.Case.Fixture}|{location.Case.Name}")} {Path.GetFileName(location.File)}:{location.Line + 1}")
                .Order(StringComparer.Ordinal));
    }

    [Fact]
    public async Task Runs_one_case_alone_and_cases_with_the_same_name_together()
    {
        using var helper = HelperProcess.Start();
        var project = (await helper.Load(Samples.Path))[0].Project!;
        TestClass Only(string name, string method, Case test) =>
            project.Classes.Single(c => c.Name == name) with { Methods = [new TestMethod(method, [test])] };

        var events = await helper.Run(project with
        {
            Classes =
            [
                Only("PriceTests", "Adds_prices", new("Adds_prices(2,2,5)", null, null)),
                Only("PriceTests", "Discount_is_applied", new("No discount", null, 2)),
                Only("CurrencyTests", "Has_fewer_decimals_than", new("Has_fewer_decimals_than(1)", "(\"SEK\",2)", null)),
            ],
        });

        Assert.Equal(
            [
                "Shop.Pricing.CurrencyTests.Has_fewer_decimals_than (\"SEK\",2)|Has_fewer_decimals_than(1)#1 failed",
                "Shop.Pricing.PriceTests.Adds_prices |Adds_prices(2,2,5)#1 failed",
                "Shop.Pricing.PriceTests.Discount_is_applied |No discount#1 passed",
                "Shop.Pricing.PriceTests.Discount_is_applied |No discount#2 failed",
            ],
            events.CaseStatuses());
    }

    [Fact]
    public async Task Names_inline_cases_from_source_as_the_engine_does()
    {
        using var folder = new TestFolder();
        folder.AddRunnableProject("A", """
            public enum Color { Red, Green }
            class Tests
            {
                [TestCase(1, -2, 3L, 4u, 5UL, (short)6, (byte)7, (sbyte)-8, (ushort)9)]
                [TestCase(0, (byte)0, (byte)255, uint.MaxValue, short.MinValue, ulong.MaxValue, int.MinValue, 0L, (ushort)0)]
                [TestCase(double.MaxValue, double.NegativeInfinity, 1.0 / 3, 0.1f, float.MaxValue, double.Epsilon, 0.0, -0.0)]
                [TestCase(1.5, 2.0, -0.25, 1e20, 1.5f, 2f, double.NaN, float.PositiveInfinity)]
                [TestCase('a', '\'', '"', '\n', true, false, null)]
                [TestCase("", "a\tb\nc\\d'e\"f", "\0", "\u0001\r\a\b\f\v\u00e9\u0085\u2028", '\u0001', '\\')]
                [TestCase(Color.Green, typeof(string), int.MaxValue, long.MinValue)]
                public void Shows(params object?[] values) { }
                [TestCase(1, Description = "x", Category = "c", Ignore = "no")]
                [TestCase(2, TestName = "Named {m}")]
                [TestCase(4, TestName = "Named {m}")]
                [TestCase(3, TestName = "{c} {a} {0} {n} {M}")]
                public void Other(int value) { }
            }
            """);

        // Attributes have arguments only after a restore, so the source is read after the run.
        var engine = (await folder.Run()).Projects().Last().Cases();
        var source = (await HelperProcess.Open(folder.Path)).Projects().Single().Cases();

        Assert.Equal(engine, source);
    }

    [Theory]
    [InlineData("4.6.0")]
    [InlineData("6.4.0")]
    public async Task Finds_the_method_of_fixtures_and_cases_with_unusual_names(string adapter)
    {
        using var folder = new TestFolder();
        folder.AddRunnableProject("A", """
            namespace Shop
            {
                [TestFixture("a(b<c>,", TestName = "Pretty. name")]
                public class Renamed(string text)
                {
                    [Test] public void Plain() => Assert.That(text, Is.Not.Empty);
                    [TestCase(1, TestName = "Plain. (or not")]
                    public void Named(int number)
                    {
                        Assert.That(number, Is.Zero);
                    }
                }
                [TestFixture("x+y<z>(")] public class Arguments(string text) { [Test] public void Works() => Assert.That(text, Is.Not.Empty); }
                public class Box { [Test] public void Works() { } }
                [TestFixture(typeof(System.Collections.Generic.Dictionary<string, int[]>), typeof(int))]
                public class Box<T, U> { [Test] public void Works() => Assert.Fail(); }
                public class Outer<T>
                {
                    [TestFixture(typeof(int), typeof(string))]
                    public class Inner<U> { [TestCase(1)] public void Generic<V>(V value) => Assert.That(value, Is.EqualTo(1)); }
                }
                public class Base { protected virtual int Limit => 1; [Test] public void Inherited() => Assert.That(Limit, Is.EqualTo(1)); }
                public class Derived : Base { protected override int Limit => 2; }
            }
            public class NoNamespace { [Test] public void Works() { } }
            public class SameName
            {
                [TestCase(1, TestName = "Same")]
                public void Fails(int number) => Assert.That(number, Is.Zero);
                [TestCase(0, TestName = "Same")]
                public void Works(int number) => Assert.That(number, Is.Zero);
            }
            """, packages: TestFolder.Adapter(adapter));

        Assert.Equal(
            [
                "NoNamespace.Works passed",
                "SameName.Fails failed",
                "SameName.Works passed",
                "Shop.Arguments.Works passed",
                "Shop.Base.Inherited passed",
                "Shop.Box.Works passed",
                "Shop.Box<T, U>.Works failed",
                "Shop.Derived.Inherited failed",
                "Shop.Outer<T>+Inner<U>.Generic passed",
                "Shop.Renamed.Named failed",
                "Shop.Renamed.Plain passed",
            ],
            (await folder.Run()).Statuses());
    }

    [Fact]
    public async Task Runs_a_project_in_a_folder_with_letters_outside_ASCII()
    {
        using var folder = new TestFolder();
        folder.AddRunnableProject("Ünï/Prüfung", "class Tests { [Test] public void Works() { } }");

        Assert.Equal(["Tests.Works passed"], (await folder.Run()).Statuses());
    }

    [Fact]
    public async Task Combines_the_results_of_every_target_framework()
    {
        using var folder = new TestFolder();
        folder.AddRunnableProject("A", """
            class Tests
            {
                [Test] public void Fails_on_new() => Assert.That(Environment.Version.Major, Is.EqualTo(8));
                [Test] public void Fails_on_old() => Assert.That(Environment.Version.Major, Is.EqualTo(10));
                [Test] public void Waits() => System.Threading.Thread.Sleep(200);
            }
            """, "net8.0;net10.0");

        var events = await folder.Run();

        Assert.Equal(["Tests.Fails_on_new failed", "Tests.Fails_on_old failed", "Tests.Waits passed"], events.Statuses());
        Assert.InRange(events.Last(e => e.Method == "Waits").Duration, 400, 5000);
    }

    [Fact]
    public async Task Reports_the_details_of_each_result_over_every_target_framework()
    {
        using var folder = new TestFolder();
        folder.AddRunnableProject("A", """
            class Tests
            {
                [Test] public void Fails() { Console.WriteLine("out"); Console.Error.WriteLine("err"); Assert.That(1, Is.EqualTo(2)); }
                [Test] public void Throws() => throw new InvalidOperationException("boom");
                [Test] public void Fails_twice() => Assert.Multiple(() => { Assert.That(1, Is.EqualTo(2)); Assert.That(3, Is.EqualTo(4)); });
                [Test] public void Fails_on_old() => Fails_on(8);
                [Test] public void Fails_on_new() => Fails_on(10);
                [Test, Ignore("slow")] public void Skipped() { }
                [Test] public void Talks() => Console.Write(new string('a', 150_000) + "end");

                // The other framework passes later, whichever runs first.
                private static void Fails_on(int version)
                {
                    if (Environment.Version.Major != version) { System.Threading.Thread.Sleep(2000); return; }
                    Assert.Fail($"on {version}");
                }
            }
            """, "net8.0;net10.0");

        var details = (await folder.Run()).Where(e => e is { Kind: "result", Status: not "running" })
            .GroupBy(e => e.Method!)
            .ToDictionary(method => method.Key, method => method.Last().Details!);

        Assert.Multiple(
            () => Assert.Contains("Expected: 2", details["Fails"].Message),
            () => Assert.Equal(1, Regex.Count(details["Fails"].StackTrace!, @"Tests\.Fails\(\) in .*A\.cs:line \d+")),
            () => Assert.Equal(1, Regex.Count(details["Throws"].StackTrace!, @"Tests\.Throws\(\) in .*A\.cs:line \d+")),
            () => Assert.Equal(2, Regex.Count(details["Fails_twice"].StackTrace!, @"<Fails_twice>b__\w+\(\) in .*A\.cs:line \d+")),
            () => Assert.Equal("out", details["Fails"].Output!.Trim()),
            () => Assert.Equal("err", details["Fails"].Errors!.Trim()),
            () => Assert.Contains("on 8", details["Fails_on_old"].Message),
            () => Assert.Contains("on 10", details["Fails_on_new"].Message),
            () => Assert.Equal("slow", details["Skipped"].Message),
            () => Assert.Equal(["The first 50003 characters were cut.", new string('a', 99_997) + "end"], details["Talks"].Output!.Split('\n')));
    }

    [Fact]
    public async Task Runs_only_the_selected_methods()
    {
        using var helper = HelperProcess.Start();
        var project = (await helper.Load(Samples.Path))[0].Project!;
        var prices = project.Classes.Single(c => c.Name == "PriceTests") with { Methods = TestMethod.All("Adds_prices", "Price_is_positive") };

        var events = await helper.Run(project with { Classes = [prices] });

        Assert.Equal(["Shop.Pricing.PriceTests.Adds_prices failed", "Shop.Pricing.PriceTests.Price_is_positive passed"], events.Statuses());
    }

    [Fact]
    public async Task Runs_explicit_tests_only_when_they_are_selected_alone()
    {
        using var folder = new TestFolder();
        folder.AddRunnableProject("A", """
            class Tests
            {
                [TestCase(1)] [TestCase(2, Explicit = true)] public void Mixed(int x) => Assert.That(x, Is.Positive);
                [Test, Explicit] public void On_demand() { }
            }
            """);
        using var helper = HelperProcess.Start();
        var project = (await helper.Load(folder.Path)).Projects().Single();

        var all = await helper.Run(project);
        var alone = await helper.Run(project with { Classes = [project.Classes[0] with { Methods = TestMethod.All("On_demand") }] });

        Assert.Equal(["Tests.Mixed passed"], all.Statuses());
        Assert.Equal(["Tests.On_demand passed"], alone.Statuses());
    }

    // One failed case makes the method fail, and a method is only skipped when every case is.
    private static string Expected(IGrouping<string, string> method)
    {
        var status = method.Contains("Failed") ? "failed" : method.Contains("Passed") ? "passed" : "skipped";
        return $"{method.Key} {status}";
    }

    private static string Status(string outcome) => outcome == "NotExecuted" ? "skipped" : outcome.ToLowerInvariant();
}
