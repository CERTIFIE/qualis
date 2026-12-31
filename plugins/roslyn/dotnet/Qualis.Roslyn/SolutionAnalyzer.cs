using System.Collections.Immutable;
using System.Diagnostics;
using System.Globalization;
using System.Text.Json.Nodes;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.Diagnostics;
using Microsoft.CodeAnalysis.MSBuild;

namespace Qualis.Roslyn;

/// <summary>Loads the project or solution with MSBuild and runs the CA analyzers once, in prepare.</summary>
internal sealed class SolutionAnalyzer(RuleCatalog catalog, Action<string, string> log)
{
    private static readonly StringComparer PathComparer =
        OperatingSystem.IsLinux() ? StringComparer.Ordinal : StringComparer.OrdinalIgnoreCase;

    private readonly Dictionary<string, List<JsonObject>> _issues = new(PathComparer);

    /// <summary>How long a <c>dotnet restore</c> may take before it is stopped.</summary>
    internal static readonly TimeSpan RestoreTimeout = TimeSpan.FromMinutes(10);

    /// <summary>How long prepare may take by default (option <c>timeoutMinutes</c>).</summary>
    private const int DefaultTimeoutMinutes = 30;

    /// <summary>
    /// Normalises a path so that the paths of MSBuild and of the host compare equal: the absolute path with every
    /// symbolic link of its existing part resolved (on macOS, for example, temporary folders are links).
    /// </summary>
    public static string Canonical(string path) => Canonical(path, depth: 0);

    /// <summary>The links followed at most while resolving one path, as the operating systems do (ELOOP).</summary>
    private const int MaxLinkDepth = 40;

    private static string Canonical(string path, int depth)
    {
        var full = Path.GetFullPath(path);
        var root = Path.GetPathRoot(full) ?? "";
        var segments = full[root.Length..].Split(Path.DirectorySeparatorChar, StringSplitOptions.RemoveEmptyEntries);
        var current = root;

        for (var i = 0; i < segments.Length; i++)
        {
            current = Path.Combine(current, segments[i]);
            var info = Directory.Exists(current) ? (FileSystemInfo)new DirectoryInfo(current) : new FileInfo(current);

            if (info.Exists && info.LinkTarget is not null && depth < MaxLinkDepth)
            {
                // The target may itself contain links: the rest of the path is resolved again from it.
                var target = info.ResolveLinkTarget(returnFinalTarget: true)?.FullName ?? current;

                return Canonical(Path.Combine([target, .. segments[(i + 1)..]]), depth + 1);
            }
        }

        return current;
    }

    public IReadOnlyList<JsonObject> IssuesFor(string absolutePath, ISet<string> ruleIds) =>
        _issues.TryGetValue(Canonical(absolutePath), out var list)
            ? list.Where(i => ruleIds.Contains((string)i["ruleId"]!)).ToList()
            : [];

    /// <summary>
    /// Loads the targets with MSBuild and runs the analyzers of the enabled rules, within the time limit of the option
    /// <c>timeoutMinutes</c> (default 30).
    /// </summary>
    public async Task PrepareAsync(string baseDir, JsonObject options, ISet<string> enabledDiagnosticIds, CancellationToken token)
    {
        var minutes = options["timeoutMinutes"]?.GetValue<int>() ?? DefaultTimeoutMinutes;
        using var limit = CancellationTokenSource.CreateLinkedTokenSource(token);

        limit.CancelAfter(TimeSpan.FromMinutes(minutes));

        try
        {
            await AnalyseAsync(baseDir, options, enabledDiagnosticIds, limit.Token);
        }
        catch (OperationCanceledException) when (!token.IsCancellationRequested)
        {
            throw new TimeoutException($"The Roslyn analysis took longer than {minutes} minutes (option timeoutMinutes)");
        }
    }

    private async Task AnalyseAsync(string baseDir, JsonObject options, ISet<string> enabledDiagnosticIds, CancellationToken token)
    {
        var targets = FindTargets(baseDir, options);
        if (targets.Count == 0)
        {
            throw new InvalidOperationException($"No .slnx, .sln or .csproj file found in {baseDir}");
        }

        if (options["restore"]?.GetValue<bool>() != false)
        {
            await RestoreIfNeededAsync(baseDir, targets, token);
        }

        var analyzers = catalog.Analyzers
            .Where(a => a.SupportedDiagnostics.Any(d => enabledDiagnosticIds.Contains(d.Id)))
            .ToImmutableArray();
        if (analyzers.IsEmpty)
        {
            return;
        }

        using var workspace = await OpenWorkspaceAsync(baseDir, targets, token);
        var projects = workspace.CurrentSolution.Projects.Where(p => p.Language == LanguageNames.CSharp).ToList();
        if (projects.Count == 0)
        {
            throw new InvalidOperationException("No C# project could be loaded by MSBuild");
        }

        var severities = catalog.Descriptors.Keys.ToImmutableDictionary(
            id => id,
            id => enabledDiagnosticIds.Contains(id) ? ReportDiagnostic.Warn : ReportDiagnostic.Suppress);
        var seen = new HashSet<string>(StringComparer.Ordinal);
        foreach (var project in projects)
        {
            foreach (var diagnostic in await AnalyseProjectAsync(WithoutSdkAnalysisLevel(project), analyzers, severities, token))
            {
                if (enabledDiagnosticIds.Contains(diagnostic.Id) && diagnostic.Location.IsInSource)
                {
                    Record(diagnostic, seen);
                }
            }
        }
    }

