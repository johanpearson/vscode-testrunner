using System.Collections.Immutable;
using System.Globalization;
using System.Text.RegularExpressions;
using Microsoft.CodeAnalysis;

namespace Casetree.Helper;

/// <summary>The inline cases of a method, named the way NUnit names them. A test compares them with NUnit's own names.</summary>
internal static partial class NUnitCases
{
    private static readonly SymbolDisplayFormat FullTypeName =
        new(typeQualificationStyle: SymbolDisplayTypeQualificationStyle.NameAndContainingTypesAndNamespaces);

    // NUnit names these values of a number type, such as int.MaxValue.
    private static readonly string[] NamedValues = ["MaxValue", "MinValue", "NaN", "PositiveInfinity", "NegativeInfinity"];

    private static readonly Dictionary<Type, (string Keyword, string Suffix)> Numbers = new()
    {
        [typeof(int)] = ("int", ""),
        [typeof(uint)] = ("uint", ""),
        [typeof(long)] = ("long", "L"),
        [typeof(ulong)] = ("ulong", "UL"),
        [typeof(short)] = ("short", ""),
        [typeof(ushort)] = ("ushort", ""),
        [typeof(byte)] = ("byte", ""),
        [typeof(sbyte)] = ("sbyte", ""),
        [typeof(double)] = ("double", "d"),
        [typeof(float)] = ("float", "f"),
    };

    private static readonly Dictionary<char, string> Escapes = new()
    {
        ['\\'] = @"\\",
        ['\0'] = @"\0",
        ['\a'] = @"\a",
        ['\b'] = @"\b",
        ['\f'] = @"\f",
        ['\n'] = @"\n",
        ['\r'] = @"\r",
        ['\t'] = @"\t",
        ['\v'] = @"\v",
        [(char)0x85] = @"\x0085",
        [(char)0x2028] = @"\x2028",
        [(char)0x2029] = @"\x2029",
    };

    // Before a restore an attribute has no arguments, so there are no cases. Repeated names are numbered as the engine does.
    public static IReadOnlyList<(Case Case, AttributeData Attribute)> Read(IMethodSymbol method)
    {
        Dictionary<string, int> seen = [];
        List<(Case, AttributeData)> cases = [];
        foreach (var attribute in method.GetAttributes()
            .Where(attribute => attribute.AttributeClass is { Name: "TestCaseAttribute", TypeKind: not TypeKind.Error }))
        {
            var name = Name(method, attribute);
            var occurrence = seen[name] = seen.GetValueOrDefault(name) + 1;
            cases.Add((new Case(name, Occurrence: occurrence == 1 ? null : occurrence), attribute));
        }

        return cases;
    }

    private static string Name(IMethodSymbol method, AttributeData attribute)
    {
        var arguments = Arguments(attribute).Select(Display).ToList();
        var list = $"({string.Join(',', arguments)})";
        if (attribute.NamedArguments.FirstOrDefault(argument => argument.Key == "TestName").Value.Value is not string name)
        {
            return method.Name + list;
        }

        // shortcut: only these placeholders are filled in, add others when someone uses them
        var type = method.ContainingType;
        var values = arguments.Select((argument, index) => (Key: Text(index), Value: argument)).ToDictionary();
        values["m"] = method.Name;
        values["M"] = $"{type.ToDisplayString(FullTypeName)}.{method.Name}";
        values["c"] = type.Name;
        values["n"] = type.ContainingNamespace.IsGlobalNamespace ? "" : type.ContainingNamespace.ToDisplayString();
        values["a"] = list;
        return Placeholder().Replace(name, match => values.GetValueOrDefault(match.Groups[1].Value, match.Value));
    }

    // TestCase(params object[]) gets one array. Its other constructors get one value each.
    private static ImmutableArray<TypedConstant> Arguments(AttributeData attribute) =>
        attribute.ConstructorArguments is [{ Kind: TypedConstantKind.Array } all]
        && attribute.AttributeConstructor?.Parameters is [{ IsParams: true }]
            ? all.Values
            : attribute.ConstructorArguments;

    private static string Display(TypedConstant argument) => argument switch
    {
        { Value: ITypeSymbol type } => type.ToDisplayString(FullTypeName),
        { Type: INamedTypeSymbol { TypeKind: TypeKind.Enum } type } => type.GetMembers().OfType<IFieldSymbol>()
            .FirstOrDefault(field => Equals(field.ConstantValue, argument.Value))?.Name ?? Value(argument.Value),
        _ => Value(argument.Value),
    };

    private static string Value(object? value) => value switch
    {
        null => "null",
        string text => $"\"{string.Concat(text.Select(letter => Escape(letter, '"')))}\"",
        char letter => $"'{Escape(letter, '\'')}'",
        _ when Numbers.TryGetValue(value.GetType(), out var number) => Number(value, number.Keyword, number.Suffix),
        _ => Text(value),
    };

    private static string Number(object value, string keyword, string suffix)
    {
        var named = NamedValues.FirstOrDefault(name => value.GetType().GetField(name)?.GetValue(null)?.Equals(value) == true);
        if (named is not null)
        {
            return $"{keyword}.{named}";
        }

        // A real number always has a decimal point, also as 1E+20.0d.
        if (value is not (double or float))
        {
            return Text(value) + suffix;
        }

        var text = ((IFormattable)value).ToString("R", CultureInfo.InvariantCulture);
        return text.Contains('.', StringComparison.Ordinal) ? text + suffix : $"{text}.0{suffix}";
    }

    private static string Text(object value) => Convert.ToString(value, CultureInfo.InvariantCulture) ?? "";

    private static string Escape(char letter, char quote) =>
        Escapes.TryGetValue(letter, out var escaped) ? escaped
        : letter == quote ? $@"\{quote}"
        : char.IsControl(letter) ? $@"\u{(int)letter:X4}"
        : letter.ToString();

    [GeneratedRegex(@"\{([mMcna]|\d)\}")]
    private static partial Regex Placeholder();
}
