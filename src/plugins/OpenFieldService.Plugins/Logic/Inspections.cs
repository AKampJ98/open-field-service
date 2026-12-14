using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Security.Cryptography;
using System.ServiceModel;
using System.Text;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Messages;
using Microsoft.Xrm.Sdk.Query;
using OpenFieldService.Plugins.Common;

namespace OpenFieldService.Plugins.Logic
{
    /// <summary>
    /// Inspections (D42, BL17): publishing templates as versions, the template and version of
    /// service tasks, and the analysis rows of submitted responses.
    /// </summary>
    public sealed class Inspections
    {
        private const int MaxResponseText = 4000;
        private const int MaxQuestionTitle = 850;
        private const int BatchSize = 100;

        private readonly IOrganizationService _service;
        private readonly ITracingService _trace;

        public Inspections(IOrganizationService service, ITracingService trace)
        {
            _service = service;
            _trace = trace;
        }

        // ---------- BL17.2–BL17.3: publishing ----------

        /// <summary>
        /// Before a template is saved. BL17.3: a published template's JSON can't change.
        /// BL17.2: publishing checks the JSON and, when it differs from the latest version's,
        /// numbers a new version and dates it.
        /// </summary>
        public void BeforeTemplateSave(Entity target, Entity pre, Guid userId)
        {
            var state = (target.Contains("ofs_state") ? target : pre)?.GetAttributeValue<OptionSetValue>("ofs_state")?.Value ?? Choices.InspectionState.Draft;
            var wasPublished = pre?.GetAttributeValue<OptionSetValue>("ofs_state")?.Value == Choices.InspectionState.Published;
            var json = target.Contains("ofs_surveydefinition") ? target.GetAttributeValue<string>("ofs_surveydefinition") : pre?.GetAttributeValue<string>("ofs_surveydefinition");

            if (wasPublished && state == Choices.InspectionState.Published && target.Contains("ofs_surveydefinition")
                && !string.Equals(target.GetAttributeValue<string>("ofs_surveydefinition"), pre.GetAttributeValue<string>("ofs_surveydefinition"), StringComparison.Ordinal))
            {
                throw new InvalidPluginExecutionException("Revise the inspection template before changing it: a published template can't change. Revise sets it back to Draft; tasks keep the version they have.");
            }
            if (state != Choices.InspectionState.Published || wasPublished) return;

            var template = InspectionTemplate.Read(json);
            if (template.Problems.Count > 0)
            {
                var shown = template.Problems.Take(8).ToList();
                if (template.Problems.Count > shown.Count) shown.Add($"… and {template.Problems.Count - shown.Count} more.");
                throw new InvalidPluginExecutionException("This inspection template can't be published yet:\n" + string.Join("\n", shown));
            }

            var versions = pre == null ? new List<Entity>() : Versions(target.Id, "ofs_version", "ofs_jsoncontent");
            var latest = versions.FirstOrDefault();
            if (latest != null && string.Equals(latest.GetAttributeValue<string>("ofs_jsoncontent"), json, StringComparison.Ordinal)) return; // unchanged: no new version

            var highest = versions.Select(v => int.TryParse(v.GetAttributeValue<string>("ofs_version"), NumberStyles.Integer, CultureInfo.InvariantCulture, out var n) ? n : 0).DefaultIfEmpty(0).Max();
            target["ofs_version"] = (highest + 1).ToString(CultureInfo.InvariantCulture);
            var zones = new TimeZones(_service);
            target["ofs_publishedon"] = DateTime.SpecifyKind(zones.LocalNow(zones.UserZone(userId)).Date, DateTimeKind.Unspecified);
        }

