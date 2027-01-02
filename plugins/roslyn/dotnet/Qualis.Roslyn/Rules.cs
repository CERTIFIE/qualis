using System.Collections.Immutable;
using System.Reflection;
using System.Runtime.Loader;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.Diagnostics;

namespace Qualis.Roslyn;

/// <summary>The Microsoft code analysis rules (CA) shipped with this plugin, exposed as Qualis rules.</summary>
internal sealed class RuleCatalog
{
    /// <summary>Qualis C# rules replaced by a CA rule detecting the same problem with semantic information.</summary>
    private static readonly Dictionary<string, string[]> Supersedes = new(StringComparer.OrdinalIgnoreCase)
    {
        ["CA2200"] = ["csharp:preserve-stack-on-rethrow"],
        ["CA2242"] = ["csharp:no-compare-nan"],
        ["CA3075"] = ["csharp:no-insecure-xml-dtd"],
        ["CA5350"] = ["csharp:no-weak-hash", "csharp:no-weak-cipher"],
        ["CA5351"] = ["csharp:no-weak-hash", "csharp:no-weak-cipher"],
        ["CA5358"] = ["csharp:no-weak-cipher"],
    };

    /// <summary>CA rules overlapping a Qualis rule that covers more APIs: disabled by default to avoid duplicates.</summary>
    private static readonly Dictionary<string, string> Overlaps = new(StringComparer.OrdinalIgnoreCase)
    {
        ["CA2100"] = "csharp:no-sql-injection",
        ["CA2300"] = "csharp:no-insecure-deserializer",
        ["CA2301"] = "csharp:no-insecure-deserializer",
        ["CA5359"] = "csharp:no-certificate-validation-bypass",
    };

    public ImmutableArray<DiagnosticAnalyzer> Analyzers { get; }
    public IReadOnlyDictionary<string, DiagnosticDescriptor> Descriptors { get; }

    /// <summary>The severities Microsoft's "Recommended" analysis mode sets, <c>none</c> included.</summary>
    private readonly IReadOnlyDictionary<string, string> _recommended;

    private RuleCatalog(ImmutableArray<DiagnosticAnalyzer> analyzers, IReadOnlyDictionary<string, DiagnosticDescriptor> descriptors, IReadOnlyDictionary<string, string> recommended)
    {
        Analyzers = analyzers;
        Descriptors = descriptors;
        _recommended = recommended;
    }

    /// <summary>A <c>dotnet_diagnostic.CAxxxx.severity = value</c> line, matched with a time limit.</summary>
    private static readonly Regex SeverityLine = new(
        @"^\s*dotnet_diagnostic\.(CA\d+)\.severity\s*=\s*(\w+)",
        RegexOptions.CultureInvariant,
        TimeSpan.FromSeconds(1));

    /// <summary>Reads the `dotnet_diagnostic.CAxxxx.severity = value` entries.</summary>
    private static Dictionary<string, string> ReadRecommended(string file)
    {
        var result = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);

        foreach (var line in File.ReadLines(file))
        {
            var match = SeverityLine.Match(line);

            if (match.Success)
            {
                result[match.Groups[1].Value] = match.Groups[2].Value;
            }
        }