    /// <summary>Loads the solutions and projects into an MSBuild workspace; a target that fails to load is logged.</summary>
    private async Task<MSBuildWorkspace> OpenWorkspaceAsync(string baseDir, IReadOnlyList<string> targets, CancellationToken token)
    {
        var workspace = MSBuildWorkspace.Create();
        workspace.RegisterWorkspaceFailedHandler(e =>
        {
            if (e.Diagnostic.Kind == WorkspaceDiagnosticKind.Failure)
            {
                log("warning", e.Diagnostic.Message);
            }
        });
        foreach (var target in targets)
        {
            try
            {
                if (!target.EndsWith(".csproj", StringComparison.OrdinalIgnoreCase))
                {
                    await workspace.OpenSolutionAsync(target, cancellationToken: token);
                }
                else if (!workspace.CurrentSolution.Projects.Any(p => PathComparer.Equals(p.FilePath, target)))
                {
                    await workspace.OpenProjectAsync(target, cancellationToken: token);
                }
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                log("warning", $"Cannot load {Path.GetRelativePath(baseDir, target)}: {ex.Message}");
            }
        }

        return workspace;
    }

    /// <summary>The diagnostics of the analyzers on one project, with only the enabled rules reported.</summary>
    private async Task<ImmutableArray<Diagnostic>> AnalyseProjectAsync(
        Project project,
        ImmutableArray<DiagnosticAnalyzer> analyzers,
        ImmutableDictionary<string, ReportDiagnostic> severities,
        CancellationToken token)
    {
        var compilation = await project.GetCompilationAsync(token);
        if (compilation is null)
        {
            return [];
        }

        var errors = compilation.GetDiagnostics(token).Count(d => d.Severity == DiagnosticSeverity.Error);
        if (errors > 0)
        {
            log("warning", $"{project.Name}: {errors} compiler error(s); results for this project may be incomplete");
        }

        compilation = compilation.WithOptions(compilation.Options.WithSpecificDiagnosticOptions(
            compilation.Options.SpecificDiagnosticOptions.SetItems(severities)));
        var withAnalyzers = compilation.WithAnalyzers(analyzers, new CompilationWithAnalyzersOptions(
            project.AnalyzerOptions,
            onAnalyzerException: (ex, analyzer, _) => log("warning", $"{analyzer.GetType().Name} failed: {ex.Message}"),
            concurrentAnalysis: true,
            logAnalyzerExecutionTime: false));

        return await withAnalyzers.GetAnalyzerDiagnosticsAsync(token);
    }

    /// <summary>
    /// Adds a diagnostic to the issues of its file, once: multi-targeted projects compile the same file once per target
    /// framework.
    /// </summary>
    private void Record(Diagnostic diagnostic, HashSet<string> seen)
    {
        var path = Canonical(diagnostic.Location.SourceTree!.FilePath);
        var span = diagnostic.Location.GetLineSpan();
        var (startLine, startColumn) = (span.StartLinePosition.Line + 1, span.StartLinePosition.Character + 1);
        var (endLine, endColumn) = (span.EndLinePosition.Line + 1, span.EndLinePosition.Character + 1);
        if (endLine < startLine || (endLine == startLine && endColumn <= startColumn))
        {
            (endLine, endColumn) = (startLine, startColumn + 1);
        }

        var message = diagnostic.GetMessage(CultureInfo.InvariantCulture);
        if (!seen.Add($"{diagnostic.Id}|{path}|{startLine}|{startColumn}|{message}"))
        {
            return;
        }

        if (!_issues.TryGetValue(path, out var list))
        {
            _issues[path] = list = [];
        }

        list.Add(new JsonObject
        {
            ["ruleId"] = RuleCatalog.RuleId(diagnostic.Id),
            ["message"] = message,
            ["range"] = new JsonObject { ["startLine"] = startLine, ["startColumn"] = startColumn, ["endLine"] = endLine, ["endColumn"] = endColumn },
        });
    }

