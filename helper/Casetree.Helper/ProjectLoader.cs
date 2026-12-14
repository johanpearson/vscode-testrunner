using System.Runtime.CompilerServices;
using System.Text.RegularExpressions;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.MSBuild;

namespace Casetree.Helper;

internal sealed record LoadedProject(string Path, string Name, Compilation Compilation);

internal static partial class ProjectLoader
{
    private static readonly HashSet<string> SkippedFolders =
        new(["bin", "obj", "node_modules"], StringComparer.OrdinalIgnoreCase);

    public static async IAsyncEnumerable<LoadedProject> Load(
        string folder,
        Action<string> onProblem,
        [EnumeratorCancellation] CancellationToken cancel = default)
    {
        using var workspace = MSBuildWorkspace.Create();
        using var failures = workspace.RegisterWorkspaceFailedHandler(failure =>
        {
            if (failure.Diagnostic.Kind == WorkspaceDiagnosticKind.Failure)
            {
                onProblem(failure.Diagnostic.Message);
            }
        });

        foreach (var path in ProjectPaths(folder))
        {
            if (await Compile(workspace, path, onProblem, cancel) is { } compilation)
            {
                yield return new LoadedProject(path, Path.GetFileNameWithoutExtension(path), compilation);
            }
        }
    }

    private static async Task<Compilation?> Compile(
        MSBuildWorkspace workspace,
        string path,
        Action<string> onProblem,
        CancellationToken cancel)
    {
        try
        {
            // A project that another project refers to is already loaded.
            var project = workspace.CurrentSolution.Projects.FirstOrDefault(project => project.FilePath == path)
                ?? await workspace.OpenProjectAsync(path, cancellationToken: cancel);
            return await project.GetCompilationAsync(cancel);
        }
        catch (Exception error) when (error is not OperationCanceledException)
        {
            // One project that cannot be loaded must not hide the tests of the others.
            onProblem($"{path}: {error.Message}");
            return null;
        }
    }

    private static IEnumerable<string> ProjectPaths(string folder)
    {
        var files = Files(new DirectoryInfo(folder)).ToList();
        var solutions = files.Where(file => file.Extension is ".sln" or ".slnx").ToList();
        return solutions is [var solution]
            ? ProjectsIn(solution)
            : files.Where(file => file.Extension == ".csproj").Select(file => file.FullName);
    }

    private static IEnumerable<string> ProjectsIn(FileInfo solution) => ProjectPath()
        .Matches(File.ReadAllText(solution.FullName))
        .Select(match => match.Groups[1].Value.Replace('\\', Path.DirectorySeparatorChar))
        .Select(path => Path.GetFullPath(Path.Combine(solution.DirectoryName!, path)));

    private static IEnumerable<FileInfo> Files(DirectoryInfo folder) => folder.EnumerateFiles().Concat(
        folder.EnumerateDirectories()
            .Where(child => !SkippedFolders.Contains(child.Name) && !child.Name.StartsWith('.'))
            .SelectMany(Files));

    // Both solution formats write the path in quotes.
    [GeneratedRegex("\"([^\"]+\\.csproj)\"")]
    private static partial Regex ProjectPath();
}
