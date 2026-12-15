using Microsoft.VisualStudio.TestPlatform.ObjectModel;

namespace Casetree.Helper;

/// <summary>Reads the fixture, class and method of a test from what NUnit's VSTest adapter reports.</summary>
internal static class NUnitNames
{
    public static EngineTest Read(TestCase test, SourceMethods source)
    {
        // Older adapters do not have these properties. They give a name, "fixture.test", and a line inside the method.
        if (Text(test, "NUnit.FixtureName") is { } fixture && Text(test, "NUnit.MethodName") is { } method)
        {
            return new EngineTest(fixture, Text(test, "NUnit.ClassName"), method);
        }

        var name = test.FullyQualifiedName;
        var start = name.EndsWith($".{test.DisplayName}", StringComparison.Ordinal)
            ? name.Length - test.DisplayName.Length - 1
            : Math.Max(0, name.LastIndexOf('.'));
        var declared = source.At(test.CodeFilePath, test.LineNumber);
        return new EngineTest(name[..start], declared?.ClassName, declared?.Method ?? test.DisplayName.Split('(', '<')[0]);
    }

    private static string? Text(TestCase test, string id) =>
        test.Properties.FirstOrDefault(property => property.Id == id) is { } property
            ? test.GetPropertyValue(property) as string
            : null;
}
