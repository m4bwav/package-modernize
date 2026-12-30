// TEMPLATE (package-modernize), from the listers of three finished runs, widened on 2026-12-30 (C-20261230-1): each kind of
// line below was added because a change that breaks callers left the old list the same.
// Turns an assembly's public API into lines of text by reflection. Two programs use this one file: ApiList writes the lines
// of the PUBLISHED version to a text file, and the test project links it (<Compile Include="../Golden/ApiList/ApiLines.cs" />)
// and checks that every line is still there. A second copy of the logic would drift.
//
// How to read a missing line: something a caller may rely on is gone or different.
// A gain that takes nothing away (a setter, a class no longer sealed, a struct made readonly) is a line of its own, so it
// only adds. Three harmless changes still show as gone: a member moved to a base class, a constraint or `abstract` lifted, and
// a type moved to another assembly that this one forwards to.
// Not in the list: nullable annotations, tuple element names, `dynamic`, the notnull constraint, `scoped`, attributes such as
// CallerMemberName, exceptions. .NET Framework reads a function pointer as IntPtr, so only a list written on .NET 8+ has it.
// Write and compare a list on one runtime: the framework's own base types bring other interfaces on another.

#nullable enable

using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Reflection;
using System.Text.RegularExpressions;

internal static class ApiLines
{
    private const BindingFlags Declared = BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.Instance | BindingFlags.Static | BindingFlags.DeclaredOnly;

    internal static List<string> List(Assembly asm)
    {
        var lines = new List<string>();
        foreach (var t in Types(asm).Where(Visible))
        {
            if (t.IsEnum)
            {
                AddEnum(t, lines);
            }
            else
            {
                AddType(t, lines);
            }
        }

        lines.Sort(StringComparer.Ordinal);
        return lines;
    }

    private static Type[] Types(Assembly asm)
    {
        try
        {
            return asm.GetTypes();
        }
        catch (ReflectionTypeLoadException e)
        {
            // Its own message names nothing. A short list would pass for a small API, so stop.
            var why = e.LoaderExceptions.Where(x => x != null).Select(x => x!.Message).Distinct();
            throw new InvalidOperationException("Cannot list " + asm.GetName().Name + ": put what it needs beside it. " + string.Join(" ", why), e);
        }
    }

    private static void AddEnum(Type t, List<string> lines)
    {
        // Callers compile the number in, not the name.
        lines.Add(Name(t) + " type enum : " + Name(Enum.GetUnderlyingType(t)) + Obsolete(t));
        foreach (var f in t.GetFields(BindingFlags.Public | BindingFlags.Static))
        {
            lines.Add(Name(t) + " value " + f.Name + " = " + Literal(f.GetRawConstantValue()) + Obsolete(f));
        }
    }

