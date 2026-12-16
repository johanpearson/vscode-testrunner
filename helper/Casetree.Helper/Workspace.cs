using System.Xml;

namespace Casetree.Helper;

/// <summary>The opened folder: which tests it has, and running them.</summary>
/// <summary>A loaded project. Its locations were read from source.</summary>
internal sealed record KnownProject(TestProject Tests, IReadOnlyList<string> Assemblies, IReadOnlyList<TestLocation> Locations);

/// <summary>The opened folder: which tests it has, and running them.</summary>
internal sealed class Workspace(string folder, string sdk, Action<Event> write)
{
    private readonly Dictionary<string, KnownProject> projects = [];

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
                    projects[project.Path] = new(tests, project.Assemblies, [.. located.SelectMany(test => test.Locations)]);
                    write(new ProjectEvent(tests, projects[project.Path].Locations));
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
    public async Task Run(IReadOnlyList<TestProject> selected, Attachments? debugger, CancellationToken stop)
    {
        Log.Write($"Run started {DateTime.Now:yyyy-MM-dd}");
        try
        {
            var runs = await Build(selected, stop);
            if (debugger is not null)
            {
                runs = [.. runs.Select(run => run with { Assemblies = TargetFrameworks.Newest(run.Assemblies) })];
            }

            if (runs.Count > 0)
            {
                write(new PhaseEvent(RunPhase.Testing));
                Log.Write($"Starting VSTest from {sdk}");
                new TestRun(runs, write, Discovered, debugger, stop).Run(Path.Combine(sdk, "vstest.console.dll"));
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

        Log.Write("Run finished");
        write(new FinishedEvent());
    }

    private async Task<IReadOnlyList<ProjectRun>> Build(IReadOnlyList<TestProject> selected, CancellationToken stop)
    {
        write(new PhaseEvent(RunPhase.Building));
        Log.Write($"Building {selected.Count} projects: {string.Join(", ", selected.Select(project => project.Path))}");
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
        Log.Write($"Built {ready.Count} of {runs.Count} projects: {string.Join(", ", ready.SelectMany(run => run.Assemblies))}");

        // An error such as a missing SDK has no error code, so all output is shown.
        var errors = output.Errors.Count == 0 && ready.Count < runs.Count ? [string.Join('\n', output.Lines).Trim()] : output.Errors;
        foreach (var error in errors)
        {
            write(new RunProblemEvent(error));
        }

        return ready;
    }

    // The engine's cases replace those read from source, for every method that it lists.
    private void Discovered(string path, ILookup<MethodId, Case> cases)
    {
        var known = projects[path];
        var tests = known.Tests with
        {
            Classes = [.. known.Tests.Classes.Select(test => test with
            {
                Methods = [.. test.Methods.Select(method => cases[new(path, test.FullName, method.Name)].ToList() is { Count: > 0 } found
                    ? method with { Cases = found }
                    : method)],
            })],
        };
        projects[path] = known with { Tests = tests };
        write(new ProjectEvent(tests, [.. known.Locations, .. InFixtures(known.Locations, cases)]));
    }

    // An inline case of a fixture is at the attribute of the case with its name, which was read without the fixture.
    private static IEnumerable<TestLocation> InFixtures(IReadOnlyList<TestLocation> locations, ILookup<MethodId, Case> cases)
    {
        var inline = locations.Where(location => location.Case is not null).ToLookup(location => (location.ClassName, location.Method, location.Case));
        return cases.SelectMany(method => method.Where(test => test.Fixture is not null), (method, test) => (method.Key, Case: test))
            .SelectMany(found => inline[(found.Key.ClassName, found.Key.Name, found.Case with { Fixture = null })]
                .Select(location => location with { Case = found.Case }));
    }
}
