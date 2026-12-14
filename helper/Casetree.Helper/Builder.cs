using System.Diagnostics;
using System.Security;
using System.Text.RegularExpressions;

namespace Casetree.Helper;

internal sealed partial record BuildOutput(IReadOnlyList<string> Lines)
{
    /// <summary>Each error once, without the project at the end of the line.</summary>
    public IReadOnlyList<string> Errors { get; } =
        [.. Lines.Where(line => ErrorCode().IsMatch(line)).Select(line => ProjectSuffix().Replace(line.Trim(), "")).Distinct()];

    /// <summary>The build writes "Name -> path" when an assembly is ready, also when nothing had changed.</summary>
    public bool Built(string assembly) =>
        Lines.Any(line => line.EndsWith($" -> {assembly}", StringComparison.OrdinalIgnoreCase));

    [GeneratedRegex(@"(^|\W)error( \w+)?\s?:")]
    private static partial Regex ErrorCode();

    [GeneratedRegex(@" \[(\w:)?[\\/].+proj(::[^\]]*)?\]$")]
    private static partial Regex ProjectSuffix();
}

internal sealed class Builder(string folder)
{
    /// <summary>Builds the projects together, so that a project that fails does not stop the others.</summary>
    public async Task<BuildOutput> Build(IEnumerable<string> projects, CancellationToken stop)
    {
        var temporary = Directory.CreateTempSubdirectory("casetree-build-");
        try
        {
            var all = Path.Combine(temporary.FullName, "tests.proj");
            await File.WriteAllTextAsync(all, ProjectFile(projects), stop);
            return await Dotnet(["build", all, "--nologo", "--verbosity", "minimal", "-tl:off"], stop);
        }
        finally
        {
            temporary.Delete(recursive: true);
        }
    }

    private static string ProjectFile(IEnumerable<string> projects) => $"""
        <Project DefaultTargets="Build">
          <ItemGroup>
            {string.Concat(projects.Select(path => $"<Tests Include=\"{SecurityElement.Escape(path)}\" />"))}
          </ItemGroup>
          <Target Name="Restore">
            <MSBuild Projects="@(Tests)" Targets="Restore" BuildInParallel="true" ContinueOnError="ErrorAndContinue" />
          </Target>
          <Target Name="Build">
            <MSBuild Projects="@(Tests)" BuildInParallel="true" ContinueOnError="ErrorAndContinue" />
          </Target>
        </Project>
        """;

    private async Task<BuildOutput> Dotnet(string[] arguments, CancellationToken stop)
    {
        var start = new ProcessStartInfo(Environment.ProcessPath!, arguments)
        {
            // The folder decides which SDK is used, through global.json.
            WorkingDirectory = folder,
            CreateNoWindow = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
        };
        using var process = Process.Start(start)!;
        await using var stopping = stop.Register(() => process.Kill(entireProcessTree: true));
        var output = await Task.WhenAll(
            process.StandardOutput.ReadToEndAsync(stop),
            process.StandardError.ReadToEndAsync(stop));
        await process.WaitForExitAsync(stop);
        return new BuildOutput([.. string.Concat(output).Split('\n').Select(line => line.TrimEnd())]);
    }
}
