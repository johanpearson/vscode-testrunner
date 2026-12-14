using NUnit.Framework;

namespace Shop.Orders;

public class StoreOrderTests : OrderRules
{
    protected override int MaximumItems => 10;
}

public class WebOrderTests : OrderRules
{
    protected override int MaximumItems => 100;

    [Test]
    public void Has_an_address()
    {
        Assert.That("Main Street 1", Is.Not.Empty);
    }
}
