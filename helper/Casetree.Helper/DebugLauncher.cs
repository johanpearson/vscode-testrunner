using System.Threading.Channels;
using Microsoft.VisualStudio.TestPlatform.ObjectModel;
using Microsoft.VisualStudio.TestPlatform.ObjectModel.Client.Interfaces;

namespace Casetree.Helper;

/// <summary>Lets the extension attach its debugger to each test process that VSTest starts, before a test runs.</summary>
internal sealed class DebugLauncher(IReadOnlyList<ProjectRun> projects, Action<Event> write, ChannelReader<AttachedCommand> answers)
    : ITestHostLauncher3
{
    public bool IsDebug => true;

    // VSTest starts the test process itself and asks only for the debugger, as measured with VSTest 18.13.
    public int LaunchTestHost(TestProcessStartInfo defaultTestHostStartInfo) => throw new NotSupportedException();

    public int LaunchTestHost(TestProcessStartInfo defaultTestHostStartInfo, CancellationToken cancellationToken) =>
        throw new NotSupportedException();

    public bool AttachDebuggerToProcess(int pid) => throw new NotSupportedException();

    public bool AttachDebuggerToProcess(int pid, CancellationToken cancellationToken) => throw new NotSupportedException();

    public bool AttachDebuggerToProcess(AttachDebuggerInfo attachDebuggerInfo, CancellationToken cancellationToken)
    {
        write(new AttachEvent(attachDebuggerInfo.ProcessId, NameOf(attachDebuggerInfo.Sources ?? [])));
        if (answers.ReadAsync(cancellationToken).AsTask().GetAwaiter().GetResult().Error is not { } error)
        {
            return true;
        }

        write(new RunProblemEvent($"The debugger could not attach: {error}"));
        return false;
    }

    // VSTest writes the sources with forward slashes.
    private string NameOf(IEnumerable<string> sources) => projects
        .First(project => project.Assemblies.Any(assembly => sources.Any(source => Path.GetFullPath(source) == Path.GetFullPath(assembly))))
        .Tests.Name;
}
