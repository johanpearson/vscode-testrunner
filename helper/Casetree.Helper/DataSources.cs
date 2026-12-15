using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Casetree.Helper;

/// <summary>The members that TestCaseSource and TestFixtureSource name, and the cases written out in them.</summary>
internal static class DataSources
{
    // NUnit looks the name up in the fixture, also for a test method that the fixture inherits.
    public static IEnumerable<ISymbol> Of(ISymbol test, INamedTypeSymbol fixture) => test.GetAttributes()
        .Where(attribute => attribute.AttributeClass is
        {
            Name: "TestCaseSourceAttribute" or "TestFixtureSourceAttribute",
            TypeKind: not TypeKind.Error,
        })
        .Select(attribute => Source(attribute, fixture))
        .OfType<ISymbol>();

    // A case has a place only when its SetName text appears once in the data source and not in a loop, so it is never a guess.
    public static IEnumerable<(Case Case, Location Place)> Cases(ISymbol source)
    {
        var calls = source.DeclaringSyntaxReferences
            .SelectMany(reference => reference.GetSyntax().DescendantNodes().OfType<InvocationExpressionSyntax>())
            .Where(call => call.Expression is MemberAccessExpressionSyntax { Name.Identifier.ValueText: "SetName" })
            .Select(call => (Call: call, Name: Text(call)))
            .ToList();
        // A name from a variable or a placeholder could equal any other name.
        return calls.Any(found => found.Name is null || found.Name.Contains('{'))
            ? []
            : calls.GroupBy(found => found.Name!, found => found.Call)
                .Where(same => same.Count() == 1 && !InLoop(same.First()))
                .Select(same => (new Case(same.Key), same.First().GetLocation()));
    }

    // An overloaded name could mean either member, so it has no data source.
    private static ISymbol? Source(AttributeData attribute, INamedTypeSymbol fixture)
    {
        var values = attribute.ConstructorArguments.Where(argument => argument.Kind != TypedConstantKind.Array).Select(argument => argument.Value).ToList();
        var type = values.OfType<INamedTypeSymbol>().FirstOrDefault() ?? fixture;
        if (values.OfType<string>().FirstOrDefault() is not { } name)
        {
            return type;
        }

        return Members(type, name).Take(2).ToList() is [var only] ? only : null;
    }

    private static IEnumerable<ISymbol> Members(INamedTypeSymbol? type, string name) =>
        type is null ? [] : type.GetMembers(name).Concat(Members(type.BaseType, name));

    private static string? Text(InvocationExpressionSyntax call) =>
        call.ArgumentList.Arguments is [{ Expression: LiteralExpressionSyntax literal }] && literal.IsKind(SyntaxKind.StringLiteralExpression)
            ? literal.Token.ValueText
            : null;

    private static bool InLoop(SyntaxNode node) => node.Ancestors()
        .TakeWhile(ancestor => ancestor is not MemberDeclarationSyntax)
        .Any(ancestor => ancestor is ForStatementSyntax or ForEachStatementSyntax or WhileStatementSyntax or DoStatementSyntax
            or AnonymousFunctionExpressionSyntax or LocalFunctionStatementSyntax);
}
