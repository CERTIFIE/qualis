namespace Qualis.Roslyn.Tests;

/// <summary>A folder under the system's temporary folder, deleted when disposed.</summary>
internal sealed class TempDirectory : IDisposable
{
    public string Path { get; } = Directory.CreateTempSubdirectory("qualis-roslyn-").FullName;

    public string Write(string relativePath, string content = "")
    {
        var file = System.IO.Path.Combine(Path, relativePath);

        Directory.CreateDirectory(System.IO.Path.GetDirectoryName(file)!);
        File.WriteAllText(file, content);

        return file;
    }

    public void Dispose() => Directory.Delete(Path, recursive: true);
}
