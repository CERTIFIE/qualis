using System.Text.Json.Nodes;

namespace Qualis.Roslyn.Tests;

/// <summary>Tests of <see cref="PluginServer"/>: the stdio protocol, message by message.</summary>
public sealed class PluginServerTests
{
    /// <summary>Sends the lines to a server and returns the messages it wrote.</summary>
    private static async Task<List<JsonObject>> Converse(params string[] lines)
    {
        using var input = new StringReader(string.Join("\n", lines));
        await using var output = new StringWriter();

        await new PluginServer(input, output).RunAsync();

        return output.ToString()
            .Split('\n', StringSplitOptions.RemoveEmptyEntries)
            .Select(line => JsonNode.Parse(line)!.AsObject())
            .ToList();
    }

    private static string Request(int id, string method, JsonObject? parameters = null) =>
        new JsonObject { ["jsonrpc"] = "2.0", ["id"] = id, ["method"] = method, ["params"] = parameters ?? [] }.ToJsonString();

    /// <summary>Initialize answers with the manifest.</summary>
[Fact]
    public async Task InitializeAnswersWithTheManifest()
    {
        var replies = await Converse(Request(1, "initialize", new JsonObject { ["apiVersion"] = 1 }));

        var result = replies.Single()["result"]!;
        Assert.Equal("2.0", (string?)replies[0]["jsonrpc"]);
        Assert.Equal(1, (int?)replies[0]["id"]);
        Assert.Equal("roslyn", (string?)result["id"]);
        Assert.Equal("rule-pack", (string?)result["kind"]);
        Assert.NotEmpty(result["rules"]!.AsArray());
    }

    /// <summary>An unsupported API version is an internal error.</summary>
[Fact]
    public async Task AnUnsupportedApiVersionIsAnInternalError()
    {
        var replies = await Converse(Request(1, "initialize", new JsonObject { ["apiVersion"] = 2 }));

        Assert.Equal(-32603, (int?)replies.Single()["error"]!["code"]);
        Assert.Equal("Unsupported plugin API version", (string?)replies[0]["error"]!["message"]);
    }

    /// <summary>An unknown method is method not found.</summary>
[Fact]
    public async Task AnUnknownMethodIsMethodNotFound()
    {
        var replies = await Converse(Request(7, "rename"));

        Assert.Equal(-32601, (int?)replies.Single()["error"]!["code"]);
        Assert.Equal("Unknown method rename", (string?)replies[0]["error"]!["message"]);
    }

    /// <summary>Invalid JSON is a parse error and the conversation goes on.</summary>
[Fact]
    public async Task InvalidJsonIsAParseErrorAndTheConversationGoesOn()
    {
        var replies = await Converse("{not json", Request(2, "shutdown"));

        Assert.Equal(-32700, (int?)replies[0]["error"]!["code"]);
        Assert.Null(replies[0]["id"]);
        Assert.Equal(2, (int?)replies[1]["id"]);
    }

    /// <summary>Blank lines and notifications are not answered.</summary>
[Fact]
    public async Task BlankLinesAndNotificationsAreNotAnswered()
    {
        var replies = await Converse("", "   ", new JsonObject { ["jsonrpc"] = "2.0", ["method"] = "log" }.ToJsonString());

        Assert.Empty(replies);
    }

    /// <summary>Exit ends the conversation.</summary>
[Fact]
    public async Task ExitEndsTheConversation()
    {
        var replies = await Converse(Request(1, "shutdown"), """{"jsonrpc":"2.0","method":"exit"}""", Request(2, "shutdown"));

        Assert.Equal(1, (int?)replies.Single()["id"]);
    }

    /// <summary>AnalyzeFile before prepare finds no issues.</summary>
[Fact]
    public async Task AnalyzeFileBeforePrepareFindsNoIssues()
    {
        var parameters = new JsonObject
        {
            ["file"] = new JsonObject { ["absolutePath"] = "/nowhere/a.cs" },
            ["rules"] = new JsonArray(new JsonObject { ["id"] = "roslyn:ca1822" }),
        };

        var replies = await Converse(Request(3, "analyzeFile", parameters));

        Assert.Empty(replies.Single()["result"]!["issues"]!.AsArray());
    }

    /// <summary>Prepare reports a folder without projects.</summary>
[Fact]
    public async Task PrepareReportsAFolderWithoutProjects()
    {
        using var dir = new TempDirectory();
        var parameters = new JsonObject
        {
            ["baseDir"] = dir.Path,
            ["rules"] = new JsonArray(new JsonObject { ["id"] = "roslyn:ca1822" }),
        };

        var replies = await Converse(Request(4, "prepare", parameters));

        Assert.Equal(-32603, (int?)replies.Single()["error"]!["code"]);
    }

    /// <summary>Diagnostic ids keep only the roslyn: rules in upper case.</summary>
[Fact]
    public void DiagnosticIdsKeepOnlyTheRoslynRulesInUpperCase()
    {
        var rules = new JsonArray(new JsonObject { ["id"] = "roslyn:ca1822" }, new JsonObject { ["id"] = "csharp:no-eval" });

        Assert.Equal(["CA1822"], PluginServer.DiagnosticIds(rules));
        Assert.Empty(PluginServer.DiagnosticIds(null));
    }
}
