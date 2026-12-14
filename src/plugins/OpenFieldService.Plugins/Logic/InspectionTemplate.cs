using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using OpenFieldService.Plugins.Common;

namespace OpenFieldService.Plugins.Logic
{
    /// <summary>One question of a template, or one column of a repeating table, as the analysis rows see it.</summary>
    public sealed class TemplateQuestion
    {
        /// <summary>The name for Inspection Question: "pressure", or "table.column" for a column.</summary>
        public string Name;
        /// <summary>The key of the answer: the question's name, or the column's name inside a table row.</summary>
        public string Key;
        /// <summary>The repeating table's name for a column, otherwise null.</summary>
        public string TableName;
        public string Title;
        public int Type;
        /// <summary>Choice value → text, for choice questions.</summary>
        public Dictionary<string, string> Choices;
        /// <summary>True when every choice value is a number, such as a rating from 1 to 6.</summary>
        public bool NumericChoices;
        public int Order;
    }

    /// <summary>
    /// Reads an inspection template's SurveyJS JSON: the BL17.2 checks, and the flat question
    /// list for Inspection Questions and the analysis rows (BL17.10). The same checks run in the
    /// designer (src/controls/shared/inspection.ts); keep them in step.
    /// </summary>
    public sealed class InspectionTemplate
    {
        public static readonly string[] QuestionTypes = { "text", "comment", "radiogroup", "dropdown", "checkbox", "file", "matrixdynamic" };
        public static readonly string[] CellTypes = { "text", "comment", "radiogroup", "dropdown", "checkbox" };
        private static readonly string[] ChoiceTypes = { "radiogroup", "dropdown", "checkbox" };

        public List<TemplateQuestion> Questions { get; } = new List<TemplateQuestion>();
        public List<string> Problems { get; } = new List<string>();

        public static InspectionTemplate Read(string json)
        {
            var t = new InspectionTemplate();
            object root;
            try { root = Json.Parse(json); }
            catch (FormatException e) { t.Problems.Add("The template isn't valid JSON: " + e.Message); return t; }
            var survey = root as JsonObject;
            var pages = survey?.Array("pages");
            if (pages == null || pages.Count == 0) { t.Problems.Add("The template has no pages."); return t; }
            var names = new HashSet<string>(StringComparer.Ordinal);
            var pageNo = 0;
            foreach (var p in pages)
            {
                pageNo++;
                var elements = (p as JsonObject)?.Array("elements");
                if (elements == null) continue;
                foreach (var e in elements) t.ReadElement(e as JsonObject, pageNo, names);
            }
            if (t.Questions.Count == 0 && t.Problems.Count == 0) t.Problems.Add("The template has no questions.");
            return t;
        }

        private void ReadElement(JsonObject q, int pageNo, HashSet<string> names)
        {
            if (q == null) { Problems.Add($"Page {pageNo} has an element that isn't a question."); return; }
            var type = q.Text("type");
            var name = q.Text("name");
            var label = string.IsNullOrEmpty(name) ? $"A question on page {pageNo}" : $"Question \"{name}\"";
            if (string.IsNullOrEmpty(type)) { Problems.Add($"{label} has no type."); return; }
            if (!QuestionTypes.Contains(type)) { Problems.Add($"{label}: the type \"{type}\" isn't supported."); return; }
            if (string.IsNullOrWhiteSpace(name)) { Problems.Add($"A {type} question on page {pageNo} has no name."); return; }
            if (!names.Add(name)) { Problems.Add($"The name \"{name}\" is used by two questions. Each question needs its own name."); return; }

            if (type == "matrixdynamic")
            {
                var columns = q.Array("columns");
                if (columns == null || columns.Count == 0) { Problems.Add($"{label} is a repeating table without columns."); return; }
                var tableTitle = Title(q["title"]) ?? name;
                var defaultCell = q.Text("cellType") ?? "dropdown";
                var tableChoices = q.Array("choices");
                var columnNames = new HashSet<string>(StringComparer.Ordinal);
                foreach (var c in columns)
                {
                    var col = c as JsonObject;
                    var colName = col?.Text("name");
                    if (string.IsNullOrWhiteSpace(colName)) { Problems.Add($"{label} has a column without a name."); continue; }
                    if (!columnNames.Add(colName)) { Problems.Add($"{label}: the column name \"{colName}\" is used twice."); continue; }
                    var cellType = col.Text("cellType") ?? defaultCell;
                    if (!CellTypes.Contains(cellType)) { Problems.Add($"{label}, column \"{colName}\": the type \"{cellType}\" isn't supported."); continue; }
                    var choices = col.Array("choices") ?? tableChoices;
                    if (ChoiceTypes.Contains(cellType) && (choices == null || choices.Count == 0) && !col.Has("choicesFromQuestion"))
                    {
                        Problems.Add($"{label}, column \"{colName}\" has no choices."); continue;
                    }
                    Add(new TemplateQuestion
                    {
                        Name = name + "." + colName, Key = colName, TableName = name,
                        Title = tableTitle + " › " + (Title(col["title"]) ?? colName),
                        Type = TypeOf(cellType, col.Text("inputType")),
                    }, choices);
                }
                return;
            }

            var own = q.Array("choices");
            if (ChoiceTypes.Contains(type) && (own == null || own.Count == 0) && !q.Has("choicesFromQuestion"))
            {
                Problems.Add($"{label} has no choices."); return;
            }
            Add(new TemplateQuestion { Name = name, Key = name, Title = Title(q["title"]) ?? name, Type = TypeOf(type, q.Text("inputType")) }, own);
        }

        private void Add(TemplateQuestion question, List<object> choices)
        {
            question.Order = Questions.Count + 1;
            if (choices != null && choices.Count > 0)
            {
                question.Choices = new Dictionary<string, string>(StringComparer.Ordinal);
                var numeric = true;
                foreach (var c in choices)
                {
                    string value, text;
                    if (c is JsonObject o) { value = Json.Scalar(o["value"]); text = Title(o["text"]) ?? value; }
                    else { value = Json.Scalar(c); text = value; }
                    if (value == null) continue;
                    question.Choices[value] = text;
                    numeric &= double.TryParse(value, NumberStyles.Float, CultureInfo.InvariantCulture, out _);
                }
                question.NumericChoices = numeric && question.Choices.Count > 0;
            }
            Questions.Add(question);
        }

        /// <summary>A title or choice text: a plain text, or a translated one ({ "default": …, "da": … }).</summary>
        private static string Title(object value)
        {
            if (value is string s) return string.IsNullOrWhiteSpace(s) ? null : s;
            if (value is JsonObject o)
            {
                var d = o.Text("default");
                if (!string.IsNullOrWhiteSpace(d)) return d;
                foreach (var i in o.Items) if (i.Value is string t && !string.IsNullOrWhiteSpace(t)) return t;
            }
            return null;
        }

        private static int TypeOf(string type, string inputType)
        {
            switch (type)
            {
                case "comment": return Common.Choices.QuestionType.MultilineText;
                case "radiogroup": return Common.Choices.QuestionType.Choice;
                case "dropdown": return Common.Choices.QuestionType.DropDown;
                case "checkbox": return Common.Choices.QuestionType.MultipleChoice;
                case "file": return Common.Choices.QuestionType.FileUpload;
            }
            switch (inputType)
            {
                case "number": return Common.Choices.QuestionType.Number;
                case "date": return Common.Choices.QuestionType.Date;
                case "datetime-local": return Common.Choices.QuestionType.DateAndTime;
                case "time": return Common.Choices.QuestionType.Time;
                default: return Common.Choices.QuestionType.Text;
            }
        }
    }
}