        return result;
    }

    public static RuleCatalog Load()
    {
        var folder = Path.Combine(AppContext.BaseDirectory, "analyzers");
        var loader = new AnalyzerLoader(folder);
        var analyzers = Directory.GetFiles(folder, "*.dll")
            .OrderBy(f => f, StringComparer.Ordinal)
            .SelectMany(f => AnalyzersOf(f, loader))
            .ToImmutableArray();
        var descriptors = new SortedDictionary<string, DiagnosticDescriptor>(StringComparer.Ordinal);

        foreach (var analyzer in analyzers)
        {
            foreach (var d in analyzer.SupportedDiagnostics)
            {
                if (d.Id.StartsWith("CA", StringComparison.Ordinal) && !descriptors.ContainsKey(d.Id))
                {
                    descriptors[d.Id] = d;
                }
            }
        }

        return new RuleCatalog(analyzers, descriptors, ReadRecommended(Path.Combine(folder, "recommended.globalconfig")));
    }

    /// <summary>The analyzers of a library. One that cannot be loaded is an error: its rules would be missing in silence.</summary>
    internal static ImmutableArray<DiagnosticAnalyzer> AnalyzersOf(string file, IAnalyzerAssemblyLoader loader)
    {
        var reference = new AnalyzerFileReference(file, loader);

        reference.AnalyzerLoadFailed += (_, failure) =>
            throw new InvalidOperationException($"The analyzers of {Path.GetFileName(file)} cannot be loaded: {failure.Message}", failure.Exception);

        return reference.GetAnalyzers(LanguageNames.CSharp);
    }

    public static string RuleId(string diagnosticId) => $"roslyn:{diagnosticId.ToLowerInvariant()}";

    /// <summary>Type of issue from the CA category.</summary>
    private static string TypeOf(DiagnosticDescriptor d) => d.Category switch
    {
        "Security" => "vulnerability",
        "Reliability" or "Usage" => "bug",
        _ => "code-smell",
    };

    /// <summary>Severity by issue type; Microsoft's `error` level and default errors are critical.</summary>
    private string SeverityOf(DiagnosticDescriptor d, string type)
    {
        if (d.DefaultSeverity == DiagnosticSeverity.Error || (_recommended.TryGetValue(d.Id, out var level) && level == "error"))
        {
            return "critical";
        }

        return type switch
        {
            "vulnerability" or "bug" => "major",
            _ => d.Category is "Naming" or "Globalization" or "Documentation" ? "info" : "minor",
        };
    }

    /// <summary>Whether Microsoft's "Recommended" analysis mode for .NET 10 (AnalysisMode=Recommended) turns a rule on.</summary>
    private bool IsRecommended(DiagnosticDescriptor d) => _recommended.TryGetValue(d.Id, out var level) && level != "none";

    /// <summary>
    /// Whether the .NET SDK gives a warning for a rule without any analysis mode. The file of the "Recommended" mode
    /// does not list these rules, because it does not change them.
    /// </summary>
    private bool IsWarningOfTheSdk(DiagnosticDescriptor d) =>
        !_recommended.ContainsKey(d.Id) && d.IsEnabledByDefault && d.DefaultSeverity >= DiagnosticSeverity.Warning;

    /// <summary>Default profile: what the .NET SDK reports in the "Recommended" mode, without the rules that overlap a broader Qualis rule.</summary>
    private bool EnabledByDefault(DiagnosticDescriptor d) =>
        !Overlaps.ContainsKey(d.Id) && (IsRecommended(d) || IsWarningOfTheSdk(d));

    /// <summary>Why a rule is enabled or disabled by default.</summary>
    private string ProfileOf(DiagnosticDescriptor d)
    {
        if (IsWarningOfTheSdk(d))
        {
            return " It is enabled by default because the .NET SDK reports it as a warning by default.";
        }

        return IsRecommended(d)
            ? " It is enabled by default because Microsoft's Recommended analysis mode enables it."
            : " It is not part of Microsoft's Recommended analysis mode, so it is disabled by default.";
    }

    /// <summary>Minutes to fix an issue, by its type.</summary>
    private static int EffortOf(string type) => type switch
    {
        "vulnerability" => 30,
        "bug" => 10,
        _ => 5,
    };

    /// <summary>The Microsoft Learn page of a rule.</summary>
    private static string UrlOf(DiagnosticDescriptor d) => string.IsNullOrEmpty(d.HelpLinkUri)
        ? $"https://learn.microsoft.com/dotnet/fundamentals/code-analysis/quality-rules/{d.Id.ToLowerInvariant()}"
        : d.HelpLinkUri.Replace("http://", "https://", StringComparison.Ordinal);

    /// <summary>Where a rule comes from, why it is enabled or disabled, and the Qualis rules it replaces or overlaps.</summary>
    private string RationaleOf(DiagnosticDescriptor d)
    {
        var rationale = $"This rule is defined and maintained by Microsoft as part of the .NET code analysis rules (category {d.Category}); the linked Microsoft Learn page explains the problem, how to fix it and when to suppress it. Qualis runs the analyzer unchanged, with semantic information from the compiled project.";

        rationale += ProfileOf(d);

        if (Supersedes.TryGetValue(d.Id, out var replaced))
        {
            rationale += $" When enabled it replaces {string.Join(", ", replaced.Select(r => $"`{r}`"))}.";
        }

        if (Overlaps.TryGetValue(d.Id, out var overlap))
        {
            rationale += $" It overlaps with `{overlap}`, which also covers other APIs, so it is disabled by default.";
        }

        return rationale;
    }

    /// <summary>A CA rule as the manifest of a Qualis plugin describes it.</summary>
    private JsonObject ManifestRule(DiagnosticDescriptor d)
    {
        var id = d.Id;
        var type = TypeOf(d);
        var title = d.Title.ToString().Trim().TrimEnd('.');
        var description = d.Description.ToString().Trim();
        var rule = new JsonObject
        {
            ["id"] = RuleId(id),
            ["name"] = string.IsNullOrEmpty(title) ? id : title,
            ["languages"] = new JsonArray("csharp"),
            ["type"] = type,
            ["severity"] = SeverityOf(d, type),
            ["tags"] = new JsonArray("roslyn", d.Category.ToLowerInvariant(), id.ToLowerInvariant()),
            ["enabledByDefault"] = EnabledByDefault(d),
            ["effortMinutes"] = EffortOf(type),
            ["description"] = $"{(string.IsNullOrEmpty(description) ? title : description)} Runs Microsoft rule {id} unchanged.",
            ["rationale"] = RationaleOf(d),
            ["exceptions"] = "Requires the .NET SDK and a project or solution that can be loaded (restored) by MSBuild. Severity overrides in .editorconfig files of the project are honoured by the analyzer.",
            ["references"] = new JsonArray(new JsonObject
            {
                ["publisher"] = "Microsoft Learn",
                ["id"] = id,
                ["title"] = $"{id}: {title}",
                ["url"] = UrlOf(d),
            }),
        };

        if (Supersedes.TryGetValue(id, out var replaced))
        {
            rule["supersedes"] = new JsonArray([.. replaced.Select(r => JsonValue.Create(r))]);
        }

        return rule;
    }

    /// <summary>Every rule of the catalog, in the order of their identifiers.</summary>
    public JsonArray Manifest() => new([.. Descriptors.Values.Select(ManifestRule)]);

    /// <summary>
    /// Loads analyzer assemblies into the default context. One library uses another of the same folder, which is found
    /// there whatever the order in which they are opened.
    /// </summary>
    private sealed class AnalyzerLoader : IAnalyzerAssemblyLoader
    {
        public AnalyzerLoader(string folder)
        {
            AssemblyLoadContext.Default.Resolving += (context, name) =>
            {
                var file = Path.Combine(folder, $"{name.Name}.dll");

                return File.Exists(file) ? context.LoadFromAssemblyPath(file) : null;
            };
        }

        public void AddDependencyLocation(string fullPath)
        {
            // Nothing to keep: the assemblies beside each analyzer are found when they are asked for.
        }

        public Assembly LoadFromPath(string fullPath) => AssemblyLoadContext.Default.LoadFromAssemblyPath(fullPath);
    }
}
