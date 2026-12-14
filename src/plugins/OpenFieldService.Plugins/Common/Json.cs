using System;
using System.Collections.Generic;
using System.Globalization;
using System.Text;

namespace OpenFieldService.Plugins.Common
{
    /// <summary>A JSON object that keeps its properties in order, as the template's questions are.</summary>
    public sealed class JsonObject
    {
        private readonly List<KeyValuePair<string, object>> _items = new List<KeyValuePair<string, object>>();

        public IEnumerable<KeyValuePair<string, object>> Items => _items;

        public void Add(string key, object value) => _items.Add(new KeyValuePair<string, object>(key, value));

        public bool Has(string key) => _items.Exists(i => i.Key == key);

        /// <summary>The value of the last property with this name, or null.</summary>
        public object this[string key]
        {
            get
            {
                for (var i = _items.Count - 1; i >= 0; i--) if (_items[i].Key == key) return _items[i].Value;
                return null;
            }
        }

        public string Text(string key) => this[key] as string;

        public List<object> Array(string key) => this[key] as List<object>;
    }

    /// <summary>
    /// A small JSON reader for inspection templates and answers (BL17.2, BL17.10). The plugin
    /// sandbox has no JSON library that keeps property order, so this reads the standard grammar
    /// into JsonObject, List&lt;object&gt;, string, double, bool and null.
    /// </summary>
    public static class Json
    {
        public static object Parse(string text)
        {
            if (text == null) throw new FormatException("No JSON.");
            var reader = new Reader(text);
            reader.SkipSpace();
            var value = reader.Value(0);
            reader.SkipSpace();
            if (!reader.AtEnd) throw reader.Error("Unexpected text after the JSON");
            return value;
        }

        /// <summary>A number, string, bool or array as text, the way the analysis rows show it.</summary>
        public static string Scalar(object value)
        {
            switch (value)
            {
                case null: return null;
                case string s: return s;
                case bool b: return b ? "Yes" : "No";
                case double d: return d.ToString("0.##########", CultureInfo.InvariantCulture);
                default: return value.ToString();
            }
        }

        private sealed class Reader
        {
            private readonly string _s;
            private int _i;

            public Reader(string s) { _s = s; }

            public bool AtEnd => _i >= _s.Length;

            public FormatException Error(string what) => new FormatException($"{what} at character {_i + 1}.");

            public void SkipSpace()
            {
                while (_i < _s.Length && (_s[_i] == ' ' || _s[_i] == '\t' || _s[_i] == '\r' || _s[_i] == '\n' || _s[_i] == '﻿')) _i++;
            }

            public object Value(int depth)
            {
                if (depth > 64) throw Error("The JSON is nested too deeply");
                SkipSpace();
                if (AtEnd) throw Error("The JSON ends too early");
                var c = _s[_i];
                if (c == '{') return Object(depth);
                if (c == '[') return List(depth);
                if (c == '"') return String();
                if (c == 't') { Word("true"); return true; }
                if (c == 'f') { Word("false"); return false; }
                if (c == 'n') { Word("null"); return null; }
                if (c == '-' || (c >= '0' && c <= '9')) return Number();
                throw Error($"Unexpected '{c}'");
            }

            private JsonObject Object(int depth)
            {
                var o = new JsonObject();
                _i++;
                SkipSpace();
                if (!AtEnd && _s[_i] == '}') { _i++; return o; }
                while (true)
                {
                    SkipSpace();
                    if (AtEnd || _s[_i] != '"') throw Error("Expected a property name");
                    var key = String();
                    SkipSpace();
                    if (AtEnd || _s[_i] != ':') throw Error("Expected ':'");
                    _i++;
                    o.Add(key, Value(depth + 1));
                    SkipSpace();
                    if (AtEnd) throw Error("The JSON ends inside an object");
                    if (_s[_i] == ',') { _i++; continue; }
                    if (_s[_i] == '}') { _i++; return o; }
                    throw Error("Expected ',' or '}'");
                }
            }

            private List<object> List(int depth)
            {
                var list = new List<object>();
                _i++;
                SkipSpace();
                if (!AtEnd && _s[_i] == ']') { _i++; return list; }
                while (true)
                {
                    list.Add(Value(depth + 1));
                    SkipSpace();
                    if (AtEnd) throw Error("The JSON ends inside a list");
                    if (_s[_i] == ',') { _i++; continue; }
                    if (_s[_i] == ']') { _i++; return list; }
                    throw Error("Expected ',' or ']'");
                }
            }

            private string String()
            {
                var sb = new StringBuilder();
                _i++;
                while (true)
                {
                    if (AtEnd) throw Error("The JSON ends inside a text");
                    var c = _s[_i++];
                    if (c == '"') return sb.ToString();
                    if (c != '\\') { sb.Append(c); continue; }
                    if (AtEnd) throw Error("The JSON ends inside a text");
                    var e = _s[_i++];
                    switch (e)
                    {
                        case '"': sb.Append('"'); break;
                        case '\\': sb.Append('\\'); break;
                        case '/': sb.Append('/'); break;
                        case 'b': sb.Append('\b'); break;
                        case 'f': sb.Append('\f'); break;
                        case 'n': sb.Append('\n'); break;
                        case 'r': sb.Append('\r'); break;
                        case 't': sb.Append('\t'); break;
                        case 'u':
                            if (_i + 4 > _s.Length) throw Error("Incomplete \\u escape");
                            sb.Append((char)int.Parse(_s.Substring(_i, 4), NumberStyles.HexNumber, CultureInfo.InvariantCulture));
                            _i += 4;
                            break;
                        default: throw Error($"Unknown escape \\{e}");
                    }
                }
            }

            private double Number()
            {
                var start = _i;
                if (_s[_i] == '-') _i++;
                while (!AtEnd && "0123456789.eE+-".IndexOf(_s[_i]) >= 0) _i++;
                if (!double.TryParse(_s.Substring(start, _i - start), NumberStyles.Float, CultureInfo.InvariantCulture, out var d)) throw Error("Invalid number");
                return d;
            }

            private void Word(string word)
            {
                if (string.CompareOrdinal(_s, _i, word, 0, word.Length) != 0) throw Error("Unexpected text");
                _i += word.Length;
            }
        }
    }
}
