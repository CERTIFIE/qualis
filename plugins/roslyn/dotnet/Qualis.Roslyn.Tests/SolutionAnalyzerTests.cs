using System.Text.Json.Nodes;

namespace Qualis.Roslyn.Tests;

/// <summary>Tests of <see cref="SolutionAnalyzer"/>: paths, targets, and the restore and analysis of real projects.</summary>
public sealed class SolutionAnalyzerTests
{
    /// <summary>Canonical makes a path absolute.</summary>
[Fact]
    public void CanonicalMakesAPathAbsolute()
    {
        Assert.Equal(Path.GetFullPath("a/b.cs"), SolutionAnalyzer.Canonical("a/b.cs"));
    }

    /// <summary>Canonical resolves symbolic links.</summary>
[Fact]
    public void CanonicalResolvesSymbolicLinks()
    {
        using var dir = new TempDirectory();
        var file = dir.Write("real/a.cs");
        var link = Path.Combine(dir.Path, "link");

        Directory.CreateSymbolicLink(link, Path.Combine(dir.Path, "real"));

        Assert.Equal(SolutionAnalyzer.Canonical(file), SolutionAnalyzer.Canonical(Path.Combine(link, "a.cs")));
    }

    /// <summary>Canonical keeps the missing part of a path.</summary>
[Fact]
    public void CanonicalKeepsTheMissingPartOfAPath()
    {
        using var dir = new TempDirectory();
        var missing = Path.Combine(dir.Path, "missing", "b.cs");

        Assert.EndsWith(Path.Combine("missing", "b.cs"), SolutionAnalyzer.Canonical(missing), StringComparison.Ordinal);
    }

    /// <summary>FindTargets refuses a target outside the analysed folder.</summary>
[Theory]
    [InlineData("solution", "../Other.sln")]
    [InlineData("projects", "../Other/Other.csproj")]
    public void FindTargetsRefusesATargetOutsideTheAnalysedFolder(string option, string target)
    {
        using var dir = new TempDirectory();
        var options = option == "solution" ? new JsonObject { ["solution"] = target } : new JsonObject { ["projects"] = new JsonArray(target) };

        var error = Assert.Throws<ArgumentException>(() => SolutionAnalyzer.FindTargets(dir.Path, options));

        Assert.Equal($"{target} is outside the analysed folder", error.Message);
    }

    /// <summary>FindTargets uses the configured solution.</summary>
[Fact]
    public void FindTargetsUsesTheConfiguredSolution()
    {
        using var dir = new TempDirectory();

        var targets = SolutionAnalyzer.FindTargets(dir.Path, new JsonObject { ["solution"] = "app/App.sln" });

        Assert.Equal([Path.Combine(dir.Path, "app", "App.sln")], targets);
    }

    /// <summary>FindTargets uses the configured projects.</summary>
[Fact]
    public void FindTargetsUsesTheConfiguredProjects()
    {
        using var dir = new TempDirectory();

        var targets = SolutionAnalyzer.FindTargets(dir.Path, new JsonObject { ["projects"] = new JsonArray("a/A.csproj", "b/B.csproj") });

        Assert.Equal([Path.Combine(dir.Path, "a", "A.csproj"), Path.Combine(dir.Path, "b", "B.csproj")], targets);
    }

    /// <summary>FindTargets prefers the first solution of the root.</summary>
[Fact]
    public void FindTargetsPrefersTheFirstSolutionOfTheRoot()
    {
        using var dir = new TempDirectory();
        dir.Write("Z.sln");
        var slnx = dir.Write("B.slnx");
        dir.Write("A.slnx");
        dir.Write("src/App/App.csproj");

        var targets = SolutionAnalyzer.FindTargets(dir.Path, []);

        Assert.Equal([Path.Combine(dir.Path, "A.slnx")], targets);
        Assert.NotEqual(slnx, targets[0]);
    }

    /// <summary>FindTargets lists the projects without build outputs and dependencies.</summary>
[Fact]
    public void FindTargetsListsTheProjectsWithoutBuildOutputsAndDependencies()
    {
        using var dir = new TempDirectory();
        var b = dir.Write("src/B/B.csproj");
        var a = dir.Write("src/A/A.csproj");
        dir.Write("src/A/bin/Copy.csproj");
        dir.Write("src/A/obj/Copy.csproj");
        dir.Write("node_modules/pkg/Pkg.csproj");
        dir.Write(".git/Hidden.csproj");

        var targets = SolutionAnalyzer.FindTargets(dir.Path, []);

        Assert.Equal([a, b], targets);
    }

    /// <summary>IssuesFor a file never analysed is empty.</summary>
[Fact]
    public void IssuesForAFileNeverAnalysedIsEmpty()
    {
        var analyzer = new SolutionAnalyzer(RuleCatalog.Load(), (_, _) => { });

        Assert.Empty(analyzer.IssuesFor("/nowhere/a.cs", new HashSet<string> { "roslyn:ca1822" }));
    }

