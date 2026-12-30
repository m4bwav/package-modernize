// TEMPLATE (package-modernize), from RandomNameGeneratorLibrary 2.2.0 (2026-09-28; L-092 `api-list-protected-members`).
// Lists the public API of the published {{PACKAGE_ID}} {{OLD_VERSION}} by reflection (package-modernize, Phase 0).
// ApiLines.cs says what becomes a line; the test project links that same file. Usage: dotnet run -- <output.txt>

using System;
using System.IO;
using System.Linq;
using System.Text;
using {{NAMESPACE}};

public static class Program
{
    public static int Main(string[] args)
    {
        var lines = ApiLines.List(typeof({{ANY_PUBLIC_TYPE}}).Assembly);
        var header = new[]
        {
            "# Public API of the published {{PACKAGE_ID}} {{OLD_VERSION}} (lib/" + (Environment.Version.Major >= 5 ? "{{NET_TFM}}" : "{{FRAMEWORK_TFM}}") + "/{{ASSEMBLY}}.dll from nuget.org),",
            "# listed by reflection on " + DateTime.UtcNow.ToString("yyyy-MM-dd") + " with tests/Golden/ApiList. The tests check every line still exists and nothing was",
            "# added without a plan decision. Parameter names are listed because callers use them in named arguments.",
        };
        File.WriteAllText(args[0], string.Join("\n", header.Concat(lines)) + "\n", new UTF8Encoding(false));
        Console.Error.WriteLine("wrote " + lines.Count + " lines");
        return 0;
    }
}
