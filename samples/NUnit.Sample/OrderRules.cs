using NUnit.Framework;

namespace Shop.Orders;

public abstract class OrderRules
{
    protected abstract int MaximumItems { get; }

    [Test]
    public void Accepts_one_item()
    {
        Assert.That(MaximumItems, Is.GreaterThanOrEqualTo(1));
    }

    [TestCase(10)]
    [TestCase(100)]
    public void Accepts_items(int items)
    {
        Assert.That(items, Is.LessThanOrEqualTo(MaximumItems));
    }
}
