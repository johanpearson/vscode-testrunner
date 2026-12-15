using System.Diagnostics;
using System.Threading.Channels;

namespace Casetree.Helper;

/// <summary>The extension's answers to attach events, and what the end of a debug session means.</summary>
internal sealed class Attachments
{
    private readonly Channel<AttachedCommand> answers = Channel.CreateUnbounded<AttachedCommand>();

    public void Answer(AttachedCommand answer) => answers.Writer.TryWrite(answer);

    public AttachedCommand Next(CancellationToken cancellationToken) =>
        answers.Reader.ReadAsync(cancellationToken).AsTask().GetAwaiter().GetResult();

    /// <summary>
    /// True when the debug session ended while its test process still runs. VS Code's Stop only detaches the debugger.
    /// When the process has exited, its project is done and the session ended with it.
    /// </summary>
    public static bool Detached(int processId)
    {
        try
        {
            using var process = Process.GetProcessById(processId);
            return !process.HasExited;
        }
        catch (ArgumentException)
        {
            return false;
        }
    }
}
