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
        var prices = project.Classes.Single(c => c.Name == "PriceTests") with { Methods = ["Adds_prices", "Discount_is_applied"] };

        var events = await helper.Run(project with { Classes = [prices] });

        Assert.Equal(["Shop.Pricing.PriceTests.Adds_prices failed", "Shop.Pricing.PriceTests.Discount_is_applied failed"], events.Statuses());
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
        var alone = await helper.Run(project with { Classes = [project.Classes[0] with { Methods = ["On_demand"] }] });

        Assert.Equal(["Tests.Mixed passed"], all.Statuses());
        Assert.Equal(["Tests.On_demand passed"], alone.Statuses());
    }

    // One failed case makes the method fail, and a method is only skipped when every case is.
    private static string Expected(IGrouping<string, string> method)
    {
        var status = method.Contains("Failed") ? "failed" : method.Contains("Passed") ? "passed" : "skipped";
        return $"{method.Key} {status}";
    }
}
