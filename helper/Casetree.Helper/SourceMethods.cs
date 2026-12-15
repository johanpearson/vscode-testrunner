using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Casetree.Helper;

internal sealed record SourceMethod(FileLinePositionSpan Lines, string ClassName, string Method);

/// <summary>Finds the method at a line in a source file. The files were just built, so the lines are correct.</summary>
internal sealed class SourceMethods
{
    private readonly Dictionary<string, List<SourceMethod>> files = [];

    public (string ClassName, string Method)? At(string? file, int line)
    {
        if (!File.Exists(file))
        {
            return null;
        }

        if (!files.TryGetValue(file, out var methods))
        {
            methods = files[file] = Read(file);
        }

        // The engine counts lines from one, Roslyn from zero.
        var found = methods.Where(method => line - 1 >= method.Lines.StartLinePosition.Line
            && line - 1 <= method.Lines.EndLinePosition.Line).ToList();
        // Several methods on one line cannot be told apart.
        return found is [var only] ? (only.ClassName, only.Method) : null;
    }

    private static List<SourceMethod> Read(string file)
    {
        var tree = CSharpSyntaxTree.ParseText(File.ReadAllText(file));
        return
        [
            .. tree.GetRoot().DescendantNodes().OfType<MethodDeclarationSyntax>()
                .Select(method => new SourceMethod(tree.GetLineSpan(method.Span), ClassName(method), method.Identifier.ValueText)),
        ];
    }

    private static string ClassName(MethodDeclarationSyntax method)
    {
        var types = method.Ancestors().OfType<TypeDeclarationSyntax>().Select(type => type.Identifier.ValueText + type.TypeParameterList);
        var namespaces = method.Ancestors().OfType<BaseNamespaceDeclarationSyntax>().Select(space => space.Name.ToString());
        return string.Join('.', namespaces.Reverse().Append(string.Join('+', types.Reverse())));
    }
}