        /// <summary>BL17.2, after the save: the new version, its Is Default, and its questions.</summary>
        public void AfterTemplateSave(Entity pre, Entity post)
        {
            if (post?.GetAttributeValue<OptionSetValue>("ofs_state")?.Value != Choices.InspectionState.Published) return;
            if (pre?.GetAttributeValue<OptionSetValue>("ofs_state")?.Value == Choices.InspectionState.Published) return;
            var version = post.GetAttributeValue<string>("ofs_version");
            if (string.IsNullOrEmpty(version) || (pre != null && pre.GetAttributeValue<string>("ofs_version") == version)) return;

            var json = post.GetAttributeValue<string>("ofs_surveydefinition");
            var name = post.GetAttributeValue<string>("ofs_name") ?? "Inspection";
            var versionRow = new Entity("ofs_inspectiondefinition")
            {
                ["ofs_name"] = Cut($"{name} v{version}", 100),
                ["ofs_parentinspectionid"] = post.ToEntityReference(),
                ["ofs_jsoncontent"] = json,
                ["ofs_version"] = version,
                ["ofs_isdefault"] = true,
            };
            var owner = post.GetAttributeValue<EntityReference>("ownerid");
            if (owner != null) versionRow["ownerid"] = owner;
            var versionId = _service.Create(versionRow);

            foreach (var other in Versions(post.Id, "ofs_isdefault").Where(v => v.Id != versionId && v.GetAttributeValue<bool>("ofs_isdefault")))
            {
                _service.Update(new Entity("ofs_inspectiondefinition", other.Id) { ["ofs_isdefault"] = false });
            }

            foreach (var q in InspectionTemplate.Read(json).Questions)
            {
                _service.Create(new Entity("ofs_question")
                {
                    ["ofs_name"] = Cut(q.Name, 200),
                    ["ofs_questiontext"] = Cut(q.Title, 1000),
                    ["ofs_questiontype"] = new OptionSetValue(q.Type),
                    ["ofs_order"] = q.Order,
                    ["ofs_inspectiondefinition"] = new EntityReference("ofs_inspectiondefinition", versionId),
                    ["ofs_inspection"] = post.ToEntityReference(),
                });
            }
        }

        // ---------- BL17.4–BL17.5: tasks ----------

        /// <summary>
        /// Before an incident type, agreement booking or work order service task is saved. BL17.4:
        /// a new task without a template takes its task type's; Has Inspection follows the
        /// template. BL17.5: a work order service task gets its template's default version, and
        /// its template can't change once it has answers.
        /// </summary>
        public void BeforeTaskSave(Entity target, Entity pre, bool isCreate)
        {
            // Dataverse puts column defaults (Has Inspection = No) into a new row before this runs, so
            // only the template says whether the writer chose one.
            if (isCreate && !target.Contains("ofs_inspection") && target.LogicalName != "ofs_servicetasktype")
            {
                var type = target.GetAttributeValue<EntityReference>("ofs_tasktype");
                if (type != null)
                {
                    var template = _service.Retrieve("ofs_servicetasktype", type.Id, new ColumnSet("ofs_inspection")).GetAttributeValue<EntityReference>("ofs_inspection");
                    if (template != null) target["ofs_inspection"] = template;
                }
            }

            var current = target.Contains("ofs_inspection") ? target.GetAttributeValue<EntityReference>("ofs_inspection") : pre?.GetAttributeValue<EntityReference>("ofs_inspection");
            if (isCreate || target.Contains("ofs_inspection") || target.Contains("ofs_inspectionenabled")) target["ofs_inspectionenabled"] = current != null;
            if (target.LogicalName != "ofs_workorderservicetask") return;

            var before = pre?.GetAttributeValue<EntityReference>("ofs_inspection");
            var changed = isCreate ? current != null : target.Contains("ofs_inspection") && current?.Id != before?.Id;
            if (!isCreate && changed)
            {
                var response = target.Contains("ofs_inspectionresponseid") ? target.GetAttributeValue<EntityReference>("ofs_inspectionresponseid") : pre?.GetAttributeValue<EntityReference>("ofs_inspectionresponseid");
                if (response != null)
                {
                    throw new InvalidPluginExecutionException("This task's inspection has answers, so its inspection template can't change. Add a new service task for another inspection.");
                }
            }

            var version = target.Contains("ofs_inspectiondefinitionid") ? target.GetAttributeValue<EntityReference>("ofs_inspectiondefinitionid") : pre?.GetAttributeValue<EntityReference>("ofs_inspectiondefinitionid");
            if (current == null)
            {
                if (changed && !isCreate) target["ofs_inspectiondefinitionid"] = null;
                return;
            }
            var needsVersion = version == null || (!isCreate && changed && !target.Contains("ofs_inspectiondefinitionid"));
            if (needsVersion) target["ofs_inspectiondefinitionid"] = DefaultVersion(current.Id);
        }

