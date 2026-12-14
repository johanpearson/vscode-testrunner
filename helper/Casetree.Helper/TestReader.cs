using Microsoft.CodeAnalysis;

namespace Casetree.Helper;

internal static class TestReader
{
    private static readonly HashSet<string> UnresolvedNames =
        ["Test", "TestAttribute", "TestCase", "TestCaseAttribute", "TestCaseSource", "TestCaseSourceAttribute"];

    // Code for one target framework can have tests that the others do not have.
    public static IReadOnlyList<TestClass> Read(IReadOnlyList<Compilation> compilations) =>
    [
        .. compilations
            .SelectMany(compilation => Classes(compilation.Assembly.GlobalNamespace))
            .Where(type => !type.IsAbstract)
            .GroupBy(type => (Namespace: Namespace(type), Name: Name(type)), Methods)
            .Select(test => new TestClass(test.Key.Namespace, test.Key.Name, [.. test.SelectMany(name => name).Distinct()]))
            .Where(test => test.Methods.Count > 0),
    ];

    private static IEnumerable<INamedTypeSymbol> Classes(INamespaceOrTypeSymbol container) => container.GetMembers()
        .OfType<INamespaceOrTypeSymbol>()
        .SelectMany(member => member is INamedTypeSymbol { TypeKind: TypeKind.Class } type
            ? Classes(type).Prepend(type)
            : Classes(member));

    private static IEnumerable<string> Methods(INamedTypeSymbol type) => type.GetMembers()
        .OfType<IMethodSymbol>()
        .Where(method => method.GetAttributes().Any(attribute => MarksTest(attribute.AttributeClass)))
        .Select(method => method.Name)
        .Concat(type.BaseType is { } inherited ? Methods(inherited) : []);

    // NUnit finds tests through these interfaces. Before a restore only the names of its attributes are known.
    private static bool MarksTest(INamedTypeSymbol? attribute) => attribute is not null
        && (attribute.AllInterfaces.Any(type => type.Name is "ITestBuilder" or "ISimpleTestBuilder")
            || (attribute is IErrorTypeSymbol unresolved && (UnresolvedNames.Contains(unresolved.Name)
                || unresolved.CandidateSymbols.OfType<INamedTypeSymbol>().Any(MarksTest)))
            || MarksTest(attribute.BaseType));

    private static string Namespace(INamedTypeSymbol type) =>
        type.ContainingNamespace.IsGlobalNamespace ? "" : type.ContainingNamespace.ToDisplayString();

    private static string Name(INamedTypeSymbol type)
    {
        var name = type.TypeParameters.IsEmpty ? type.Name : $"{type.Name}<{string.Join(", ", type.TypeParameters)}>";
        return type.ContainingType is null ? name : $"{Name(type.ContainingType)}+{name}";
    }
}
