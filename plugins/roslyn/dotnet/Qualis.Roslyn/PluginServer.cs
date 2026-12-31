using System.Reflection;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Qualis.Roslyn;

/// <summary>
/// The Qualis stdio plugin protocol: JSON-RPC 2.0 messages, one per line, read from <c>input</c> and answered on
/// <c>output</c>, until the <c>exit</c> notification or the end of the input.
/// </summary>
internal sealed class PluginServer(TextReader input, TextWriter output)
{
    private static readonly string Version =
        typeof(RuleCatalog).Assembly.GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion.Split('+')[0] ?? "0.0.0";

    private readonly Lock _outputLock = new();
    private RuleCatalog? _catalog;
    private SolutionAnalyzer? _analyzer;

    /// <summary>Answers every request until <c>exit</c> or the end of the input.</summary>
    public async Task RunAsync()
    {
        while (await input.ReadLineAsync() is { } line)
        {
            if (string.IsNullOrWhiteSpace(line))
            {
                continue;
            }

            JsonObject message;

            try
            {
                message = JsonNode.Parse(line)!.AsObject();
            }
            catch (JsonException)
            {
                Send(new JsonObject { ["id"] = null, ["error"] = new JsonObject { ["code"] = -32700, ["message"] = "Invalid JSON" } });
                continue;
            }

            var method = (string?)message["method"];

            if (method == "exit")
            {
                break;
            }

            if (message["id"] is not { } id)
            {
                continue;
            }

            Send(await RespondAsync(id, method, message["params"] as JsonObject ?? []));
        }
    }

    private async Task<JsonObject> RespondAsync(JsonNode id, string? method, JsonObject parameters)
    {
        var response = new JsonObject { ["id"] = id.DeepClone() };

        try
        {
            response["result"] = await HandleAsync(method ?? "", parameters);
        }
        catch (MissingMethodException)
        {
            response["error"] = new JsonObject { ["code"] = -32601, ["message"] = $"Unknown method {method}" };
        }
        catch (Exception ex)
        {
            response["error"] = new JsonObject { ["code"] = -32603, ["message"] = ex.Message };
        }

        return response;
    }

    private void Send(JsonObject message)
    {
        message["jsonrpc"] = "2.0";

        lock (_outputLock)
        {
            output.WriteLine(message.ToJsonString());
        }
    }

    private void Log(string level, string message) =>
        Send(new JsonObject { ["method"] = "log", ["params"] = new JsonObject { ["level"] = level, ["message"] = message } });

    /// <summary>The CA diagnostic ids of the enabled <c>roslyn:</c> rules.</summary>
    internal static HashSet<string> DiagnosticIds(JsonNode? rules) =>
        (rules as JsonArray ?? [])
            .Select(r => (string)r!["id"]!)
            .Where(id => id.StartsWith("roslyn:", StringComparison.Ordinal))
            .Select(id => id["roslyn:".Length..].ToUpperInvariant())
            .ToHashSet(StringComparer.Ordinal);

    private async Task<JsonNode?> HandleAsync(string method, JsonObject parameters)
    {
        switch (method)
        {
            case "initialize":
                return Initialize(parameters);
            case "prepare":
                _analyzer = new SolutionAnalyzer(_catalog ?? RuleCatalog.Load(), Log);
                await _analyzer.PrepareAsync(
                    (string)parameters["baseDir"]!,
                    parameters["options"] as JsonObject ?? [],
                    DiagnosticIds(parameters["rules"]),
                    CancellationToken.None);
                return null;
            case "analyzeFile":
                return AnalyzeFile(parameters);
            case "shutdown":
                return null;
            default:
                throw new MissingMethodException(method);
        }
    }

    private JsonObject Initialize(JsonObject parameters)
    {
        if (parameters["apiVersion"]?.GetValue<int>() != 1)
        {
            throw new ArgumentException("Unsupported plugin API version");
        }

        _catalog = RuleCatalog.Load();

        return new JsonObject
        {
            ["apiVersion"] = 1,
            ["kind"] = "rule-pack",
            ["id"] = "roslyn",
            ["name"] = "Roslyn (.NET code analysis)",
            ["version"] = Version,
            ["description"] = "Runs the Microsoft .NET code analysis rules (CA) with semantic information from the compiled projects.",
            ["homepage"] = "https://learn.microsoft.com/dotnet/fundamentals/code-analysis/overview",
            ["languages"] = new JsonArray(new JsonObject { ["id"] = "csharp", ["name"] = "C#", ["extensions"] = new JsonArray(".cs") }),
            ["rules"] = _catalog.Manifest(),
        };
    }

    private JsonObject AnalyzeFile(JsonObject parameters)
    {
        var path = (string)parameters["file"]!["absolutePath"]!;
        var ruleIds = (parameters["rules"] as JsonArray ?? []).Select(r => (string)r!["id"]!).ToHashSet(StringComparer.Ordinal);
        var issues = new JsonArray(_analyzer?.IssuesFor(path, ruleIds).Select(i => (JsonNode)i.DeepClone()).ToArray() ?? []);

        return new JsonObject { ["issues"] = issues };
    }
}