    private static void AddType(Type t, List<string> lines)
    {
        var self = Name(t);
        var refStruct = Has(t, "System.Runtime.CompilerServices.IsByRefLikeAttribute");
        var kind = t.IsInterface ? "interface" : t.IsValueType ? (refStruct ? "ref struct" : "struct") : t.IsAbstract && t.IsSealed ? "static class" : "class";
        lines.Add(self + " type " + kind + Constraints(t.GetGenericArguments()) + Obsolete(t));
        if (t.BaseType != null && t.BaseType != typeof(object))
        {
            lines.Add(self + " base " + Name(t.BaseType));
        }

        var constructors = t.GetConstructors(Declared).Where(c => !c.IsStatic && Reachable(c)).ToList();
        if (t.IsClass && !t.IsSealed && constructors.Count > 0)
        {
            lines.Add(self + " lets others derive from it");
        }

        if (t.IsClass && !t.IsAbstract && constructors.Any(c => c.IsPublic))
        {
            lines.Add(self + " can be created with new");
        }

        foreach (var i in t.GetInterfaces().Where(Visible))
        {
            lines.Add(self + " implements " + Name(i));
        }

        foreach (var a in t.GetGenericArguments().Where(a => (a.GenericParameterAttributes & GenericParameterAttributes.VarianceMask) != 0))
        {
            lines.Add(self + " varies " + ((a.GenericParameterAttributes & GenericParameterAttributes.Covariant) != 0 ? "out " : "in ") + a.Name);
        }

        AddRefStructs(self, "", t.GetGenericArguments(), lines);

        var readOnly = t.IsValueType && Has(t, "System.Runtime.CompilerServices.IsReadOnlyAttribute");
        if (readOnly)
        {
            lines.Add(self + " is readonly");
        }

        if (t.IsValueType && !t.IsGenericType && HoldsNoReference(t))
        {
            lines.Add(self + " fits unmanaged");
        }

        // Protected members count too: a caller's subclass of a public unsealed class uses them.
        foreach (var c in constructors)
        {
            lines.Add(self + " constructor " + Access(c) + ".ctor(" + Params(c.GetParameters()) + ")" + Obsolete(c));
        }

        // Operators and conversions have special names (op_Addition); property and event accessors are listed below.
        foreach (var m in t.GetMethods(Declared).Where(m => Reachable(m) && (!m.IsSpecialName || m.Name.StartsWith("op_", StringComparison.Ordinal))))
        {
            var args = m.IsGenericMethodDefinition ? m.GetGenericArguments() : new Type[0];
            var ext = Has(m, "System.Runtime.CompilerServices.ExtensionAttribute");
            var call = m.Name + (args.Length > 0 ? "<" + string.Join(", ", args.Select(a => a.Name)) + ">" : "") + "(" + Params(m.GetParameters()) + ")";
            lines.Add(self + " method " + Modifiers(m) + (ext ? "extension " : "") + Returned(m.ReturnParameter) + " " + call + Constraints(args) + Obsolete(m));
            AddPromises(self, call, m, readOnly, lines);
            AddRefStructs(self, " in " + call, args, lines);
        }

        foreach (var p in t.GetProperties(Declared))
        {
            var get = p.GetGetMethod(true);
            var set = p.GetSetMethod(true);
            get = get != null && Reachable(get) ? get : null;
            set = set != null && Reachable(set) ? set : null;
            var any = get ?? set;
            if (any == null)
            {
                continue;
            }

            // An init-only setter is not a set (L-113 `api-list-init-accessors`): the modreq tells them apart.
            var init = set != null && set.ReturnParameter.GetRequiredCustomModifiers().Any(x => x.FullName == "System.Runtime.CompilerServices.IsExternalInit");
            var index = p.GetIndexParameters();
            var call = p.Name + (index.Length > 0 ? "[" + Params(index) + "]" : "");
            var required = Has(p, "System.Runtime.CompilerServices.RequiredMemberAttribute") ? "required " : "";
            var type = get != null ? Returned(get.ReturnParameter) : Name(p.PropertyType);
            var stem = self + " property " + (any.IsStatic ? "static " : "") + (any.IsAbstract && !t.IsInterface ? "abstract " : "") + required + type + " " + call;
            if (get != null)
            {
                lines.Add(stem + " { " + Access(get) + "get; }" + Obsolete(p));
            }

            if (set != null)
            {
                lines.Add(stem + " { " + Access(set) + (init ? "init; }" : "set; }") + Obsolete(p));
            }

            AddPromises(self, call, any, readOnly, lines);
        }

        foreach (var e in t.GetEvents(Declared))
        {
            var add = e.GetAddMethod(true);
            if (add != null && Reachable(add))
            {
                lines.Add(self + " event " + Modifiers(add) + Name(e.EventHandlerType!) + " " + e.Name + Obsolete(e));
                AddPromises(self, e.Name, add, readOnly, lines);
            }
        }

        foreach (var f in t.GetFields(Declared).Where(f => f.IsPublic || f.IsFamily || f.IsFamilyOrAssembly))
        {
            // Callers compile the value of a const in; a decimal const is a static readonly field with an attribute.
            var constant = f.IsLiteral ? f.GetRawConstantValue() : null;
            var number = f.GetCustomAttributes(false).OfType<System.Runtime.CompilerServices.DecimalConstantAttribute>().FirstOrDefault();
            var value = f.IsLiteral ? " = " + Literal(constant) : number != null ? " = " + Literal(number.Value) : "";
            var required = Has(f, "System.Runtime.CompilerServices.RequiredMemberAttribute") ? "required " : "";
            lines.Add(self + " field " + (f.IsPublic ? "" : "protected ") + (f.IsStatic ? "static " : "") + (f.IsLiteral ? "const " : "") + required + Name(f.FieldType) + " " + f.Name + value + Obsolete(f));
            if (!f.IsLiteral && !f.IsInitOnly)
            {
                lines.Add(self + " lets callers assign " + f.Name);
            }
        }
    }

