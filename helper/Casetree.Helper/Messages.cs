using System.Text.Json;
using System.Text.Json.Serialization;

namespace Casetree.Helper;

// These records mirror src/shared/messages.ts.

[JsonPolymorphic(TypeDiscriminatorPropertyName = "kind")]
[JsonDerivedType(typeof(OpenCommand), "open")]
[JsonDerivedType(typeof(RunCommand), "run")]
[JsonDerivedType(typeof(StopCommand), "stop")]
internal abstract record Command;

internal sealed record OpenCommand(string Folder) : Command;

// The projects have only the classes and methods to run.
internal sealed record RunCommand(IReadOnlyList<TestProject> Projects) : Command;

internal sealed record StopCommand : Command;

[JsonPolymorphic(TypeDiscriminatorPropertyName = "kind")]
[JsonDerivedType(typeof(ProjectEvent), "project")]
[JsonDerivedType(typeof(LoadedEvent), "loaded")]
[JsonDerivedType(typeof(ProblemEvent), "problem")]
[JsonDerivedType(typeof(PhaseEvent), "phase")]
[JsonDerivedType(typeof(ResultEvent), "result")]
[JsonDerivedType(typeof(RunProblemEvent), "runProblem")]
[JsonDerivedType(typeof(FinishedEvent), "finished")]
internal abstract record Event;

// Where each class and method is declared, for opening it.
internal sealed record ProjectEvent(TestProject Project, IReadOnlyList<TestLocation> Locations) : Event;

internal sealed record LoadedEvent : Event;

internal sealed record ProblemEvent(string Message) : Event;

internal sealed record PhaseEvent(RunPhase Phase) : Event;

// The duration is in milliseconds.
internal sealed record ResultEvent(string Path, string ClassName, string Method, TestStatus Status, double Duration) : Event;

internal sealed record RunProblemEvent(string Message) : Event;

internal sealed record FinishedEvent : Event;

internal enum RunPhase
{
    Building,
    Testing,
}

internal enum TestStatus
{
    Running,
    Passed,
    Failed,
    Skipped,
}

internal sealed record TestProject(string Path, string Name, IReadOnlyList<TestClass> Classes);

internal sealed record TestClass(string Namespace, string Name, IReadOnlyList<string> Methods)
{
    [JsonIgnore]
    public string FullName => Namespace.Length == 0 ? Name : $"{Namespace}.{Name}";
}

// The line and character count from zero. Method is null for the class itself.
internal sealed record TestLocation(
    string ClassName,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? Method,
    string File,
    int Line,
    int Character);

internal static class Json
{
    public static JsonSerializerOptions Options { get; } = new(JsonSerializerDefaults.Web)
    {
        AllowOutOfOrderMetadataProperties = true,
        RespectNullableAnnotations = true,
        RespectRequiredConstructorParameters = true,
        Converters = { new JsonStringEnumConverter(JsonNamingPolicy.CamelCase) },
    };
}
