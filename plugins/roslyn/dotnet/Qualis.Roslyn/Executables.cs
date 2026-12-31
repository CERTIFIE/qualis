namespace Qualis.Roslyn;

/// <summary>Programs found in the absolute folders of PATH, never in the current folder.</summary>
internal static class Executables
{
    /// <summary>
    /// The absolute path of <paramref name="name"/> in an absolute folder of PATH, or null. Empty and relative entries
    /// of PATH would mean the current folder, which is the analysed project when the helper restores it.
    /// </summary>
    public static string? Find(string name, string? pathVariable = null)
    {
        var fileName = OperatingSystem.IsWindows() ? $"{name}.exe" : name;

        foreach (var dir in (pathVariable ?? Environment.GetEnvironmentVariable("PATH") ?? "").Split(Path.PathSeparator))
        {
            if (dir.Length == 0 || !Path.IsPathFullyQualified(dir))
            {
                continue;
            }

            var candidate = Path.Combine(dir, fileName);

            if (File.Exists(candidate))
            {
                return candidate;
            }
        }

        return null;
    }
}
