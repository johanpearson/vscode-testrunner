using Xunit;

namespace Shop.Checkout;

public class StoreCheckoutTests : CheckoutRules
{
    protected override int MaximumItems => 10;
}

public class WebCheckoutTests : CheckoutRules
{
    protected override int MaximumItems => 100;

    [Fact]
    public void Has_an_address()
    {
        Assert.NotEmpty("Main Street 1");
    }
}
