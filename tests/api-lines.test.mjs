// The API lister of templates/nuget: every change below breaks callers (an old build throws or gives another answer, or a
// recompile fails or gives another answer), so a line has to go. Needs a .NET SDK, no network and no packages.
// node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const LISTER = resolve(dirname(fileURLToPath(import.meta.url)), '../skills/package-modernize/templates/nuget/tests/Golden/ApiList/ApiLines.cs');
const c = (body) => `public class C { ${body} }`;
const BREAKS = {
  'const value': [c('public const int Max = 10;'), c('public const int Max = 20;')],
  'decimal const value': [c('public const decimal Rate = 1.5m;'), c('public const decimal Rate = 2.5m;')],
  'enum value': ['public enum E { A = 1, B = 2 }', 'public enum E { A = 1, B = 3 }'],
  'enum member put in the middle': ['public enum E { A, B }', 'public enum E { A, N, B }'],
  'default value': [c('public static int F(int a = 1) => a;'), c('public static int F(int a = 2) => a;')],
  'optional made required': [c('public static int F(int a = 1) => a;'), c('public static int F(int a) => a;')],
  'optional added': [c('public static int F(int a) => a;'), c('public static int F(int a, int b = 0) => a + b;')],
  'parameter renamed': [c('public static int F(int a) => a;'), c('public static int F(int b) => b;')],
  'parameters of one type swapped': [c('public static string F(string from, string to) => from + to;'), c('public static string F(string to, string from) => from + to;')],
  'ref to out': [c('public static void F(ref int a) { }'), c('public static void F(out int a) { a = 0; }')],
  'in to ref': [c('public static void F(in int a) { }'), c('public static void F(ref int a) { }')],
  'params removed': [c('public static int F(params int[] a) => 1;'), c('public static int F(int[] a) => 1;')],
  'constraint added': [c('public static int F<T>(T a) => 1;'), c('public static int F<T>(T a) where T : class => 1;')],
  'ref return made readonly': [c('int v; public ref int F() => ref v;'), c('int v; public ref readonly int F() => ref v;')],
  'event removed': [c('public event System.Action Done;'), c('')],
  'event type': [c('public event System.Action Done;'), c('public event System.EventHandler Done;')],
  'operator removed': [c('public static C operator +(C a, C b) => a;'), c('')],
  'implicit made explicit': [c('public static implicit operator int(C a) => 7;'), c('public static explicit operator int(C a) => 7;')],
  'protected property removed': [c('protected int Size => 4;'), c('')],
  'protected event removed': [c('protected event System.Action Done;'), c('')],
  'setter made private': [c('public int Size { get; set; }'), c('public int Size { get; private set; }')],
  'set made init': [c('public int Size { get; set; }'), c('public int Size { get; init; }')],
  'member made required': [c('public int Size { get; set; }'), c('public required int Size { get; set; }')],
  'indexer key type': [c('public int this[int i] => 1;'), c('public int this[string i] => 1;')],
  'virtual removed': [c('public virtual int F() => 1;'), c('public int F() => 1;')],
  'virtual made abstract': ['public abstract class C { public virtual int F() => 1; }', 'public abstract class C { public abstract int F(); }'],
  'field made property': [c('public int Size;'), c('public int Size { get; set; }')],
  'field made readonly': [c('public int Size;'), c('public readonly int Size;')],
  'static removed': [c('public static int F() => 1;'), c('public int F() => 1;')],
  'class sealed': ['public class C { }', 'public sealed class C { }'],
  'class made abstract': [c('public C() { }'), 'public abstract class C { public C() { } }'],
  'readonly struct': ['public readonly struct S { }', 'public struct S { }'],
  'readonly method of a struct': ['public struct S { public int V; public readonly int F() => V; }', 'public struct S { public int V; public int F() => ++V; }'],
  'struct made a ref struct': ['public struct S { }', 'public ref struct S { }'],
  'first reference in a struct': ['public struct S { public int V; }', 'public struct S { public int V; object o; }'],
  'variance removed': ['public interface I<out T> { T Get(); }', 'public interface I<T> { T Get(); }'],
  'default body dropped': ['public interface I { int F() => 1; }', 'public interface I { int F(); }'],
  'obsolete as an error': [c('public static int F() => 1;'), c('[System.Obsolete("x", true)] public static int F() => 1;')],
  'static interface method made abstract': ['public interface I { static int F() => 1; }', 'public interface I { static abstract int F(); }'],
  'static default body dropped': ['public interface I { static virtual int F() => 1; }', 'public interface I { static abstract int F(); }'],
  'function pointer signature': ['public unsafe class C { public void F(delegate*<int, void> p) { } }', 'public unsafe class C { public void F(delegate*<long, void> p) { } }'],
  'ref struct no longer allowed': [c('public void F<T>(T a) where T : allows ref struct { }'), c('public void F<T>(T a) { }'), 9],
  'ref struct no longer allowed in a type': ['public class G<T> where T : allows ref struct { }', 'public class G<T> { }', 9],
  'extension member removed': ['public static class X { extension(string s) { public int A => 1; public int B => 2; } }', 'public static class X { extension(string s) { public int A => 1; } }', 10],
  'member of a class nested in a generic one': ['public class O<T> { public class N { public int F() => 1; } }', 'public class O<T> { public class N { } }'],
};
const HARMLESS = {
  'method added': [c(''), c('public int F() => 1;')],
  'setter added': [c('public int Size { get; }'), c('public int Size { get; set; }')],
  'ref struct allowed': [c('public void F<T>(T a) { }'), c('public void F<T>(T a) where T : allows ref struct { }'), 9],
  'extension member added': ['public static class X { extension(string s) { public int A => 1; } }', 'public static class X { extension(string s) { public int A => 1; public int B => 2; } }', 10],
  'class no longer sealed': ['public sealed class C { }', 'public class C { }'],
  'struct made readonly': ['public struct S { }', 'public readonly struct S { }'],
  'method made virtual': [c('public int F() => 1;'), c('public virtual int F() => 1;')],
  'override added': [c(''), c('public override string ToString() => "c";')],
  'parameter added in an overload': [c('public int F(int a) => a;'), c('public int F(int a) => a; public int F(int a, int b) => a + b;')],
};
const sdk = spawnSync('dotnet', ['--version'], { encoding: 'utf8' });
const major = Number((sdk.stdout ?? '').split('.')[0]);

