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

    // An inherited method is located in the class that declares it. An inline case is located at its attribute.
    private static LocatedClass Locate(string ns, string name, IEnumerable<INamedTypeSymbol> types)
    {
        var methods = types.SelectMany(Methods).DistinctBy(method => method.Name)
            .Select(method => (Symbol: method, Cases: NUnitCases.Read(method)))
            .ToList();
        var test = new TestClass(ns, name, [.. methods.Select(method => new TestMethod(method.Symbol.Name, [.. method.Cases.Select(found => found.Case)]))]);
        return new LocatedClass(
            test,
            [
                .. WithExtents(LocationOf(test.FullName, null, null, types.First().Locations), types),
                .. methods.SelectMany(method => WithExtents(LocationOf(test.FullName, method.Symbol.Name, null, method.Symbol.Locations), [method.Symbol])),
                .. methods.SelectMany(method => method.Cases.SelectMany(found => LocationOf(
                    test.FullName,
                    method.Symbol.Name,
                    found.Case,
                    [.. found.Attribute.ApplicationSyntaxReference is { } syntax ? [syntax.GetSyntax().GetLocation()] : Array.Empty<Location>()]))),
                .. Sourced(test.FullName, null, types.First(), types.First()),
                .. methods.SelectMany(method => Sourced(test.FullName, method.Symbol.Name, method.Symbol, types.First())),
            ]);
    }

    // A fixture's data source has no cases of its own, because its fixtures are not cases.
    private static IEnumerable<TestLocation> Sourced(string className, string? method, ISymbol test, INamedTypeSymbol fixture) => DataSources.Of(test, fixture)
        .SelectMany(source => LocationOf(className, method, null, source.Locations).Concat(method is null
            ? []
            : DataSources.Cases(source).SelectMany(found => LocationOf(className, method, found.Case, [found.Place]))))
        .Select(location => location with { DataSource = true });

    private static IEnumerable<TestLocation> LocationOf(string className, string? method, Case? test, IEnumerable<Location> locations) => locations
        .Where(location => location.IsInSource)
        .Take(1)
        .Select(location => location.GetLineSpan())
        .Select(span => new TestLocation(className, method, span.Path, span.StartLinePosition.Line, span.StartLinePosition.Character, test));

    // Each target framework has its own symbol for the same declaration.
    private static IEnumerable<TestLocation> WithExtents(IEnumerable<TestLocation> locations, IEnumerable<ISymbol> symbols) => locations
        .Select(location => location with
        {
            Extents = [.. symbols
                .SelectMany(symbol => symbol.DeclaringSyntaxReferences)
                .Select(reference => reference.GetSyntax().GetLocation().GetLineSpan())
                .DistinctBy(span => (span.Path, span.StartLinePosition))
                .Select(span => new Extent(span.Path, PositionOf(span.StartLinePosition), PositionOf(span.EndLinePosition)))],
        });

    private static Position PositionOf(Microsoft.CodeAnalysis.Text.LinePosition position) => new(position.Line, position.Character);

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
