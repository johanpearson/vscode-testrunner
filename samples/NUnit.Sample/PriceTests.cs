using NUnit.Framework;

namespace Shop.Pricing;

public class PriceTests
{
    private static readonly object[] Vat = [new object[] { 100, 25 }, new object[] { 200, 50 }];

    private static IEnumerable<TestCaseData> Discounts()
    {
        yield return new TestCaseData(600, 540).SetName("10% off orders over 500");
        yield return new TestCaseData(501, 450).SetName("v2.1 rounding (legacy)");
        yield return new TestCaseData(1000, 900).SetName("customer says \"half price\"");
        yield return new TestCaseData(100, 100).SetName("No discount");
        yield return new TestCaseData(200, 200).SetName("No discount");
    }

    private static IEnumerable<TestCaseData> FreeShipping()
    {
        for (var total = 300; total <= 500; total += 100)
        {
            yield return new TestCaseData(total);
        }
    }

    [TestCase(1, 2, 3)]
    [TestCase(2, 2, 5)]
    [TestCase(-1, 1, 0)]
    public void Adds_prices(int first, int second, int total)
    {
        Assert.That(first + second, Is.EqualTo(total));
    }

    [TestCase("a.b", 3)]
    [TestCase("say \"hi\"", 8)]
    [TestCase("(x)", 3)]
    [TestCase("plain", 5, TestName = "Named inline. With a dot")]
    [TestCase("skipped", 0, Ignore = "Shows a skipped case")]
    public void Counts_characters(string text, int length)
    {
        Assert.That(text, Has.Length.EqualTo(length));
    }

    [TestCaseSource(nameof(Vat))]
    public void Vat_is_a_quarter(int price, int vat)
    {
        Assert.That(price / 4, Is.EqualTo(vat));
    }

    [TestCaseSource(nameof(Discounts))]
    public void Discount_is_applied(int total, int expected)
    {
        Assert.That(total > 500 ? total * 9 / 10 : total, Is.EqualTo(expected));
    }

    [TestCaseSource(nameof(FreeShipping))]
    public void Ships_for_free(int total)
    {
        Assert.That(total, Is.GreaterThanOrEqualTo(300));
    }

    [TestCaseSource(typeof(SharedCases), nameof(SharedCases.Currencies))]
    public void Currency_has_three_letters(string currency)
    {
        Assert.That(currency, Has.Length.EqualTo(3));
    }

    [Test]
    public void Price_is_positive()
    {
        Assert.That(1, Is.Positive);
    }

    [Test]
    [Category("Slow")]
    [Ignore("Shows a skipped test")]
    public void Loads_prices_from_the_bank()
    {
    }
}
