using System.Diagnostics;
using System.Threading.Channels;

namespace Casetree.Helper;

/// <summary>The test process that the extension's debugger attaches to, and the extension's answers.</summary>
internal sealed class Attachments
{
    private readonly Channel<AttachedCommand> answers = Channel.CreateUnbounded<AttachedCommand>();
    private int? processId;

    public void Answer(AttachedCommand answer) => answers.Writer.TryWrite(answer);

    public AttachedCommand WaitFor(int process, CancellationToken cancellationToken)
    {
        processId = process;
        return answers.Reader.ReadAsync(cancellationToken).AsTask().GetAwaiter().GetResult();
    }

    /// <summary>
    /// True when the debug session ended while its test process still runs. VS Code's Stop only detaches the debugger.
    /// When the process has exited, its project is done and the session ended with it.
    /// </summary>
    public bool Detached()
    {
        try
        {
            using var process = processId is { } id ? Process.GetProcessById(id) : null;
            return process is { HasExited: false };
        }
        catch (ArgumentException)
        {
            return false;
        }
    }
}