    /// <summary>
    /// Removes the analysis-level configuration injected by the SDK, which would
    /// disable most CA rules; the project's own .editorconfig files are kept.
    /// </summary>
    private static Project WithoutSdkAnalysisLevel(Project project)
    {
        var sdkConfigs = project.AnalyzerConfigDocuments
            .Where(d => d.FilePath is { } p && (Path.GetFileName(p).StartsWith("analysislevel", StringComparison.OrdinalIgnoreCase) || p.Contains("Microsoft.CodeAnalysis.NetAnalyzers", StringComparison.OrdinalIgnoreCase)))
            .Select(d => d.Id)
            .ToList();
        foreach (var id in sdkConfigs)
        {
            project = project.RemoveAnalyzerConfigDocument(id);
        }

        return project;
    }

    internal static List<string> FindTargets(string baseDir, JsonObject options)
    {
        if (options["solution"]?.GetValue<string>() is { } solution)
        {
            return [InsideBaseDir(baseDir, solution)];
        }

        if (options["projects"] is JsonArray projects)
        {
            return projects.Select(p => InsideBaseDir(baseDir, p!.GetValue<string>())).ToList();
        }

        var root = Directory.GetFiles(baseDir, "*.slnx").Concat(Directory.GetFiles(baseDir, "*.sln")).ToList();
        if (root.Count > 0)
        {
            return [root.Order(StringComparer.Ordinal).First()];
        }

        return Enumerate(baseDir, "*.csproj").Order(StringComparer.Ordinal).ToList();
    }

    /// <summary>The absolute path of a target the options name, which must be inside the analysed folder.</summary>
    private static string InsideBaseDir(string baseDir, string relativePath)
    {
        var root = Path.GetFullPath(baseDir);
        var target = Path.GetFullPath(Path.Combine(root, relativePath));
        var relative = Path.GetRelativePath(root, target);

        if (relative == ".." || relative.StartsWith(".." + Path.DirectorySeparatorChar, StringComparison.Ordinal) || Path.IsPathRooted(relative))
        {
            throw new ArgumentException($"{relativePath} is outside the analysed folder");
        }

        return target;
    }

    private static readonly HashSet<string> SkippedFolders = new(StringComparer.OrdinalIgnoreCase) { "bin", "obj", "node_modules", ".git", ".qualis" };

    private static IEnumerable<string> Enumerate(string dir, string pattern)
    {
        foreach (var file in Directory.EnumerateFiles(dir, pattern))
        {
            yield return file;
        }

        foreach (var sub in Directory.EnumerateDirectories(dir))
        {
            if (SkippedFolders.Contains(Path.GetFileName(sub)))
            {
                continue;
            }

            foreach (var file in Enumerate(sub, pattern))
            {
                yield return file;
            }
        }
    }

    private async Task RestoreIfNeededAsync(string baseDir, List<string> targets, CancellationToken token)
    {
        var unrestored = Enumerate(baseDir, "*.csproj")
            .Where(p => !File.Exists(Path.Combine(Path.GetDirectoryName(p)!, "obj", "project.assets.json")))
            .ToList();
        if (unrestored.Count == 0)
        {
            return;
        }

        var dotnet = Executables.Find("dotnet");

        if (dotnet is null)
        {
            log("warning", "dotnet restore skipped: the dotnet command was not found in the folders of PATH");
            return;
        }

        foreach (var target in targets)
        {
            await RestoreAsync(dotnet, baseDir, target, token);
        }
    }

    private async Task RestoreAsync(string dotnet, string baseDir, string target, CancellationToken token)
    {
        log("info", $"Restoring {Path.GetRelativePath(baseDir, target)} (dotnet restore)");
        var info = new ProcessStartInfo(dotnet, ["restore", target, "--nologo", "-v", "q"])
        {
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            WorkingDirectory = baseDir,
        };
        using var process = Process.Start(info)!;
        using var limit = CancellationTokenSource.CreateLinkedTokenSource(token);

        limit.CancelAfter(RestoreTimeout);

        try
        {
            // Both streams are read at the same time: reading one to its end first would block when the other fills.
            var output = process.StandardOutput.ReadToEndAsync(limit.Token);
            var error = process.StandardError.ReadToEndAsync(limit.Token);

            await Task.WhenAll(output, error, process.WaitForExitAsync(limit.Token));

            if (process.ExitCode != 0)
            {
                log("warning", $"dotnet restore failed for {Path.GetFileName(target)}: {(await output + await error).Trim()}");
            }
        }
        catch (OperationCanceledException) when (!token.IsCancellationRequested)
        {
            process.Kill(entireProcessTree: true);
            log("warning", $"dotnet restore of {Path.GetFileName(target)} stopped after {RestoreTimeout.TotalMinutes} minutes");
        }
    }
}