        /// <summary>The template's version with Is Default = Yes, otherwise its newest; null when it was never published.</summary>
        public EntityReference DefaultVersion(Guid templateId)
        {
            var versions = Versions(templateId, "ofs_isdefault");
            var chosen = versions.FirstOrDefault(v => v.GetAttributeValue<bool>("ofs_isdefault")) ?? versions.FirstOrDefault();
            return chosen?.ToEntityReference();
        }

        // ---------- BL17.7: completing ----------

        /// <summary>BL17.7: a response that becomes Submitted sets its tasks' % Complete to 100.</summary>
        public void AfterResponseSave(Entity pre, Entity post)
        {
            if (post?.GetAttributeValue<OptionSetValue>("ofs_status")?.Value != Choices.InspectionResponseStatus.Submitted) return;
            if (pre?.GetAttributeValue<OptionSetValue>("ofs_status")?.Value == Choices.InspectionResponseStatus.Submitted) return;
            var query = new QueryExpression("ofs_workorderservicetask") { ColumnSet = new ColumnSet("ofs_percentcomplete") };
            query.Criteria.AddCondition("ofs_inspectionresponseid", ConditionOperator.Equal, post.Id);
            foreach (var task in _service.RetrieveMultiple(query).Entities)
            {
                if (task.GetAttributeValue<decimal?>("ofs_percentcomplete") == 100m) continue;
                _service.Update(new Entity("ofs_workorderservicetask", task.Id) { ["ofs_percentcomplete"] = 100m });
            }
        }

        // ---------- BL17.10: analysis rows ----------

        /// <summary>
        /// BL17.10: rewrites the Inspection Question Responses of a submitted response. Runs in the
        /// background after a create and after each change, and two of those jobs can run at the same
        /// time (finding T1, 9 December 2026). Each row therefore has a fixed id made from the response,
        /// the question and the table row: overlapping jobs write the same rows, a correction updates
        /// them in place, and only rows whose answer is gone are deleted. A job that read the answers
        /// before a newer save can finish after the newer save's own job, so each job reads the answers
        /// again when it is done and writes again if they changed (at most three times).
        /// </summary>
        public void WriteAnswers(Guid responseId)
        {
            for (var pass = 1; pass <= 3; pass++)
            {
                var used = WriteAnswersOnce(responseId);
                var now = _service.Retrieve("ofs_inspectionresponse", responseId, new ColumnSet("ofs_status", "ofs_responsejsoncontent"));
                if (now.GetAttributeValue<OptionSetValue>("ofs_status")?.Value == used.GetAttributeValue<OptionSetValue>("ofs_status")?.Value
                    && now.GetAttributeValue<string>("ofs_responsejsoncontent") == used.GetAttributeValue<string>("ofs_responsejsoncontent")) return;
                _trace?.Trace("Response {0}: the answers changed while their rows were written; writing them again.", responseId);
            }
        }

