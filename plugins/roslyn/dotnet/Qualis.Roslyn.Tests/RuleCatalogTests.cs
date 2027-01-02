using System.Reflection;
using System.Text.Json.Nodes;
using Microsoft.CodeAnalysis;

namespace Qualis.Roslyn.Tests;

/// <summary>Tests of <see cref="RuleCatalog"/>: the shipped CA analyzers and the manifest of their rules.</summary>
public sealed class RuleCatalogTests
{
    private static readonly Lazy<RuleCatalog> Catalog = new(RuleCatalog.Load);

    private static JsonObject Rule(string id) =>
        Catalog.Value.Manifest().Select(r => r!.AsObject()).Single(r => (string?)r["id"] == id);

    /// <summary>RuleId is lower case under the roslyn: prefix.</summary>
    [Fact]
    public void RuleIdIsLowerCaseUnderTheRoslynPrefix()
    {
        Assert.Equal("roslyn:ca1822", RuleCatalog.RuleId("CA1822"));
    }

    /// <summary>Load reads the shipped CA analyzers.</summary>
    [Fact]
    public void LoadReadsTheShippedCaAnalyzers()
    {
        Assert.NotEmpty(Catalog.Value.Analyzers);
        Assert.Contains("CA1822", Catalog.Value.Descriptors.Keys);
        Assert.All(Catalog.Value.Descriptors.Keys, id => Assert.StartsWith("CA", id, StringComparison.Ordinal));
    }

    /// <summary>Manifest lists every descriptor once with its reference.</summary>
    [Fact]
    public void ManifestListsEveryDescriptorOnceWithItsReference()
    {
        var rules = Catalog.Value.Manifest().Select(r => r!.AsObject()).ToList();

        Assert.Equal(Catalog.Value.Descriptors.Count, rules.Count);
        Assert.Equal(rules.Count, rules.Select(r => (string?)r["id"]).Distinct().Count());
        Assert.All(rules, r => Assert.StartsWith("https://", (string?)r["references"]![0]!["url"], StringComparison.Ordinal));
    }

    /// <summary>Security rules are vulnerabilities.</summary>
    [Fact]
    public void SecurityRulesAreVulnerabilities()
    {
        var rule = Rule("roslyn:ca5350");

        Assert.Equal("vulnerability", (string?)rule["type"]);
        Assert.Equal(30, (int?)rule["effortMinutes"]);
    }

    /// <summary>A rule replacing a Qualis rule says which one.</summary>
    [Fact]
    public void ARuleReplacingAQualisRuleSaysWhichOne()
    {
        var rule = Rule("roslyn:ca5358");

        Assert.Equal(["csharp:no-weak-cipher"], rule["supersedes"]!.AsArray().Select(r => (string?)r));
    }

    /// <summary>A rule overlapping a broader Qualis rule starts disabled.</summary>
    [Fact]
    public void ARuleOverlappingABroaderQualisRuleStartsDisabled()
    {
        var rule = Rule("roslyn:ca2100");

        Assert.False((bool?)rule["enabledByDefault"]);
        Assert.Contains("csharp:no-sql-injection", (string?)rule["rationale"], StringComparison.Ordinal);
    }

    /// <summary>Recommended rules start enabled.</summary>
    [Fact]
    public void RecommendedRulesStartEnabled()
    {
        Assert.Contains(Catalog.Value.Manifest(), r => (bool?)r!["enabledByDefault"] == true);
    }

    /// <summary>The type and the category of a rule decide its severity and effort.</summary>
    [Theory]
    [InlineData("roslyn:ca5350", "vulnerability", "major", 30)]
    [InlineData("roslyn:ca2200", "bug", "major", 10)]
    [InlineData("roslyn:ca1822", "code-smell", "minor", 5)]
    [InlineData("roslyn:ca1707", "code-smell", "info", 5)]
    public void TheTypeAndTheCategoryDecideSeverityAndEffort(string id, string type, string severity, int effort)
    {
        var rule = Rule(id);

        Assert.Equal(type, (string?)rule["type"]);
        Assert.Equal(severity, (string?)rule["severity"]);
        Assert.Equal(effort, (int?)rule["effortMinutes"]);
    }

    /// <summary>The rationale says why a rule is enabled or disabled, and what it replaces.</summary>
    [Fact]
    public void TheRationaleSaysWhyARuleIsEnabledAndWhatItReplaces()
    {
        Assert.EndsWith(
            " It is enabled by default because Microsoft's Recommended analysis mode enables it."
                + " When enabled it replaces `csharp:no-weak-hash`, `csharp:no-weak-cipher`.",
            (string?)Rule("roslyn:ca5350")["rationale"],
            StringComparison.Ordinal);
        Assert.EndsWith(
            " It is not part of Microsoft's Recommended analysis mode, so it is disabled by default.",
            (string?)Rule("roslyn:ca2007")["rationale"],
            StringComparison.Ordinal);
    }

    /// <summary>The library with the rules specific to C# depends on the other one, and both are loaded.</summary>
    [Theory]
    [InlineData("roslyn:ca2016")]
    [InlineData("roslyn:ca2014")]
    [InlineData("roslyn:ca1851")]
    public void LoadReadsTheRulesSpecificToCSharp(string id)
    {
        Assert.Equal(id, (string?)Rule(id)["id"]);
    }

    /// <summary>A library that cannot be loaded is an error, not a shorter catalog.</summary>
    [Fact]
    public void ALibraryThatCannotBeLoadedIsAnError()
    {
        using var directory = new TempDirectory();
        var file = directory.Write("Broken.dll", "not a library");

        var error = Assert.ThrowsAny<Exception>(() => RuleCatalog.AnalyzersOf(file, new RefusingLoader()));

        Assert.Contains("Broken.dll", error.Message, StringComparison.Ordinal);
    }

    /// <summary>Rules that are already warnings in the SDK are on, those the Recommended mode turns off are not.</summary>
    [Theory]
    [InlineData("roslyn:ca2200", true)]
    [InlineData("roslyn:ca2013", true)]
    [InlineData("roslyn:ca2017", true)]
    [InlineData("roslyn:ca2022", true)]
    [InlineData("roslyn:ca2014", true)]
    [InlineData("roslyn:ca2026", false)]
    [InlineData("roslyn:ca1517", false)]
    [InlineData("roslyn:ca2007", false)]
    public void WarningsOfTheSdkStartEnabled(string id, bool enabled)
    {
        Assert.Equal(enabled, (bool?)Rule(id)["enabledByDefault"]);
    }

    /// <summary>The rationale of a warning of the SDK says so.</summary>
    [Fact]
    public void TheRationaleOfAWarningOfTheSdkSaysSo()
    {
        Assert.Contains(
            " It is enabled by default because the .NET SDK reports it as a warning by default.",
            (string?)Rule("roslyn:ca2200")["rationale"],
            StringComparison.Ordinal);
    }

    /// <summary>A loader that opens nothing.</summary>
    private sealed class RefusingLoader : IAnalyzerAssemblyLoader
    {
        public void AddDependencyLocation(string fullPath) { }

        public Assembly LoadFromPath(string fullPath) => throw new BadImageFormatException("refused");
    }
}
