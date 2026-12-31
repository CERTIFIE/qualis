// Qualis rule pack running the Microsoft .NET code analysis rules (CA) with Roslyn.
//
// It implements the Qualis stdio plugin protocol (PluginServer): JSON-RPC 2.0 messages, one per line, on
// stdin/stdout. Anything else written to the console goes to stderr.
using System.Text;
using Qualis.Roslyn;

var output = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false)) { AutoFlush = true, NewLine = "\n" };
var input = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false));

// Libraries must never write to the protocol channel.
Console.SetOut(Console.Error);

await new PluginServer(input, output).RunAsync();
