using System.Collections.Concurrent;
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
            var log = Path.Combine(temporary.FullName, "build.log");
            await File.WriteAllTextAsync(all, ProjectFile(projects), stop);
            // The console uses the system's own encoding, which cannot show every path. The log file is UTF-8.
            var console = await Dotnet(
                ["build", all, "--no-restore", "--nologo", "--verbosity", "minimal", "-tl:off", $"-flp:LogFile={log};Encoding=UTF-8;Verbosity=minimal"],
                stop);
            // An error such as a missing SDK stops dotnet before the build starts, and only the console has it.
            return new BuildOutput(File.Exists(log) ? await File.ReadAllLinesAsync(log, stop) : console);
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
          <Target Name="Build">
            <!-- Each project is restored on its own, because a failed restore of all of them together builds none. -->
            <!-- Not in parallel, because two projects can refer to the same library and restore it at the same time. -->
            <!-- The session ID makes MSBuild read each project again after its restore, as "dotnet build" does. -->
            <MSBuild Projects="@(Tests)" Targets="Restore" ContinueOnError="ErrorAndContinue"
              Properties="MSBuildRestoreSessionId=$([System.Guid]::NewGuid())" />
            <!-- Debug, as the projects were loaded. -->
            <MSBuild Projects="@(Tests)" BuildInParallel="true" ContinueOnError="ErrorAndContinue" Properties="Configuration=Debug" />
          </Target>
        </Project>
        """;

    private async Task<string[]> Dotnet(string[] arguments, CancellationToken stop)
    {
        var start = new ProcessStartInfo(Environment.ProcessPath!, arguments)
        {
            // The folder decides which SDK is used, through global.json.
            WorkingDirectory = folder,
            CreateNoWindow = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
        };
        Log.Write($"{start.FileName} {string.Join(' ', arguments)}");
        using var process = Process.Start(start)!;
        await using var stopping = stop.Register(() => process.Kill(entireProcessTree: true));
        var lines = new ConcurrentQueue<string>();
        var readers = Task.WhenAll(Collect(process.StandardOutput, lines), Collect(process.StandardError, lines));
        await process.WaitForExitAsync(stop);
        // Build servers that dotnet starts can keep its output open after it exits, so the end of it never comes.
        await Task.WhenAny(readers, Task.Delay(TimeSpan.FromSeconds(1), stop));
        return [.. lines];
    }

    private static async Task Collect(StreamReader reader, ConcurrentQueue<string> lines)
    {
        try
        {
            while (await reader.ReadLineAsync() is { } read)
            {
                var line = read.TrimEnd();
                lines.Enqueue(line);
                Log.Write(line);
            }
        }
        catch (Exception error) when (error is ObjectDisposedException or IOException)
        {
            // The process was disposed while a build server still had its output open.
        }
    }
}