    // What a caller may rely on beyond the signature; each is lost without the signature changing.
    private static void AddPromises(string self, string call, MethodBase m, bool readOnlyStruct, List<string> lines)
    {
        var t = m.DeclaringType!;
        if (t.IsInterface)
        {
            // A static member too: `static abstract` in its place breaks the callers of I.F().
            if (!m.IsAbstract)
            {
                lines.Add(self + " has a default body for " + call);
            }
        }
        else if (m.IsVirtual && !m.IsFinal && !t.IsSealed)
        {
            lines.Add(self + " lets a subclass override " + call);
        }

        if (t.IsValueType && !m.IsStatic && !readOnlyStruct && Has(m, "System.Runtime.CompilerServices.IsReadOnlyAttribute"))
        {
            lines.Add(self + " does not change in " + call);
        }
    }

    // `allows ref struct` gives callers more, so it is a line that can go and not a part of the constraints.
    private static void AddRefStructs(string self, string where, Type[] args, List<string> lines)
    {
        foreach (var a in args.Where(a => a.IsGenericParameter && ((int)a.GenericParameterAttributes & 0x20) != 0))
        {
            lines.Add(self + " takes a ref struct as " + a.Name + where);
        }
    }

    private static bool Visible(Type t)
    {
        return t.IsNested ? (t.IsNestedPublic || t.IsNestedFamily || t.IsNestedFamORAssem) && Visible(t.DeclaringType!) : t.IsPublic;
    }

    private static bool Reachable(MethodBase m)
    {
        return m.IsPublic || m.IsFamily || m.IsFamilyOrAssembly;
    }

    private static string Access(MethodBase m)
    {
        return m.IsPublic ? "" : "protected ";
    }

    private static string Modifiers(MethodBase m)
    {
        return Access(m) + (m.IsStatic ? "static " : "") + (m.IsAbstract && !m.DeclaringType!.IsInterface ? "abstract " : "");
    }

    // By name: the compiler puts its own copy of these attributes into an assembly for an older framework.
    private static bool Has(MemberInfo m, string attribute)
    {
        return m.GetCustomAttributesData().Any(a => a.Constructor.DeclaringType!.FullName == attribute);
    }

    private static string Obsolete(MemberInfo m)
    {
        // Has "required" members or is a ref struct: the compiler itself writes an Obsolete error for older compilers.
        var o = m.GetCustomAttributes(typeof(ObsoleteAttribute), false).OfType<ObsoleteAttribute>().FirstOrDefault();
        var own = Has(m, "System.Runtime.CompilerServices.CompilerFeatureRequiredAttribute") || Has(m, "System.Runtime.CompilerServices.IsByRefLikeAttribute");
        return o != null && o.IsError && !own ? " [obsolete, an error]" : "";
    }

    private static bool HoldsNoReference(Type t)
    {
        return t.IsPrimitive || t.IsEnum || t.IsPointer
            || (t.IsValueType && t.GetFields(BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.Instance).All(f => HoldsNoReference(f.FieldType)));
    }

    private static string Constraints(Type[] args)
    {
        var all = "";
        foreach (var a in args.Where(a => a.IsGenericParameter))
        {
            var g = a.GenericParameterAttributes;
            var isStruct = (g & GenericParameterAttributes.NotNullableValueTypeConstraint) != 0;
            var parts = new List<string>();
            if (isStruct)
            {
                parts.Add(Has(a, "System.Runtime.CompilerServices.IsUnmanagedAttribute") ? "unmanaged" : "struct");
            }

            if ((g & GenericParameterAttributes.ReferenceTypeConstraint) != 0)
            {
                parts.Add("class");
            }

            parts.AddRange(a.GetGenericParameterConstraints().Where(c => c != typeof(ValueType)).Select(Name).OrderBy(n => n, StringComparer.Ordinal));
            if (!isStruct && (g & GenericParameterAttributes.DefaultConstructorConstraint) != 0)
            {
                parts.Add("new()");
            }

            all += parts.Count > 0 ? " where " + a.Name + " : " + string.Join(", ", parts) : "";
        }

        return all;
    }

