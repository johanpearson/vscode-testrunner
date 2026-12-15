using Microsoft.CodeAnalysis;

namespace Casetree.Helper;

internal sealed record LocatedClass(TestClass Class, IReadOnlyList<TestLocation> Locations);

internal static class TestReader
{
    private static readonly HashSet<string> UnresolvedNames =
        ["Test", "TestAttribute", "TestCase", "TestCaseAttribute", "TestCaseSource", "TestCaseSourceAttribute"];

    // Code for one target framework can have tests that the others do not have.
    public static IReadOnlyList<LocatedClass> Read(IReadOnlyList<Compilation> compilations) =>
    [
        .. compilations
            .SelectMany(compilation => Classes(compilation.Assembly.GlobalNamespace))
            .Where(type => !type.IsAbstract)
            .GroupBy(type => (Namespace: Namespace(type), Name: Name(type)))
            .Select(types => Locate(types.Key.Namespace, types.Key.Name, types))
            .Where(located => located.Class.Methods.Count > 0),
    ];

    // An inherited method is located in the class that declares it.
    private static LocatedClass Locate(string ns, string name, IEnumerable<INamedTypeSymbol> types)
    {
        var methods = types.SelectMany(Methods).DistinctBy(method => method.Name).ToList();
        var test = new TestClass(ns, name, [.. methods.Select(method => method.Name)]);
        return new LocatedClass(
            test,
            [.. LocationOf(test.FullName, null, types.First()), .. methods.SelectMany(method => LocationOf(test.FullName, method.Name, method))]);
    }

    private static IEnumerable<TestLocation> LocationOf(string className, string? method, ISymbol symbol) => symbol.Locations
        .Where(location => location.IsInSource)
        .Take(1)
        .Select(location => location.GetLineSpan())
        .Select(span => new TestLocation(className, method, span.Path, span.StartLinePosition.Line, span.StartLinePosition.Character));

    private static IEnumerable<INamedTypeSymbol> Classes(INamespaceOrTypeSymbol container) => container.GetMembers()
        .OfType<INamespaceOrTypeSymbol>()
        .SelectMany(member => member is INamedTypeSymbol { TypeKind: TypeKind.Class } type
            ? Classes(type).Prepend(type)
            : Classes(member));

    private static IEnumerable<IMethodSymbol> Methods(INamedTypeSymbol type) => type.GetMembers()
        .OfType<IMethodSymbol>()
        .Where(method => method.GetAttributes().Any(attribute => MarksTest(attribute.AttributeClass)))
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
