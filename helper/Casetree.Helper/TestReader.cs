using Microsoft.CodeAnalysis;

namespace Casetree.Helper;

internal static class TestReader
{
    private static readonly HashSet<string> UnresolvedNames =
        ["Test", "TestAttribute", "TestCase", "TestCaseAttribute", "TestCaseSource", "TestCaseSourceAttribute"];

    public static IReadOnlyList<TestClass> Read(Compilation compilation) =>
    [
        .. Classes(compilation.Assembly.GlobalNamespace)
            .Where(type => !type.IsAbstract)
            .Select(type => new TestClass(Namespace(type), Name(type), [.. Methods(type).Distinct()]))
            .Where(test => test.Methods.Count > 0),
    ];

    private static IEnumerable<INamedTypeSymbol> Classes(INamespaceOrTypeSymbol container) => container.GetMembers()
        .OfType<INamespaceOrTypeSymbol>()
        .SelectMany(member => member is INamedTypeSymbol { TypeKind: TypeKind.Class } type
            ? Classes(type).Prepend(type)
            : Classes(member));

    private static IEnumerable<string> Methods(INamedTypeSymbol type)
    {
        for (var current = type; current is not null; current = current.BaseType)
        {
            foreach (var method in current.GetMembers().OfType<IMethodSymbol>())
            {
                if (method.GetAttributes().Any(attribute => MarksTest(attribute.AttributeClass)))
                {
                    yield return method.Name;
                }
            }
        }
    }

    // NUnit finds tests through these interfaces. Before a restore only the attribute's written name is known.
    private static bool MarksTest(INamedTypeSymbol? attribute) => attribute is not null
        && (attribute.TypeKind == TypeKind.Error
            ? UnresolvedNames.Contains(attribute.Name)
            : attribute.AllInterfaces.Any(type => type.Name is "ITestBuilder" or "ISimpleTestBuilder"));

    private static string Namespace(INamedTypeSymbol type) =>
        type.ContainingNamespace.IsGlobalNamespace ? "" : type.ContainingNamespace.ToDisplayString();

    private static string Name(INamedTypeSymbol type) =>
        type.ContainingType is null ? type.Name : $"{Name(type.ContainingType)}+{type.Name}";
}
