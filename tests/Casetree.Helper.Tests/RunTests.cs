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
