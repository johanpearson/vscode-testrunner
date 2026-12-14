using System.Diagnostics;

namespace Casetree.Helper.Tests;

internal sealed class TestFolder : IDisposable
{
    private readonly DirectoryInfo folder = Directory.CreateTempSubdirectory("casetree-helper-");

    private readonly List<string> links = [];

    public string Path => folder.FullName;

    public void AddProject(string name, string code, string framework = "net10.0", string items = "")
    {
        var file = System.IO.Path.GetFileName(name);
        Write($"{name}/{file}.csproj", $"""
            <Project Sdk="Microsoft.NET.Sdk">
              <PropertyGroup><TargetFrameworks>{framework}</TargetFrameworks></PropertyGroup>
              <ItemGroup><PackageReference Include="NUnit" Version="5.0.0" />{items}</ItemGroup>
            </Project>
            """);
        Write($"{name}/{file}.cs", code);
    }

    public void Write(string file, string text)
    {
        var path = System.IO.Path.Combine(Path, file);
        Directory.CreateDirectory(System.IO.Path.GetDirectoryName(path)!);
        File.WriteAllText(path, text);
    }

    public void CopyFrom(string root, string child)
    {
        foreach (var file in Directory.GetFiles(System.IO.Path.Combine(root, child), "*", SearchOption.AllDirectories))
        {
            var target = System.IO.Path.Combine(Path, System.IO.Path.GetRelativePath(root, file));
            Directory.CreateDirectory(System.IO.Path.GetDirectoryName(target)!);
            File.Copy(file, target);
        }
    }

    // Windows needs no special rights for a junction, but .NET can only create symbolic links.
    public void LinkToSelf(string link)
    {
        var path = System.IO.Path.Combine(Path, link);
        links.Add(path);
        if (OperatingSystem.IsWindows())
        {
            using var process = Process.Start("cmd", ["/c", "mklink", "/J", path.Replace('/', '\\'), Path]);
            process.WaitForExit();
        }
        else
        {
            Directory.CreateSymbolicLink(path, Path);
        }
    }

    public void Dispose()
    {
        links.ForEach(Directory.Delete);
        // Windows can keep a program file locked for a moment after the program exits.
        for (var attempt = 1; ; attempt++)
        {
            try
            {
                folder.Delete(recursive: true);
                return;
            }
            catch (UnauthorizedAccessException) when (attempt < 10)
            {
                Thread.Sleep(200);
            }
        }
    }
}
