using System.Collections;
using Xunit;

namespace Shop.Carts;

public class CartTests
{
    public static TheoryData<int, int> Quantities => new() { { 1, 10 }, { 3, 30 } };

    // Only xUnit v3 can name a single case from a data source.
    public static IEnumerable<TheoryDataRow<int>> Discounts =>
    [
        new(10) { TestDisplayName = "10% off" },
        new(25) { TestDisplayName = "v2.1 discount (\"legacy\")" },
        new(50) { Skip = "Shows a skipped row" },
    ];

    public static TheoryData<Cart> Carts => [new Cart("empty", 0), new Cart("full", 99)];

    [Theory]
    [InlineData(1, 2, 3)]
    [InlineData(2, 2, 5)]
    [InlineData(0, 0, 0, Skip = "Shows a skipped case")]
    public void Adds_items(int first, int second, int total)
    {
        Assert.Equal(total, first + second);
    }

    [Theory]
    [InlineData("a.b", 3)]
    [InlineData("say \"hi\"", 8)]
    [InlineData("(x)", 3)]
    public void Counts_characters(string text, int length)
    {
        Assert.Equal(length, text.Length);
    }

    [Theory]
    [MemberData(nameof(Quantities))]
    public void Total_is_ten_per_item(int quantity, int total)
    {
        Assert.Equal(total, quantity * 10);
    }

    [Theory]
    [MemberData(nameof(Discounts))]
    public void Discount_is_at_most_half(int percent)
    {
        Assert.InRange(percent, 0, 50);
    }

    // xUnit cannot serialize Cart, so these cases are only known after a run.
    [Theory]
    [MemberData(nameof(Carts))]
    public void Cart_has_a_name(Cart cart)
    {
        Assert.NotEmpty(cart.Name);
    }

    [Theory]
    [ClassData(typeof(Currencies))]
    public void Currency_has_three_letters(string currency)
    {
        Assert.Equal(3, currency.Length);
    }

    [Fact(DisplayName = "An empty cart costs 0.00 (no \"fees\")")]
    public void Empty_cart_is_free()
    {
        Assert.Empty(Array.Empty<int>());
    }

    [Theory(DisplayName = "Accepts a known country")]
    [InlineData("SE")]
    [InlineData("NO")]
    public void Accepts_country(string country)
    {
        Assert.Equal(2, country.Length);
    }

    [Fact(Skip = "Shows a skipped test")]
    [Trait("Category", "Slow")]
    public void Loads_carts_from_the_bank()
    {
    }

    public sealed record Cart(string Name, int Items);

    private sealed class Currencies : IEnumerable<object[]>
    {
        public IEnumerator<object[]> GetEnumerator()
        {
            yield return ["SEK"];
            yield return ["EUR"];
        }

        IEnumerator IEnumerable.GetEnumerator() => GetEnumerator();
    }
}