    /// <summary>Prepare fails without a project or solution.</summary>
[Fact]
    public async Task PrepareFailsWithoutAProjectOrSolution()
    {
        using var dir = new TempDirectory();
        var analyzer = new SolutionAnalyzer(RuleCatalog.Load(), (_, _) => { });

        var error = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            analyzer.PrepareAsync(dir.Path, [], new HashSet<string> { "CA1822" }, CancellationToken.None));

        Assert.Contains("No .slnx, .sln or .csproj file found", error.Message, StringComparison.Ordinal);
    }

    /// <summary>Prepare does nothing when no enabled rule has an analyzer.</summary>
[Fact]
    public async Task PrepareDoesNothingWhenNoEnabledRuleHasAnAnalyzer()
    {
        using var dir = new TempDirectory();
        dir.Write("App.csproj", "<Project />");
        var analyzer = new SolutionAnalyzer(RuleCatalog.Load(), (_, _) => { });

        await analyzer.PrepareAsync(dir.Path, new JsonObject { ["restore"] = false }, new HashSet<string>(), CancellationToken.None);

        Assert.Empty(analyzer.IssuesFor(Path.Combine(dir.Path, "a.cs"), new HashSet<string>()));
    }

    /// <summary>Prepare restores and analyses a project.</summary>
[Fact]
    public async Task PrepareRestoresAndAnalysesAProject()
    {
        using var dir = new TempDirectory();
        dir.Write("App.csproj", """
            <Project Sdk="Microsoft.NET.Sdk">
              <PropertyGroup>
                <TargetFramework>net10.0</TargetFramework>
                <OutputType>Library</OutputType>
              </PropertyGroup>
            </Project>
            """);
        var source = dir.Write("Counter.cs", """
            namespace App;

            public class Counter
            {
                private int _count;

                public int Next() => ++_count;

                public int Twice(int value) => value * 2;
            }
            """);
        var messages = new List<string>();
        var analyzer = new SolutionAnalyzer(RuleCatalog.Load(), (level, message) => messages.Add($"{level}: {message}"));

        await analyzer.PrepareAsync(dir.Path, [], new HashSet<string> { "CA1822" }, CancellationToken.None);

        var issue = Assert.Single(analyzer.IssuesFor(source, new HashSet<string> { "roslyn:ca1822" }));
        Assert.Equal(9, (int?)issue["range"]!["startLine"]);
        Assert.Contains(messages, m => m.StartsWith("info: Restoring App.csproj", StringComparison.Ordinal));
        Assert.Empty(analyzer.IssuesFor(source, new HashSet<string> { "roslyn:ca1000" }));
    }

    /// <summary>Prepare warns about compiler errors.</summary>
[Fact]
    public async Task PrepareWarnsAboutCompilerErrors()
    {
        using var dir = new TempDirectory();
        dir.Write("Broken.csproj", """
            <Project Sdk="Microsoft.NET.Sdk">
              <PropertyGroup>
                <TargetFramework>net10.0</TargetFramework>
              </PropertyGroup>
            </Project>
            """);
        dir.Write("Broken.cs", "public class Broken { public int Value() => missing; }");
        var messages = new List<string>();
        var analyzer = new SolutionAnalyzer(RuleCatalog.Load(), (level, message) => messages.Add($"{level}: {message}"));

        await analyzer.PrepareAsync(dir.Path, [], new HashSet<string> { "CA1822" }, CancellationToken.None);

        Assert.Contains(messages, m => m.StartsWith("warning: Broken: 1 compiler error(s)", StringComparison.Ordinal));
    }

    /// <summary>Prepare fails when no configured project loads.</summary>
[Fact]
    public async Task PrepareFailsWhenNoConfiguredProjectLoads()
    {
        using var dir = new TempDirectory();
        var messages = new List<string>();
        var analyzer = new SolutionAnalyzer(RuleCatalog.Load(), (level, message) => messages.Add($"{level}: {message}"));
        var options = new JsonObject { ["projects"] = new JsonArray("Missing/Missing.csproj"), ["restore"] = false };

        var error = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            analyzer.PrepareAsync(dir.Path, options, new HashSet<string> { "CA1822" }, CancellationToken.None));

        Assert.Equal("No C# project could be loaded by MSBuild", error.Message);
        Assert.Contains(messages, m => m.StartsWith("warning: Cannot load Missing", StringComparison.Ordinal));
    }

    /// <summary>Prepare stops at its time limit.</summary>
[Fact]
    public async Task PrepareStopsAtItsTimeLimit()
    {
        using var dir = new TempDirectory();
        dir.Write("App.csproj", "<Project Sdk=\"Microsoft.NET.Sdk\"><PropertyGroup><TargetFramework>net10.0</TargetFramework></PropertyGroup></Project>");
        var analyzer = new SolutionAnalyzer(RuleCatalog.Load(), (_, _) => { });
        var options = new JsonObject { ["timeoutMinutes"] = 0, ["restore"] = false };

        var error = await Assert.ThrowsAsync<TimeoutException>(() =>
            analyzer.PrepareAsync(dir.Path, options, new HashSet<string> { "CA1822" }, CancellationToken.None));

        Assert.Equal("The Roslyn analysis took longer than 0 minutes (option timeoutMinutes)", error.Message);
    }
}
