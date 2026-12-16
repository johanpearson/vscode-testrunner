using System.Text.RegularExpressions;
using System.Xml.Linq;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.MSBuild;

namespace Casetree.Helper;

// A project has one compilation and one assembly for each target framework.
internal sealed record LoadedProject(
    string Path,
    string Name,
    IReadOnlyList<Compilation> Compilations,
    IReadOnlyList<string> Assemblies);

internal static partial class ProjectLoader
{
    private static readonly HashSet<string> SkippedFolders =
        new(["bin", "obj", "node_modules"], StringComparer.OrdinalIgnoreCase);

    private static readonly StringComparison PathComparison =
        OperatingSystem.IsLinux() ? StringComparison.Ordinal : StringComparison.OrdinalIgnoreCase;

    // Links are skipped because they can lead back to a parent folder.
    private static readonly EnumerationOptions Readable = new()
    {
        IgnoreInaccessible = true,
        AttributesToSkip = FileAttributes.Hidden | FileAttributes.System | FileAttributes.ReparsePoint,
    };

    public static async IAsyncEnumerable<LoadedProject> Load(string folder, Action<string> onProblem)
    {
        // Debug, so that the debugger can step through the code. shortcut: always Debug, until #21 adds the configuration setting.
        using var workspace = MSBuildWorkspace.Create(new Dictionary<string, string> { ["Configuration"] = "Debug" });
        using var failures = workspace.RegisterWorkspaceFailedHandler(failure =>
        {
            if (failure.Diagnostic.Kind == WorkspaceDiagnosticKind.Failure)
            {
                onProblem(failure.Diagnostic.Message);
            }
        });

        foreach (var path in ProjectPaths(folder))
        {
            yield return await LoadProject(workspace, path, onProblem);
        }
    }

    private static async Task<LoadedProject> LoadProject(
        MSBuildWorkspace workspace,
        string path,
        Action<string> onProblem)
    {
        var name = Path.GetFileNameWithoutExtension(path);
        try
        {
            // A project that another project refers to is already loaded.
            if (!Loaded().Any())
            {
                await workspace.OpenProjectAsync(path);
            }

            var compilations = await Task.WhenAll(Loaded().Select(project => project.GetCompilationAsync()));
            var assemblies = Loaded().Select(project => project.OutputFilePath);
            return new LoadedProject(path, name, [.. compilations.OfType<Compilation>()], [.. assemblies.OfType<string>()]);
        }
        catch (Exception error)
        {
            // One project that cannot be loaded must not hide the tests of the others.
            onProblem($"{path}: {error.Message}");
            return new LoadedProject(path, name, [], []);
        }

        IEnumerable<Project> Loaded() => workspace.CurrentSolution.Projects
            .Where(project => string.Equals(project.FilePath, path, PathComparison));
    }

    private static IEnumerable<string> ProjectPaths(string folder)
    {
        var root = new DirectoryInfo(folder);
        var solutions = root.EnumerateFiles().Where(file => file.Extension is ".sln" or ".slnx").ToList();
        return solutions is [var solution]
            ? ProjectsIn(solution)
            : Files(root).Where(file => file.Extension == ".csproj").Select(file => file.FullName);
    }

    private static IEnumerable<string> ProjectsIn(FileInfo solution)
    {
        var paths = solution.Extension == ".slnx"
            ? XDocument.Load(solution.FullName).Descendants("Project").Select(project => (string?)project.Attribute("Path"))
            : QuotedProjectPath().Matches(File.ReadAllText(solution.FullName)).Select(match => match.Groups[1].Value);
        return paths.OfType<string>()
            .Where(path => path.EndsWith(".csproj", StringComparison.OrdinalIgnoreCase))
            .Select(path => path.Replace('\\', Path.DirectorySeparatorChar))
            .Select(path => Path.GetFullPath(Path.Combine(solution.DirectoryName!, path)))
            .Distinct();
    }

    private static IEnumerable<FileInfo> Files(DirectoryInfo folder) => folder.EnumerateFiles("*", Readable).Concat(
        folder.EnumerateDirectories("*", Readable)
            .Where(child => !SkippedFolders.Contains(child.Name) && !child.Name.StartsWith('.'))
            .SelectMany(Files));

    [GeneratedRegex("\"([^\"]+\\.csproj)\"")]
    private static partial Regex QuotedProjectPath();
}