        /// <summary>Writes the rows once, from the response as it is now; returns the response as read.</summary>
        private Entity WriteAnswersOnce(Guid responseId)
        {
            var response = _service.Retrieve("ofs_inspectionresponse", responseId,
                new ColumnSet("ofs_status", "ofs_responsejsoncontent", "ofs_inspectiondefinition", "ownerid", "modifiedon", "statecode"));
            if (response.GetAttributeValue<OptionSetValue>("ofs_status")?.Value != Choices.InspectionResponseStatus.Submitted) return response;
            var versionRef = response.GetAttributeValue<EntityReference>("ofs_inspectiondefinition");
            if (versionRef == null) return response;

            var version = _service.Retrieve("ofs_inspectiondefinition", versionRef.Id, new ColumnSet("ofs_jsoncontent", "ofs_parentinspectionid"));
            var template = InspectionTemplate.Read(version.GetAttributeValue<string>("ofs_jsoncontent"));
            var questionIds = Query("ofs_question", "ofs_inspectiondefinition", versionRef.Id, "ofs_name")
                .GroupBy(q => q.GetAttributeValue<string>("ofs_name") ?? "")
                .ToDictionary(g => g.Key, g => g.First().Id, StringComparer.Ordinal);

            JsonObject answers = null;
            try { answers = Json.Parse(response.GetAttributeValue<string>("ofs_responsejsoncontent") ?? "{}") as JsonObject; }
            catch (FormatException e) { _trace?.Trace("Response {0}: the answers aren't valid JSON ({1}); no rows written.", responseId, e.Message); }

            // Where the answers belong: the task, its work order, asset, account and resource.
            var context = new Dictionary<string, object>();
            var task = QueryFirst("ofs_workorderservicetask", "ofs_inspectionresponseid", responseId, "ofs_workorder", "ofs_customerasset", "ofs_booking");
            EntityReference resource = null;
            if (task != null)
            {
                context["ofs_workorderservicetask"] = task.ToEntityReference();
                var workOrder = task.GetAttributeValue<EntityReference>("ofs_workorder");
                context["ofs_workorder"] = workOrder;
                context["ofs_customerasset"] = task.GetAttributeValue<EntityReference>("ofs_customerasset");
                if (workOrder != null) context["ofs_serviceaccount"] = _service.Retrieve("ofs_workorder", workOrder.Id, new ColumnSet("ofs_serviceaccount")).GetAttributeValue<EntityReference>("ofs_serviceaccount");
                var booking = task.GetAttributeValue<EntityReference>("ofs_booking");
                if (booking != null) resource = _service.Retrieve("ofs_bookableresourcebooking", booking.Id, new ColumnSet("ofs_resource")).GetAttributeValue<EntityReference>("ofs_resource");
            }
            var owner = response.GetAttributeValue<EntityReference>("ownerid");
            if (resource == null && owner?.LogicalName == "systemuser") resource = QueryFirst("ofs_bookableresource", "ofs_userid", owner.Id)?.ToEntityReference();
            context["ofs_resource"] = resource;
            context["ofs_inspection"] = version.GetAttributeValue<EntityReference>("ofs_parentinspectionid");
            context["ofs_inspectionresponseid"] = response.ToEntityReference();

            // Submitted On is the first submission: corrections keep it.
            var existing = Query("ofs_questionresponse", "ofs_inspectionresponseid", responseId, "ofs_submittedon");
            var submittedOn = existing.Select(r => r.GetAttributeValue<DateTime?>("ofs_submittedon")).Where(d => d.HasValue).DefaultIfEmpty(null).Min()
                ?? response.GetAttributeValue<DateTime?>("modifiedon") ?? DateTime.UtcNow;
            if (answers == null)
            {
                foreach (var row in existing) _service.Delete("ofs_questionresponse", row.Id);
                return response;
            }

            var rows = new List<Entity>();
            foreach (var q in template.Questions)
            {
                if (q.TableName == null)
                {
                    if (!answers.Has(q.Key)) continue;
                    var row = Row(q, answers[q.Key], answers.Text(q.Key + "-Comment"), null);
                    if (row != null) rows.Add(row);
                    continue;
                }
                var tableRows = answers.Array(q.TableName);
                if (tableRows == null) continue;
                for (var i = 0; i < tableRows.Count; i++)
                {
                    var cells = tableRows[i] as JsonObject;
                    if (cells == null || !cells.Has(q.Key)) continue;
                    var row = Row(q, cells[q.Key], cells.Text(q.Key + "-Comment"), i + 1);
                    if (row != null) rows.Add(row);
                }
            }
            foreach (var row in rows)
            {
                // Every column is set, empty ones too, so an update leaves nothing of an earlier answer.
                foreach (var c in context) row[c.Key] = c.Value;
                row["ofs_submittedon"] = submittedOn;
                var name = row.GetAttributeValue<string>("ofs_name_key") ?? "";
                row["ofs_questionid"] = questionIds.TryGetValue(name, out var qid) ? new EntityReference("ofs_question", qid) : null;
                row.Id = AnswerRowId(responseId, name, row.GetAttributeValue<int?>("ofs_row"));
                row["ofs_questionresponseid"] = row.Id;
                row.Attributes.Remove("ofs_name_key");
            }

            var keep = new HashSet<Guid>(rows.Select(r => r.Id));
            foreach (var row in existing.Where(r => !keep.Contains(r.Id))) _service.Delete("ofs_questionresponse", row.Id);
            var had = new HashSet<Guid>(existing.Select(r => r.Id));
            CreateMany(rows.Where(r => !had.Contains(r.Id)).ToList());
            foreach (var row in rows.Where(r => had.Contains(r.Id))) _service.Update(row);
            _trace?.Trace("Response {0}: {1} answer rows written.", responseId, rows.Count);
            return response;
        }