    private static string Returned(ParameterInfo p)
    {
        var readOnly = p.ParameterType.IsByRef && p.GetRequiredCustomModifiers().Any(x => x.FullName == "System.Runtime.InteropServices.InAttribute");
        return readOnly ? "ref readonly " + Name(p.ParameterType.GetElementType()!) : Name(p.ParameterType);
    }

    private static string Params(ParameterInfo[] all)
    {
        return string.Join(", ", all.Select(p =>
        {
            var data = p.GetCustomAttributesData().Select(a => a.Constructor.DeclaringType!.FullName).ToList();
            var type = p.ParameterType;
            var how = "";
            if (type.IsByRef)
            {
                how = data.Contains("System.Runtime.CompilerServices.RequiresLocationAttribute") ? "ref readonly "
                    : data.Contains("System.Runtime.CompilerServices.IsReadOnlyAttribute") ? "in "
                    : p.IsOut ? "out " : "ref ";
                type = type.GetElementType()!;
            }
            else if (data.Contains("System.ParamArrayAttribute") || data.Contains("System.Runtime.CompilerServices.ParamCollectionAttribute"))
            {
                how = "params ";
            }

            return how + Name(type) + " " + p.Name + (p.HasDefaultValue ? " = " + Default(p.DefaultValue, type) : p.IsOptional ? " = ?" : "");
        }));
    }

    private static string Default(object? value, Type type)
    {
        return value == null && type.IsValueType && Nullable.GetUnderlyingType(type) == null ? "default" : Literal(value);
    }

    // The same text under every culture and on every runtime.
    private static string Literal(object? value)
    {
        switch (value)
        {
            case null:
                return "null";
            case string s:
                return "\"" + Escape(s) + "\"";
            case char c:
                return "'" + Escape(c.ToString()) + "'";
            case bool b:
                return b ? "true" : "false";
            case Enum e:
                return Literal(Convert.ChangeType(e, Enum.GetUnderlyingType(e.GetType()), CultureInfo.InvariantCulture));
            case double d:
                return d.ToString("R", CultureInfo.InvariantCulture);
            case float f:
                return f.ToString("R", CultureInfo.InvariantCulture);
            case IFormattable n:
                return n.ToString(null, CultureInfo.InvariantCulture);
            default:
                return value.ToString() ?? "";
        }
    }

    private static string Escape(string s)
    {
        return string.Concat(s.Select(c => c == '\\' || c == '"' ? "\\" + c : c < ' ' || c > '~' ? "\\u" + ((int)c).ToString("x4", CultureInfo.InvariantCulture) : c.ToString()));
    }

    private static string Name(Type t)
    {
        if (t.IsGenericParameter)
        {
            return t.Name;
        }

        if (t.IsByRef)
        {
            return "ref " + Name(t.GetElementType()!);
        }

        if (t.IsPointer)
        {
            return Name(t.GetElementType()!) + "*";
        }

        if (t.IsArray)
        {
            return Name(t.GetElementType()!) + "[" + new string(',', t.GetArrayRank() - 1) + "]";
        }

        if (t.IsGenericType)
        {
            var def = t.GetGenericTypeDefinition();
            if (def == typeof(Nullable<>))
            {
                return Name(t.GetGenericArguments()[0]) + "?";
            }

            // Outer<T>.Inner has no arity mark of its own, but it does have the T.
            return Regex.Replace(def.FullName ?? def.Name, "`[0-9]+", "") + "<" + string.Join(", ", t.GetGenericArguments().Select(Name)) + ">";
        }

        // A function pointer has neither a full name nor a name.
        return t.FullName ?? (t.Name.Length > 0 ? t.Name : t.ToString());
    }
}
