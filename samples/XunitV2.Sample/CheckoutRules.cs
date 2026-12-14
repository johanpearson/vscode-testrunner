using Xunit;

namespace Shop.Checkout;

public abstract class CheckoutRules
{
    protected abstract int MaximumItems { get; }

    [Fact]
    public void Accepts_one_item()
    {
        Assert.InRange(1, 0, MaximumItems);
    }

    [Theory]
    [InlineData(10)]
    [InlineData(100)]
    public void Accepts_items(int items)
    {
        Assert.InRange(items, 0, MaximumItems);
    }
}