        /// <summary>The fixed id of a response's analysis row: name-based, from the response, the question and the table row.</summary>
        public static Guid AnswerRowId(Guid responseId, string questionName, int? rowNumber)
        {
            var name = Encoding.UTF8.GetBytes(responseId.ToString("N") + "|" + questionName + "|" + (rowNumber?.ToString(CultureInfo.InvariantCulture) ?? ""));
            byte[] hash;
            using (var sha1 = SHA1.Create()) hash = sha1.ComputeHash(AnswerRowNamespace.ToByteArray().Concat(name).ToArray());
            var bytes = new byte[16];
            Array.Copy(hash, bytes, 16);
            bytes[7] = (byte)((bytes[7] & 0x0F) | 0x50);
            bytes[8] = (byte)((bytes[8] & 0x3F) | 0x80);
            return new Guid(bytes);
        }

        private static readonly Guid AnswerRowNamespace = new Guid("6f1a0017-0010-4000-8000-000000000000");

        /// <summary>One analysis row, or null when the question has no answer.</summary>
        private static Entity Row(TemplateQuestion q, object value, string otherComment, int? rowNumber)
        {
            var text = AnswerText(q, value, otherComment);
            if (string.IsNullOrWhiteSpace(text)) return null;
            var row = new Entity("ofs_questionresponse")
            {
                ["ofs_name"] = Cut(q.Title, MaxQuestionTitle),
                ["ofs_response"] = Cut(text, MaxResponseText),
                ["ofs_name_key"] = q.Name,
            };
            row["ofs_row"] = rowNumber;
            row["ofs_numericvalue"] = NumberOf(q, value);
            row["ofs_datevalue"] = DateOf(q, value);
            return row;
        }

        /// <summary>The answer as text: choice texts, file names, Yes/No, numbers and texts as written.</summary>
        public static string AnswerText(TemplateQuestion q, object value, string otherComment = null)
        {
            string Choice(object v)
            {
                var s = Json.Scalar(v);
                if (s == null) return null;
                if (s == "other" && !string.IsNullOrWhiteSpace(otherComment) && (q.Choices == null || !q.Choices.ContainsKey("other"))) return "Other: " + otherComment;
                return q.Choices != null && q.Choices.TryGetValue(s, out var t) ? t : s;
            }
            switch (value)
            {
                case null: return null;
                case List<object> list when q.Type == Choices.QuestionType.FileUpload:
                    return string.Join(", ", list.Select(f => (f as JsonObject)?.Text("name")).Where(n => !string.IsNullOrEmpty(n)));
                case List<object> list:
                    return string.Join(", ", list.Select(Choice).Where(s => !string.IsNullOrEmpty(s)));
                case JsonObject _:
                    return null;
                default:
                    return Choice(value);
            }
        }