test('ApiLines.cs: a break takes a line away, a gain does not', { skip: major >= 8 ? false : 'no .NET SDK 8 or later' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'pm-api-'));
  try {
    const all = Object.entries({ ...BREAKS, ...HARMLESS }).filter(([, pair]) => major >= (pair[2] ?? 8)); // the SDK that has the syntax
    const lib = [1, 2].map((v) => all.map(([, pair], i) => `namespace V${v}.K${i}_ { ${pair[v - 1]} }`).join('\n')).join('\n');
    writeFileSync(join(dir, 'Lib.cs'), `${lib}\n`);
    writeFileSync(join(dir, 'Main.cs'), 'foreach (var line in ApiLines.List(typeof(Program).Assembly)) System.Console.WriteLine(line);\n');
    writeFileSync(join(dir, 'nuget.config'), '<configuration><packageSources><clear /></packageSources></configuration>\n');
    for (const f of ['Directory.Build.props', 'Directory.Build.targets', 'Directory.Packages.props']) writeFileSync(join(dir, f), '<Project />\n');
    writeFileSync(join(dir, 'list.csproj'), `<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net${major}.0</TargetFramework><LangVersion>latest</LangVersion><AllowUnsafeBlocks>true</AllowUnsafeBlocks>`
      + `<UseAppHost>false</UseAppHost><NuGetAudit>false</NuGetAudit><NoWarn>CS0067;CS0169;CS0649</NoWarn></PropertyGroup><ItemGroup><Compile Include="${LISTER}" /></ItemGroup></Project>\n`);
    mkdirSync(join(dir, 'out'));
    const build = spawnSync('dotnet', ['build', '-c', 'Release', '-v', 'q', '-nodeReuse:false', '-o', join(dir, 'out')], { cwd: dir, encoding: 'utf8', timeout: 180000 });
    assert.equal(build.status, 0, build.stdout + build.stderr);
    const ran = spawnSync('dotnet', [join(dir, 'out', 'list.dll')], { encoding: 'utf8', timeout: 60000 });
    assert.equal(ran.status, 0, ran.stderr);
    const of = (v, i) => ran.stdout.split(/\r?\n/).filter((l) => l.startsWith(`V${v}.K${i}_.`)).map((l) => l.replaceAll(`V${v}.`, ''));
    all.forEach(([name], i) => {
      const [before, after] = [of(1, i), of(2, i)];
      assert.ok(before.length > 0, `${name}: nothing listed`);
      const gone = before.filter((l) => !after.includes(l));
      if (name in BREAKS) assert.ok(gone.length > 0, `${name}: no line went away`);
      else assert.deepEqual(gone, [], `${name}: a line went away`);
    });
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  }
});
