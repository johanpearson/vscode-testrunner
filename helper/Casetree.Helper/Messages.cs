using System.Text.Json;
using System.Text.Json.Serialization;

namespace Casetree.Helper;

// These records mirror src/shared/messages.ts.

[JsonPolymorphic(TypeDiscriminatorPropertyName = "kind")]
[JsonDerivedType(typeof(OpenCommand), "open")]
[JsonDerivedType(typeof(RunCommand), "run")]
[JsonDerivedType(typeof(StopCommand), "stop")]
[JsonDerivedType(typeof(AttachedCommand), "attached")]
[JsonDerivedType(typeof(DebugEndedCommand), "debugEnded")]
internal abstract record Command;

internal sealed record OpenCommand(string Folder) : Command;

// The projects have only the classes and methods to run.
internal sealed record RunCommand(IReadOnlyList<TestProject> Projects, bool Debug = false) : Command;

internal sealed record StopCommand : Command;

// The answer to an attach event. Error is VS Code's message when the debugger could not attach.
internal sealed record AttachedCommand(int ProcessId, string? Error = null) : Command;

// The extension's debug session of this test process ended.
internal sealed record DebugEndedCommand(int ProcessId) : Command;

[JsonPolymorphic(TypeDiscriminatorPropertyName = "kind")]
[JsonDerivedType(typeof(ProjectEvent), "project")]
[JsonDerivedType(typeof(LoadedEvent), "loaded")]
[JsonDerivedType(typeof(ProblemEvent), "problem")]
[JsonDerivedType(typeof(PhaseEvent), "phase")]
[JsonDerivedType(typeof(ResultEvent), "result")]
[JsonDerivedType(typeof(RunProblemEvent), "runProblem")]
[JsonDerivedType(typeof(FinishedEvent), "finished")]
[JsonDerivedType(typeof(AttachEvent), "attach")]
internal abstract record Event;

internal sealed record ProjectEvent(TestProject Project, IReadOnlyList<TestLocation> Locations) : Event;

internal sealed record LoadedEvent : Event;

internal sealed record ProblemEvent(string Message) : Event;

internal sealed record PhaseEvent(RunPhase Phase) : Event;

// The duration is in milliseconds. Case is null for a plain test, and Details for a running one.
internal sealed record ResultEvent(
    string Path,
    string ClassName,
    string Method,
    TestStatus Status,
    double Duration,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] Case? Case = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] Details? Details = null) : Event;

// What a test reported. Output is standard output, Errors standard error, and Info the framework's additional info.
internal sealed record Details(
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? Message,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? StackTrace,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? Output,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? Errors,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? Info);

internal sealed record RunProblemEvent(string Message) : Event;

internal sealed record FinishedEvent : Event;

// A test process waits for the debugger.
internal sealed record AttachEvent(int ProcessId, string ProjectName) : Event;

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

internal sealed record TestClass(string Namespace, string Name, IReadOnlyList<TestMethod> Methods)
{
    [JsonIgnore]
    public string FullName => Namespace.Length == 0 ? Name : $"{Namespace}.{Name}";
}

// In a run command, a method without cases runs all of them.
internal sealed record TestMethod(string Name, IReadOnlyList<Case> Cases);

// Occurrence is 2 and up for a repeated fixture and name.
internal sealed record Case(
    string Name,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? Fixture = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] int? Occurrence = null);

// The line and character count from zero. Method is null for the class itself, and Case for a method.
// A data source location is where the cases of the class, method or case are written.
internal sealed record TestLocation(
    string ClassName,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? Method,
    string File,
    int Line,
    int Character,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] Case? Case = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingDefault)] bool DataSource = false,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] IReadOnlyList<Extent>? Extents = null);

// Where a declaration of a class or method starts and ends, attributes included. A partial class has one for each part.
internal sealed record Extent(string File, Position Start, Position End);

internal sealed record Position(int Line, int Character);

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