        private static decimal? NumberOf(TemplateQuestion q, object value)
        {
            var isNumber = q.Type == Choices.QuestionType.Number;
            var isRating = q.NumericChoices && (q.Type == Choices.QuestionType.Choice || q.Type == Choices.QuestionType.DropDown);
            if (!isNumber && !isRating) return null;
            double d;
            if (value is double v) d = v;
            else if (!(value is string s) || !double.TryParse(s, NumberStyles.Float, CultureInfo.InvariantCulture, out d)) return null;
            if (double.IsNaN(d) || Math.Abs(d) > 100000000000d) return null;
            return Math.Round((decimal)d, 4);
        }

        private static DateTime? DateOf(TemplateQuestion q, object value)
        {
            if (q.Type != Choices.QuestionType.Date && q.Type != Choices.QuestionType.DateAndTime) return null;
            if (!(value is string s)) return null;
            var formats = new[] { "yyyy-MM-dd", "yyyy-MM-ddTHH:mm", "yyyy-MM-ddTHH:mm:ss", "yyyy-MM-ddTHH:mm:ss.fff" };
            if (!DateTime.TryParseExact(s, formats, CultureInfo.InvariantCulture, DateTimeStyles.None, out var d)) return null;
            // Time zone independent: stored as written.
            return DateTime.SpecifyKind(d, DateTimeKind.Utc);
        }

        // ---------- Queries and helpers ----------

        /// <summary>A template's versions, newest first.</summary>
        private List<Entity> Versions(Guid templateId, params string[] columns)
        {
            var query = new QueryExpression("ofs_inspectiondefinition") { ColumnSet = new ColumnSet(columns) };
            query.Criteria.AddCondition("ofs_parentinspectionid", ConditionOperator.Equal, templateId);
            query.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
            query.AddOrder("createdon", OrderType.Descending);
            return _service.RetrieveMultiple(query).Entities.ToList();
        }

        private List<Entity> Query(string table, string column, Guid id, params string[] columns)
        {
            var query = new QueryExpression(table) { ColumnSet = new ColumnSet(columns) };
            query.Criteria.AddCondition(column, ConditionOperator.Equal, id);
            var all = new List<Entity>();
            query.PageInfo = new PagingInfo { Count = 5000, PageNumber = 1 };
            while (true)
            {
                var page = _service.RetrieveMultiple(query);
                all.AddRange(page.Entities);
                if (!page.MoreRecords) return all;
                query.PageInfo.PageNumber++;
                query.PageInfo.PagingCookie = page.PagingCookie;
            }
        }

        private Entity QueryFirst(string table, string column, Guid id, params string[] columns)
        {
            var query = new QueryExpression(table) { ColumnSet = new ColumnSet(columns), TopCount = 1 };
            query.Criteria.AddCondition(column, ConditionOperator.Equal, id);
            query.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
            query.AddOrder("createdon", OrderType.Ascending);
            return _service.RetrieveMultiple(query).Entities.FirstOrDefault();
        }

        /// <summary>Creates rows in batches with CreateMultiple, so a large repeating table stays quick.</summary>
        /// <summary>
        /// Creates the rows in batches. When another job has just created some of them, the batch fails
        /// as a whole (CreateMultiple writes all or nothing) and its rows are upserted one by one instead.
        /// Only for background plugins: in a synchronous one a failed request ends the whole transaction.
        /// </summary>
        private void CreateMany(List<Entity> rows)
        {
            for (var i = 0; i < rows.Count; i += BatchSize)
            {
                var part = rows.Skip(i).Take(BatchSize).ToList();
                try { _service.Execute(new OrganizationRequest("CreateMultiple") { ["Targets"] = new EntityCollection(part) { EntityName = "ofs_questionresponse" } }); }
                catch (FaultException<OrganizationServiceFault> e)
                {
                    _trace?.Trace("Creating {0} answer rows failed ({1}); upserting them one by one.", part.Count, e.Message);
                    foreach (var row in part) _service.Execute(new UpsertRequest { Target = row });
                }
            }
        }

        private static string Cut(string s, int max) => s == null || s.Length <= max ? s : s.Substring(0, max - 1) + "…";
    }
}
