using System.Text.Json;
using Casetree.Helper;

while (await Console.In.ReadLineAsync() is { } line)
{
    try
    {
        if (JsonSerializer.Deserialize<Command>(line, Json.Options) is OpenCommand open)
        {
            await Open(open.Folder);
        }
    }
    catch (Exception error) when (error is JsonException or IOException or UnauthorizedAccessException)
    {
        Write(new ProblemEvent(error.Message));
        Write(new LoadedEvent());
    }
}

return 0;

static async Task Open(string folder)
{
    await foreach (var project in ProjectLoader.Load(folder, message => Write(new ProblemEvent(message))))
    {
        var classes = TestReader.Read(project.Compilation);
        if (classes.Count > 0)
        {
            Write(new ProjectEvent(new TestProject(project.Path, project.Name, classes)));
        }
    }

    Write(new LoadedEvent());
}

static void Write(Event message) => Console.Out.WriteLine(JsonSerializer.Serialize(message, Json.Options));
