using System.Text.Json;
using System.Text.Json.Serialization;

namespace Casetree.Helper;

// These records mirror src/shared/messages.ts.

[JsonPolymorphic(TypeDiscriminatorPropertyName = "kind")]
[JsonDerivedType(typeof(OpenCommand), "open")]
internal abstract record Command;

internal sealed record OpenCommand(string Folder) : Command;

[JsonPolymorphic(TypeDiscriminatorPropertyName = "kind")]
[JsonDerivedType(typeof(ProjectEvent), "project")]
[JsonDerivedType(typeof(LoadedEvent), "loaded")]
[JsonDerivedType(typeof(ProblemEvent), "problem")]
internal abstract record Event;

internal sealed record ProjectEvent(TestProject Project) : Event;

internal sealed record LoadedEvent : Event;

internal sealed record ProblemEvent(string Message) : Event;

internal sealed record TestProject(string Path, string Name, IReadOnlyList<TestClass> Classes);

internal sealed record TestClass(string Namespace, string Name, IReadOnlyList<string> Methods);

internal static class Json
{
    public static JsonSerializerOptions Options { get; } = new(JsonSerializerDefaults.Web)
    {
        AllowOutOfOrderMetadataProperties = true,
        RespectNullableAnnotations = true,
        RespectRequiredConstructorParameters = true,
    };
}
