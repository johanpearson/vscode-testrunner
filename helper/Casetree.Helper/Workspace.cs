using System.Xml;

namespace Casetree.Helper;

/// <summary>The opened folder: which tests it has, and running them.</summary>
internal sealed class Workspace(string folder, string sdk, Action<Event> write)
{
    private readonly Dictionary<string, (TestProject Tests, IReadOnlyList<string> Assemblies)> projects = [];

    /// <summary>Always ends with one loaded event.</summary>
    public async Task Load()
    {
        try
        {
            await foreach (var project in ProjectLoader.Load(folder, message => write(new ProblemEvent(message))))
            {
                var located = TestReader.Read(project.Compilations);
                if (located.Count > 0)
                {
                    var tests = new TestProject(project.Path, project.Name, [.. located.Select(test => test.Class)]);
                    projects[project.Path] = (tests, project.Assemblies);
                    write(new ProjectEvent(tests, [.. located.SelectMany(test => test.Locations)]));
                }
            }
        }
        catch (Exception error) when (error is XmlException or IOException or UnauthorizedAccessException)
        {
            write(new ProblemEvent(error.Message));
        }

        write(new LoadedEvent());
    }

    /// <summary>Always ends with one finished event, also when the run is stopped or fails.</summary>
    public async Task Run(IReadOnlyList<TestProject> selected, CancellationToken stop)
    {
        try
        {
            var runs = await Build(selected, stop);
            if (runs.Count > 0)
            {
                write(new PhaseEvent(RunPhase.Testing));
                Log($"Starting VSTest from {sdk}");
                new TestRun(runs, write, stop).Run(Path.Combine(sdk, "vstest.console.dll"));
            }
        }
        catch (Exception) when (stop.IsCancellationRequested)
        {
            // Stopping ends the build and VSTest, which makes the calls to them fail.
        }
        catch (Exception error)
        {
            write(new RunProblemEvent(error.Message));
        }

        write(new FinishedEvent());
    }

    private async Task<IReadOnlyList<ProjectRun>> Build(IReadOnlyList<TestProject> selected, CancellationToken stop)
    {
        write(new PhaseEvent(RunPhase.Building));
        Log($"Building {selected.Count} projects");
        foreach (var unknown in selected.Where(project => !projects.ContainsKey(project.Path)))
        {
            write(new RunProblemEvent($"{unknown.Name} was not loaded, so it cannot run. Open the folder again."));
        }

        var known = selected.Where(project => projects.ContainsKey(project.Path)).ToList();
        var output = await new Builder(folder).Build(known.Select(project => project.Path), stop);
        var runs = known.Select(tests => new ProjectRun(
            tests,
            projects[tests.Path].Tests,
            [.. projects[tests.Path].Assemblies.Where(output.Built)])).ToList();
        var ready = runs.Where(run => run.Assemblies.Count > 0).ToList();
        Log($"Built {ready.Count} of {runs.Count} projects: {string.Join(", ", ready.SelectMany(run => run.Assemblies))}");

        // An error such as a missing SDK has no error code, so all output is shown.
        var errors = output.Errors.Count == 0 && ready.Count < runs.Count ? [string.Join('\n', output.Lines).Trim()] : output.Errors;
        foreach (var error in errors)
        {
            write(new RunProblemEvent(error));
        }

        return ready;
    }

    // Standard output carries only events, so logs go to standard error.
    private static void Log(string message) => Console.Error.WriteLine($"{DateTime.Now:HH:mm:ss.fff} {message}");
}
