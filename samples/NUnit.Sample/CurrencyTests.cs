using NUnit.Framework;

namespace Shop.Pricing;

[TestFixtureSource(nameof(Fixtures))]
public class CurrencyTests(string currency, int decimals)
{
    private static readonly object[] Fixtures = [new object[] { "SEK", 2 }, new object[] { "JPY", 0 }];

    [Test]
    public void Code_is_upper_case()
    {
        Assert.That(currency, Is.EqualTo(currency.ToUpperInvariant()));
    }

    [TestCase(1)]
    [TestCase(3)]
    public void Has_fewer_decimals_than(int limit)
    {
        Assert.That(decimals, Is.LessThan(limit));
    }
}
