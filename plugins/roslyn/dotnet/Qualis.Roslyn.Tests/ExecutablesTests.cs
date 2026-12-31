namespace Qualis.Roslyn.Tests;

/// <summary>Tests of <see cref="Executables"/>: programs are found in the absolute folders of PATH only.</summary>
public sealed class ExecutablesTests
{
    private static string ProgramName(string name) => OperatingSystem.IsWindows() ? $"{name}.exe" : name;

    /// <summary>Find returns the program of an absolute folder.</summary>
[Fact]
    public void FindReturnsTheProgramOfAnAbsoluteFolder()
    {
        using var dir = new TempDirectory();
        var program = dir.Write(Path.Combine("bin", ProgramName("tool")));

        Assert.Equal(program, Executables.Find("tool", Path.Combine(dir.Path, "bin")));
    }

    /// <summary>Find skips empty and relative entries.</summary>
[Fact]
    public void FindSkipsEmptyAndRelativeEntries()
    {
        var pathVariable = string.Join(Path.PathSeparator, "", ".", "bin");

        Assert.Null(Executables.Find("dotnet", pathVariable));
    }

    /// <summary>Find returns null for a missing program.</summary>
[Fact]
    public void FindReturnsNullForAMissingProgram()
    {
        using var dir = new TempDirectory();

        Assert.Null(Executables.Find("qualis-missing-tool", dir.Path));
    }
}
