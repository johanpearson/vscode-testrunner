namespace Casetree.Helper;

/// <summary>What a test engine tells about a test. The fixture can have arguments or a name of its own.</summary>
internal sealed record EngineTest(string Fixture, string? DeclaringClass, string Method);

internal sealed record MethodId(string Path, string ClassName, string Name);

/// <summary>Finds the method in the source that a test from the engine belongs to.</summary>
internal sealed class MethodMatcher(TestProject project)
{
    private readonly ILookup<string, TestClass> classes = project.Classes.ToLookup(test => Key(test.FullName));

    public MethodId? Find(EngineTest test)
    {
        // The declaring class of an inherited test is the base class, so it is only used when the fixture is unknown.
        var fixture = classes[Key(test.Fixture)].Concat(classes[Key(test.DeclaringClass ?? "")]).FirstOrDefault();
        return fixture is not null && fixture.Methods.Any(method => method.Name == test.Method)
            ? new MethodId(project.Path, fixture.FullName, test.Method)
            : null;
    }

    // The source says Box<T>, the engine says Box<Int32> or Box`1. All of them become Box`1.
    private static string Key(string className)
    {
        var name = className.Split('(')[0];
        var key = new System.Text.StringBuilder();
        var (depth, parameters) = (0, 0);
        foreach (var letter in name)
        {
            depth += letter == '<' ? 1 : 0;
            parameters += (letter, depth) is ('<', 1) or (',', 1) ? 1 : 0;
            if (depth == 0)
            {
                key.Append(letter);
            }

            if (letter == '>' && --depth == 0)
            {
                key.Append('`').Append(parameters);
                parameters = 0;
            }
        }

        return key.ToString();
    }
}
