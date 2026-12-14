using System.Diagnostics;
using System.Text;
using System.Text.Json;
using System.Xml;
using Casetree.Helper;

// The exit code of the dotnet command when a .NET version is missing. The extension explains both the same way.
const int MissingDotnet = 150;

// Messages are UTF-8. The console would use the system's own encoding.
var utf8 = new UTF8Encoding(encoderShouldEmitUTF8Identifier: false);
using var input = new StreamReader(Console.OpenStandardInput(), utf8);
using var output = new StreamWriter(Console.OpenStandardOutput(), utf8) { AutoFlush = true };

if (!await HasSdk())
{
    return MissingDotnet;
}

while (await input.ReadLineAsync() is { } line)
{
    try
    {
        if (JsonSerializer.Deserialize<Command>(line, Json.Options) is OpenCommand open)
        {
            await Open(open.Folder);
        }
    }
    catch (Exception error) when (error is JsonException or XmlException or IOException or UnauthorizedAccessException)
    {
        Write(new ProblemEvent(error.Message));
        Write(new LoadedEvent());
    }
}

return 0;

async Task Open(string folder)
{
    await foreach (var project in ProjectLoader.Load(folder, message => Write(new ProblemEvent(message))))
    {
        var classes = TestReader.Read(project.Compilations);
        if (classes.Count > 0)
        {
            Write(new ProjectEvent(new TestProject(project.Path, project.Name, classes)));
        }
    }

    Write(new LoadedEvent());
}

void Write(Event message) => output.WriteLine(JsonSerializer.Serialize(message, Json.Options));

static async Task<bool> HasSdk()
{
    var start = new ProcessStartInfo(Environment.ProcessPath!, ["--list-sdks"])
    {
        CreateNoWindow = true,
        RedirectStandardOutput = true,
    };
    using var dotnet = Process.Start(start)!;
    var sdks = await dotnet.StandardOutput.ReadToEndAsync();
    await dotnet.WaitForExitAsync();
    return sdks.Length > 0;
}
