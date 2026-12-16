using System.Diagnostics;
using System.Text;
using System.Text.Json;
using Casetree.Helper;

// The exit code of the dotnet command when a .NET version is missing. The extension explains both the same way.
const int MissingDotnet = 150;

// Messages and logs are UTF-8. The console would use the system's own encoding.
var utf8 = new UTF8Encoding(encoderShouldEmitUTF8Identifier: false);
using var input = new StreamReader(Console.OpenStandardInput(), utf8);
using var output = new StreamWriter(Console.OpenStandardOutput(), utf8) { AutoFlush = true };
Console.SetError(new StreamWriter(Console.OpenStandardError(), utf8) { AutoFlush = true });

if (await NewestSdk() is not { } sdk)
{
    return MissingDotnet;
}

Workspace? workspace = null;
var running = Task.CompletedTask;
var stop = new CancellationTokenSource();
var attachments = new Attachments();
// The work is done in the background, so that a stop command gets through.
while (await input.ReadLineAsync() is { } line)
{
    try
    {
        switch (JsonSerializer.Deserialize<Command>(line, Json.Options))
        {
            case OpenCommand open:
                var opened = workspace = new Workspace(open.Folder, sdk, Write);
                _ = Task.Run(opened.Load);
                break;
            case RunCommand run when workspace is { } current:
                stop = new CancellationTokenSource();
                var token = stop.Token;
                running = Task.Run(() => current.Run(run.Projects, run.Debug ? attachments : null, token));
                break;
            case StopCommand:
                await stop.CancelAsync();
                break;
            case AttachedCommand answer:
                attachments.Answer(answer);
                break;
            case DebugEndedCommand ended when Attachments.Detached(ended.ProcessId):
                await stop.CancelAsync();
                break;
        }
    }
    catch (JsonException error)
    {
        Write(new ProblemEvent(error.Message));
        Write(new LoadedEvent());
    }
}

// The extension is gone, so the build and the test processes must go too.
await stop.CancelAsync();
await running;
return 0;

void Write(Event message)
{
    // Several threads write, and each message needs a line of its own.
    lock (output)
    {
        output.WriteLine(JsonSerializer.Serialize(message, Json.Options));
    }
}

// The folder of the newest SDK. Its VSTest can run tests for older versions of .NET too.
static async Task<string?> NewestSdk()
{
    var start = new ProcessStartInfo(Environment.ProcessPath!, ["--list-sdks"])
    {
        CreateNoWindow = true,
        RedirectStandardOutput = true,
    };
    using var dotnet = Process.Start(start)!;
    var sdks = await dotnet.StandardOutput.ReadToEndAsync();
    await dotnet.WaitForExitAsync();

    // Each line is a version and its parent folder, such as "10.0.100 [/usr/share/dotnet/sdk]". The newest is last.
    return sdks.Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).LastOrDefault()?.Split(' ', 2)
        is [var version, var parent]
        ? Path.Combine(parent.Trim('[', ']'), version)
        : null;
}
