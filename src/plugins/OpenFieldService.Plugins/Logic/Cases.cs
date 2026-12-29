using System;
using System.Collections.Generic;
using System.Linq;
using System.Net;
using System.Text.RegularExpressions;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;
using OpenFieldService.Plugins.Common;

namespace OpenFieldService.Plugins.Logic
{
    /// <summary>What Process Case Email did with one email (BL22.10).</summary>
    public sealed class CaseEmailResult
    {
        public Guid CaseId { get; set; }
        public string Outcome { get; set; }
        /// <summary>The acknowledgement written for the flow to send, or empty.</summary>
        public Guid AcknowledgementId { get; set; }
    }

    /// <summary>
    /// Cases (D53, BL22): work orders made from a case, and email that becomes or joins a case.
    /// Runs with system rights, so it works whatever the person or the flow's connection may change.
    /// </summary>
    public sealed class Cases
    {
        /// <summary>How long a case's Description and a work order's summary can be.</summary>
        private const int DescriptionLength = 8000;
        private const int TitleLength = 200;
        private const int SubjectLength = 400;

        public const string DefaultAcknowledgement =
            "Thank you for your email. We have registered it as case {CaseNumber} and will get back to you.\n\n" +
            "If you write to us again about this, please reply to this email or keep the case number in the subject.";

        private readonly IOrganizationService _system;
        private readonly bool _tagged;
        private readonly ITracingService _trace;

        public Cases(IOrganizationService system, bool tagged, ITracingService trace)
        {
            _system = system;
            _tagged = tagged;
            _trace = trace;
        }

        // ---------- Work orders from a case ----------

        /// <summary>
        /// BL22.5: a work order made from a case gets the Case Title and Description as its summary. The mapping
        /// copied the Description (BL22.4); a summary someone changed before saving is kept.
        /// </summary>
        public void PrepareWorkOrder(Entity target)
        {
            var caseRef = target.GetAttributeValue<EntityReference>("ofs_servicerequest");
            if (caseRef == null) return;
            var row = _system.Retrieve("ofs_case", caseRef.Id, new ColumnSet("ofs_title", "ofs_description"));
            var title = (row.GetAttributeValue<string>("ofs_title") ?? "").Trim();
            var description = (row.GetAttributeValue<string>("ofs_description") ?? "").Trim();
            var summary = (target.GetAttributeValue<string>("ofs_workordersummary") ?? "").Trim();
            if (summary.Length > 0 && summary != description) return;
            var text = description.Length == 0 ? title : title.Length == 0 ? description : title + "\n\n" + description;
            if (text.Length > 0) target["ofs_workordersummary"] = Cut(text, DescriptionLength);
        }

        /// <summary>
        /// BL22.6: the case's case assets with Add to Work Order = Yes become this work order's incidents, in the order
        /// they were added, on every work order made from the case. An empty Incident Type means the case's. The primary
        /// incident made from the Primary Incident Type (BL03.1) takes the first row with that incident type; without one,
        /// the first row becomes the primary incident. Each row links to the incident it became last.
        /// </summary>
        public int CopyAssetsToWorkOrder(Entity workOrder)
        {
            var caseRef = workOrder.GetAttributeValue<EntityReference>("ofs_servicerequest");
            if (caseRef == null) return 0;
            var caseType = _system.Retrieve("ofs_case", caseRef.Id, new ColumnSet("ofs_incidenttype")).GetAttributeValue<EntityReference>("ofs_incidenttype");

            var query = new QueryExpression("ofs_caseasset") { ColumnSet = new ColumnSet("ofs_customerasset", "ofs_incidenttype", "ofs_description") };
            query.Criteria.AddCondition("ofs_case", ConditionOperator.Equal, caseRef.Id);
            query.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
            query.Criteria.AddCondition("ofs_addtoworkorder", ConditionOperator.Equal, true);
            query.AddOrder("createdon", OrderType.Ascending);
            var rows = _system.RetrieveMultiple(query).Entities;
            if (rows.Count == 0) return 0;

            var primary = new Incidents(_system, _tagged).FindPrimary(workOrder.Id, "ofs_incidenttype", "ofs_customerasset", "ofs_description");
            var primaryTaken = primary != null && primary.GetAttributeValue<EntityReference>("ofs_customerasset") != null;
            var owner = workOrder.GetAttributeValue<EntityReference>("ownerid");
            var made = 0;
            foreach (var row in rows)
            {
                var type = row.GetAttributeValue<EntityReference>("ofs_incidenttype") ?? caseType;
                if (type == null) { _trace?.Trace("Case asset {0} has no incident type, and neither has the case: skipped.", row.Id); continue; }
                var asset = row.GetAttributeValue<EntityReference>("ofs_customerasset");
                var description = row.GetAttributeValue<string>("ofs_description");
                Guid incidentId;
                if (primary != null && !primaryTaken && primary.GetAttributeValue<EntityReference>("ofs_incidenttype")?.Id == type.Id)
                {
                    // The primary incident is this row's: it gets the asset and the row's description, if any.
                    // A plain update, so BL03.4 shows them on the work order's Primary Incident fields.
                    var change = new Entity("ofs_workorderincident", primary.Id) { ["ofs_customerasset"] = asset };
                    if (!string.IsNullOrWhiteSpace(description)) change["ofs_description"] = description;
                    _system.Update(change);
                    incidentId = primary.Id;
                    primaryTaken = true;
                }
                else
                {
                    var incident = new Entity("ofs_workorderincident")
                    {
                        ["ofs_workorder"] = workOrder.ToEntityReference(),
                        ["ofs_incidenttype"] = type,
                        ["ofs_customerasset"] = asset,
                        ["ofs_isprimary"] = primary == null,
                    };
                    if (!string.IsNullOrWhiteSpace(description)) incident["ofs_description"] = description;
                    if (owner != null) incident["ownerid"] = owner;
                    incidentId = _system.Create(incident);
                    if (primary == null)
                    {
                        primary = new Entity("ofs_workorderincident", incidentId) { ["ofs_incidenttype"] = type, ["ofs_customerasset"] = asset };
                        primaryTaken = true;
                    }
                }
                _system.Update(new Entity("ofs_caseasset", row.Id) { ["ofs_workorderincident"] = new EntityReference("ofs_workorderincident", incidentId) });
                made++;
            }
            return made;
        }

        // ---------- Case status and queue ----------

        /// <summary>BL22.8: a case created with a queue belongs to that queue's owner, whoever created it.</summary>
        public void PrepareCase(Entity target)
        {
            var owner = QueueOwner(target.GetAttributeValue<EntityReference>("ofs_queue"));
            if (owner != null) target["ownerid"] = owner;
        }

        private EntityReference QueueOwner(EntityReference queue) =>
            queue == null ? null : _system.Retrieve("queue", queue.Id, new ColumnSet("ownerid")).GetAttributeValue<EntityReference>("ownerid");

        /// <summary>
        /// BL22.2: Resolved On is the moment the case was resolved or canceled, and empty again when it is reopened.
        /// BL22.8: moving a case to another queue hands it to that queue's owner, usually the team that works it.
        /// </summary>
        public void PrepareCaseUpdate(RecordState state)
        {
            var target = state.Target;
            if (state.Changes("statecode") && !target.Contains("ofs_resolvedon"))
            {
                target["ofs_resolvedon"] = state.Choice("statecode") == 1 ? (object)DateTime.UtcNow : null;
            }
            if (state.Changes("ofs_queue") && !target.Contains("ownerid"))
            {
                var owner = QueueOwner(state.Get<EntityReference>("ofs_queue"));
                if (owner != null) target["ownerid"] = owner;
            }
        }

        // ---------- Email from a case (BL22.12) ----------

        /// <summary>
        /// An email written on a case goes out from the case's queue rather than from the person, so answers come
        /// back to the shared mailbox, and its subject carries the case number, so they find the case again.
        /// It is never sent to the queue it comes from: Dataverse's Reply All keeps the queue as a recipient, and the
        /// email would come back as a second one on the case.
        /// </summary>
        public void PrepareOutgoingEmail(Entity email)
        {
            if (email.GetAttributeValue<bool?>("directioncode") == false) return; // received, not sent
            var regarding = email.GetAttributeValue<EntityReference>("regardingobjectid");
            if (regarding == null || regarding.LogicalName != "ofs_case") return;
            var row = _system.Retrieve("ofs_case", regarding.Id, new ColumnSet("ofs_ticketnumber", "ofs_queue"));

            var number = row.GetAttributeValue<string>("ofs_ticketnumber");
            if (!string.IsNullOrEmpty(number))
            {
                var subject = (email.GetAttributeValue<string>("subject") ?? "").Trim();
                if (subject.IndexOf(number, StringComparison.OrdinalIgnoreCase) < 0)
                {
                    var tag = "[" + number + "]";
                    email["subject"] = subject.Length == 0 ? tag : Cut(subject, SubjectLength - tag.Length - 1) + " " + tag;
                }
            }

            var queue = row.GetAttributeValue<EntityReference>("ofs_queue");
            var from = email.GetAttributeValue<EntityCollection>("from");
            var fromPerson = from == null || from.Entities.Count == 0
                || from.Entities.All(p => p.GetAttributeValue<EntityReference>("partyid")?.LogicalName == "systemuser");
            if (fromPerson && queue != null) email["from"] = new EntityCollection(new List<Entity> { new Entity("activityparty") { ["partyid"] = queue } });

            var sender = email.GetAttributeValue<EntityCollection>("from")?.Entities.Select(p => p.GetAttributeValue<EntityReference>("partyid"))
                .FirstOrDefault(p => p?.LogicalName == "queue");
            if (sender != null) LeaveOut(email, sender);
        }

        /// <summary>
        /// Takes the sending queue out of To, Cc and Bcc. A reply to an email the queue sent itself is addressed to the
        /// queue alone; it goes to the people that email was sent to instead, as in Outlook.
        /// </summary>
        private void LeaveOut(Entity email, EntityReference queue)
        {
            var columns = new[] { "to", "cc", "bcc" }.Where(c => email.GetAttributeValue<EntityCollection>(c)?.Entities.Count > 0).ToList();
            if (columns.Count == 0) return;
            var address = _system.Retrieve("queue", queue.Id, new ColumnSet("emailaddress")).GetAttributeValue<string>("emailaddress");
            bool IsQueue(Entity party)
            {
                var id = party.GetAttributeValue<EntityReference>("partyid");
                if (id != null) return id.LogicalName == "queue" && id.Id == queue.Id;
                var used = party.GetAttributeValue<string>("addressused");
                return !string.IsNullOrEmpty(address) && string.Equals(used?.Trim(), address.Trim(), StringComparison.OrdinalIgnoreCase);
            }
            foreach (var column in columns)
            {
                var parties = email.GetAttributeValue<EntityCollection>(column).Entities;
                var others = parties.Where(p => !IsQueue(p)).ToList();
                if (others.Count == parties.Count) continue;
                if (others.Count == 0 && column == "to") others = RecipientsOfAnswered(email).Where(p => !IsQueue(p)).ToList();
                email[column] = new EntityCollection(others) { EntityName = "activityparty" };
            }
        }

        /// <summary>The To of the sent email this one answers; nobody when it answers a received email or none.</summary>
        private IEnumerable<Entity> RecipientsOfAnswered(Entity email)
        {
            var answered = email.GetAttributeValue<EntityReference>("parentactivityid");
            if (answered == null || answered.LogicalName != "email") return Enumerable.Empty<Entity>();
            if (_system.Retrieve("email", answered.Id, new ColumnSet("directioncode")).GetAttributeValue<bool>("directioncode") == false) return Enumerable.Empty<Entity>();
            var query = new QueryExpression("activityparty") { ColumnSet = new ColumnSet("partyid", "addressused") };
            query.Criteria.AddCondition("activityid", ConditionOperator.Equal, answered.Id);
            query.Criteria.AddCondition("participationtypemask", ConditionOperator.Equal, 2); // To
            return _system.RetrieveMultiple(query).Entities.Select(p =>
            {
                var party = new Entity("activityparty");
                if (p.GetAttributeValue<EntityReference>("partyid") is EntityReference who) party["partyid"] = who;
                else party["addressused"] = p.GetAttributeValue<string>("addressused");
                return party;
            }).ToList();
        }

        // ---------- The case's newest email (BL22.18) ----------

        /// <summary>
        /// A received email is on this case now. When it is the case's newest one, the case shows when it came and that
        /// nobody has read it, which puts the case at the top of the Case Inbox.
        /// </summary>
        public void EmailReachedCase(Guid emailId, EntityReference caseRef)
        {
            var email = _system.Retrieve("email", emailId, new ColumnSet("createdon", "acceptingentityid"));
            var queue = CaseQueue(email);
            if (queue != null && SentByItself(emailId, queue)) return;
            var received = email.GetAttributeValue<DateTime>("createdon");
            var last = _system.Retrieve("ofs_case", caseRef.Id, new ColumnSet("ofs_lastemailreceived")).GetAttributeValue<DateTime?>("ofs_lastemailreceived");
            if (last.HasValue && received < last.Value) return;
            _system.Update(new Entity("ofs_case", caseRef.Id) { ["ofs_lastemailreceived"] = received, ["ofs_unreademail"] = true });
        }

        /// <summary>
        /// A received email moved off this case, such as a reply to a closed case that became a new case (BL22.15).
        /// When it was the newest one, the case goes back to the email before it, which was there already and counts as read.
        /// </summary>
        public void EmailLeftCase(Guid emailId, EntityReference caseRef)
        {
            var left = _system.Retrieve("email", emailId, new ColumnSet("createdon")).GetAttributeValue<DateTime>("createdon");
            var last = _system.Retrieve("ofs_case", caseRef.Id, new ColumnSet("ofs_lastemailreceived")).GetAttributeValue<DateTime?>("ofs_lastemailreceived");
            if (!last.HasValue || left < last.Value) return;
            var query = new QueryExpression("email") { ColumnSet = new ColumnSet("createdon"), TopCount = 1 };
            query.Criteria.AddCondition("regardingobjectid", ConditionOperator.Equal, caseRef.Id);
            query.Criteria.AddCondition("directioncode", ConditionOperator.Equal, false);
            query.Criteria.AddCondition("activityid", ConditionOperator.NotEqual, emailId);
            query.AddOrder("createdon", OrderType.Descending);
            var newest = _system.RetrieveMultiple(query).Entities.FirstOrDefault();
            _system.Update(new Entity("ofs_case", caseRef.Id) { ["ofs_lastemailreceived"] = newest?.GetAttributeValue<DateTime?>("createdon"), ["ofs_unreademail"] = false });
        }

        /// <summary>Whether the queue's own mailbox sent the email, such as Exchange's test message or the queue in copy of its own email.</summary>
        private bool SentByItself(Guid emailId, Entity queue)
        {
            var sender = Sender(emailId);
            if (sender.Party?.LogicalName == "queue") return sender.Party.Id == queue.Id;
            var address = queue.GetAttributeValue<string>("emailaddress")?.Trim();
            return !string.IsNullOrEmpty(address) && string.Equals(sender.Address?.Trim(), address, StringComparison.OrdinalIgnoreCase);
        }

        // ---------- Email to a queue (BL22.10–BL22.11, BL22.15) ----------

        /// <summary>
        /// One received email: joins the case it belongs to, or becomes a new case, when it was sent to a queue with
        /// Create Cases. Doing it again changes nothing: an email on an open case is left alone.
        /// </summary>
        /// <param name="userId">Who called it (the flow's connection): the record a User email template is asked for (BL22.11).</param>
        public CaseEmailResult ProcessIncomingEmail(Guid emailId, Guid userId)
        {
            var email = _system.Retrieve("email", emailId, new ColumnSet("subject", "description", "directioncode", "regardingobjectid",
                "acceptingentityid", "internetmessageheaders", "parentactivityid", "correlatedactivityid", "conversationtrackingid"));
            if (email.GetAttributeValue<bool>("directioncode")) return Result(Guid.Empty, "Skipped: an email that was sent, not received.");

            // 1. Is it ours? Only email to a queue with Create Cases.
            var queue = CaseQueue(email);
            var regarding = email.GetAttributeValue<EntityReference>("regardingobjectid");
            // The mailbox wrote to itself: never a new case, and a closed case stays closed.
            if (queue != null && SentByItself(emailId, queue)) return Result(regarding?.LogicalName == "ofs_case" ? regarding.Id : Guid.Empty, "Skipped: sent by the queue's own mailbox.");
            // 3. Already on one of our cases: Dataverse matched a reply (InReplyTo, tracking token or thread).
            if (regarding != null && regarding.LogicalName == "ofs_case")
            {
                if (queue == null) return Result(regarding.Id, "On its case already (matched by Dataverse).");
                return ForCase(email, queue, regarding, "On its case already (matched by Dataverse).", userId);
            }
            if (queue == null) return Result(Guid.Empty, "Skipped: not received by a queue with Create Cases.");
            if (regarding != null) return Result(Guid.Empty, "Skipped: Dataverse linked it to " + regarding.LogicalName + ".");

            // 2. Automatic replies never make a case.
            if (IsAutomatic(email.GetAttributeValue<string>("internetmessageheaders"))) return Result(Guid.Empty, "Skipped: an automatic reply.");

            // 4. It follows on from an email on one of our cases.
            var found = CaseOfRelatedEmail(email);
            if (found != null) return ForCase(email, queue, found, "Linked to its case: it follows on from an email on the case.", userId);

            // 5. Its subject holds a case number.
            found = CaseByNumber(email.GetAttributeValue<string>("subject"));
            if (found != null) return ForCase(email, queue, found, "Linked to its case by the case number in the subject.", userId);

            // 6. A new case.
            return NewCase(email, queue, "Created a new case.", userId);
        }

        /// <summary>
        /// The email belongs to this case. An open case gets it. For a resolved or canceled case the queue's Reply to Closed Case
        /// decides (BL22.15): keep it on the closed case, reopen the case, or make a new case. Replies that arrive sooner than
        /// Resolved Since after the case was closed, and automatic replies, stay on the closed case.
        /// </summary>
        private CaseEmailResult ForCase(Entity email, Entity queue, EntityReference caseRef, string outcome, Guid userId)
        {
            var row = _system.Retrieve("ofs_case", caseRef.Id, new ColumnSet("statecode", "ofs_resolvedon", "ofs_ticketnumber"));
            if (row.GetAttributeValue<OptionSetValue>("statecode")?.Value != 1) return Link(email, caseRef, outcome);

            // A reply in a thread that already went on to a newer open case joins that case, so one thread makes one new case.
            var newer = NewerOpenCaseInThread(email, caseRef.Id);
            if (newer != null) return Link(email, newer, "Linked to the newer open case of its email thread; the case it answers is closed.");

            var rule = queue.GetAttributeValue<OptionSetValue>("ofs_replytoclosedcase")?.Value ?? Choices.ReplyToClosedCase.ReopenCase;
            var wait = queue.GetAttributeValue<int?>("ofs_resolvedsince") ?? 0;
            var closedOn = row.GetAttributeValue<DateTime?>("ofs_resolvedon");
            string stays = null;
            if (rule == Choices.ReplyToClosedCase.KeepOnClosedCase) stays = "the queue keeps replies on closed cases";
            else if (IsAutomatic(email.GetAttributeValue<string>("internetmessageheaders"))) stays = "it is an automatic reply";
            else if (wait > 0 && closedOn.HasValue && DateTime.UtcNow < closedOn.Value.AddMinutes(wait)) stays = "it came sooner than Resolved Since after the case was closed";
            if (stays != null) return Link(email, caseRef, outcome + " The case is closed and stays closed: " + stays + ".");

            if (rule == Choices.ReplyToClosedCase.ReopenCase)
            {
                // Resolved On is emptied by the case's own update step (BL22.2).
                _system.Update(new Entity("ofs_case", caseRef.Id)
                {
                    ["statecode"] = new OptionSetValue(0),
                    ["statuscode"] = new OptionSetValue(Choices.CaseStatusReason.InProgress),
                });
                return Link(email, caseRef, outcome + " Reopened the case, which was closed.");
            }
            return NewCase(email, queue, "Created a new case: the email answers closed case " + row.GetAttributeValue<string>("ofs_ticketnumber") + ".", userId);
        }

        /// <summary>The newest other case on an email of the same thread, when it is open.</summary>
        private EntityReference NewerOpenCaseInThread(Entity email, Guid closedCaseId)
        {
            var thread = email.GetAttributeValue<Guid?>("conversationtrackingid");
            if (thread == null || thread == Guid.Empty) return null;
            var query = new QueryExpression("email") { ColumnSet = new ColumnSet("regardingobjectid"), TopCount = 1 };
            query.Criteria.AddCondition("conversationtrackingid", ConditionOperator.Equal, thread.Value);
            query.Criteria.AddCondition("activityid", ConditionOperator.NotEqual, email.Id);
            query.Criteria.AddCondition("regardingobjectid", ConditionOperator.NotEqual, closedCaseId);
            query.Criteria.AddCondition("regardingobjecttypecode", ConditionOperator.Equal, "ofs_case");
            query.AddOrder("createdon", OrderType.Descending);
            var other = _system.RetrieveMultiple(query).Entities.FirstOrDefault()?.GetAttributeValue<EntityReference>("regardingobjectid");
            if (other == null) return null;
            var state = _system.Retrieve("ofs_case", other.Id, new ColumnSet("statecode")).GetAttributeValue<OptionSetValue>("statecode")?.Value;
            return state == 0 ? new EntityReference("ofs_case", other.Id) : null;
        }

        /// <summary>BL22.10 step 6: a new case from the email, with the queue's automatic reply (BL22.11).</summary>
        private CaseEmailResult NewCase(Entity email, Entity queue, string outcome, Guid userId)
        {
            var sender = Sender(email.Id);
            // Without RE:/FW: and without case numbers in brackets, such as a closed case's [CASE-001017].
            var title = Clean(Regex.Replace(email.GetAttributeValue<string>("subject") ?? "", @"\s*\[[A-Za-z]{1,20}-\d{1,10}\]", ""));
            var caseRow = new Entity("ofs_case")
            {
                ["ofs_title"] = Cut(title.Length > 0 ? title : "(no subject)", TitleLength),
                ["ofs_description"] = Cut(PlainText(email.GetAttributeValue<string>("description")), DescriptionLength),
                ["ofs_caseorigincode"] = new OptionSetValue(Choices.CaseOrigin.Email),
                ["ofs_queue"] = queue.ToEntityReference(),
            };
            if (sender.Contact != null) caseRow["ofs_contact"] = sender.Contact;
            if (sender.Account != null) caseRow["ofs_account"] = sender.Account;
            var owner = queue.GetAttributeValue<EntityReference>("ownerid");
            if (owner != null) caseRow["ownerid"] = owner;
            var caseId = _system.Create(caseRow);
            _system.Update(new Entity("email", email.Id) { ["regardingobjectid"] = new EntityReference("ofs_case", caseId) });
            RemoveQueueItems(email.Id);

            // 7. The automatic reply, written here and sent by the flow, so a failed send can't undo the case.
            var result = Result(caseId, outcome);
            if (queue.GetAttributeValue<bool?>("ofs_sendautomaticresponse") == true)
            {
                result.AcknowledgementId = WriteAcknowledgement(caseId, queue, sender, email.GetAttributeValue<string>("subject"), userId, out var note);
                result.Outcome += " " + note;
            }
            return result;
        }

        private Entity CaseQueue(Entity email)
        {
            var columns = new ColumnSet("ownerid", "emailaddress", "ofs_createcases", "ofs_sendautomaticresponse", "ofs_responsetemplateid", "ofs_replytoclosedcase", "ofs_resolvedsince");
            var accepting = email.GetAttributeValue<EntityReference>("acceptingentityid");
            if (accepting != null && accepting.LogicalName == "queue")
            {
                var q = _system.Retrieve("queue", accepting.Id, columns);
                return q.GetAttributeValue<bool?>("ofs_createcases") == true ? q : null;
            }
            // Without an accepting queue (an email added some other way), the queues it was sent to.
            var parties = new QueryExpression("activityparty") { ColumnSet = new ColumnSet("partyid") };
            parties.Criteria.AddCondition("activityid", ConditionOperator.Equal, email.Id);
            parties.Criteria.AddCondition("participationtypemask", ConditionOperator.In, 2, 3); // To, Cc
            foreach (var p in _system.RetrieveMultiple(parties).Entities)
            {
                var party = p.GetAttributeValue<EntityReference>("partyid");
                if (party == null || party.LogicalName != "queue") continue;
                var q = _system.Retrieve("queue", party.Id, columns);
                if (q.GetAttributeValue<bool?>("ofs_createcases") == true) return q;
            }
            return null;
        }

        /// <summary>The Auto-Submitted header (RFC 3834) marks out-of-office replies and other machine-sent mail.</summary>
        public static bool IsAutomatic(string headers)
        {
            if (string.IsNullOrEmpty(headers)) return false;
            var at = headers.IndexOf("auto-submitted", StringComparison.OrdinalIgnoreCase);
            if (at < 0) return false;
            // The header's value follows its name, however the headers are written ("Auto-Submitted": "no", or Name/Value pairs).
            var after = headers.Substring(at + "auto-submitted".Length, Math.Min(80, headers.Length - at - "auto-submitted".Length));
            var value = Regex.Match(after, "^[\"'\\s:,]*(?:\"?value\"?\\s*:\\s*)?\"?([A-Za-z-]+)", RegexOptions.IgnoreCase);
            return !(value.Success && value.Groups[1].Value.Equals("no", StringComparison.OrdinalIgnoreCase));
        }

        private EntityReference CaseOfRelatedEmail(Entity email)
        {
            foreach (var column in new[] { "parentactivityid", "correlatedactivityid" })
            {
                var other = email.GetAttributeValue<EntityReference>(column);
                if (other == null) continue;
                var regarding = _system.Retrieve("email", other.Id, new ColumnSet("regardingobjectid")).GetAttributeValue<EntityReference>("regardingobjectid");
                if (regarding != null && regarding.LogicalName == "ofs_case") return regarding;
            }
            var thread = email.GetAttributeValue<Guid?>("conversationtrackingid");
            if (thread == null || thread == Guid.Empty) return null;
            var query = new QueryExpression("email") { ColumnSet = new ColumnSet("regardingobjectid"), TopCount = 20 };
            query.Criteria.AddCondition("conversationtrackingid", ConditionOperator.Equal, thread.Value);
            query.Criteria.AddCondition("activityid", ConditionOperator.NotEqual, email.Id);
            query.Criteria.AddCondition("regardingobjectid", ConditionOperator.NotNull);
            query.AddOrder("createdon", OrderType.Descending);
            return _system.RetrieveMultiple(query).Entities.Select(e => e.GetAttributeValue<EntityReference>("regardingobjectid"))
                .FirstOrDefault(r => r != null && r.LogicalName == "ofs_case");
        }

        /// <summary>Words like CASE-000123 in a subject, looked up exactly as case numbers. Any prefix works, so a changed numbering still matches.</summary>
        public static IList<string> NumbersIn(string subject)
        {
            if (string.IsNullOrEmpty(subject)) return new List<string>();
            return Regex.Matches(subject, @"(?<![A-Za-z0-9])[A-Za-z]{1,20}-\d{1,10}(?![0-9])").Cast<Match>().Select(m => m.Value.ToUpperInvariant()).Distinct().Take(5).ToList();
        }

        private EntityReference CaseByNumber(string subject)
        {
            var numbers = NumbersIn(subject);
            if (numbers.Count == 0) return null;
            var query = new QueryExpression("ofs_case") { ColumnSet = new ColumnSet("ofs_ticketnumber"), TopCount = 1 };
            query.Criteria.AddCondition("ofs_ticketnumber", ConditionOperator.In, numbers.Cast<object>().ToArray());
            query.AddOrder("createdon", OrderType.Descending); // a subject with an old and a new case number: the new case
            return _system.RetrieveMultiple(query).Entities.FirstOrDefault()?.ToEntityReference();
        }

        private CaseEmailResult Link(Entity email, EntityReference caseRef, string outcome)
        {
            var now = email.GetAttributeValue<EntityReference>("regardingobjectid");
            if (now == null || now.Id != caseRef.Id) _system.Update(new Entity("email", email.Id) { ["regardingobjectid"] = caseRef });
            RemoveQueueItems(email.Id);
            return Result(caseRef.Id, outcome);
        }

        private sealed class SenderInfo
        {
            public EntityReference Party;
            public string Address;
            public EntityReference Contact;
            public EntityReference Account;
        }

        /// <summary>The sender as Dataverse recognised them: a contact (with their account) or an account.</summary>
        private SenderInfo Sender(Guid emailId)
        {
            var info = new SenderInfo();
            var query = new QueryExpression("activityparty") { ColumnSet = new ColumnSet("partyid", "addressused"), TopCount = 1 };
            query.Criteria.AddCondition("activityid", ConditionOperator.Equal, emailId);
            query.Criteria.AddCondition("participationtypemask", ConditionOperator.Equal, 1); // Sender
            var from = _system.RetrieveMultiple(query).Entities.FirstOrDefault();
            if (from == null) return info;
            info.Party = from.GetAttributeValue<EntityReference>("partyid");
            info.Address = from.GetAttributeValue<string>("addressused");
            if (info.Party?.LogicalName == "contact")
            {
                info.Contact = info.Party;
                var company = _system.Retrieve("contact", info.Party.Id, new ColumnSet("parentcustomerid")).GetAttributeValue<EntityReference>("parentcustomerid");
                if (company != null && company.LogicalName == "account") info.Account = company;
            }
            else if (info.Party?.LogicalName == "account") info.Account = info.Party;
            return info;
        }

        /// <summary>
        /// BL22.11: an automatic reply from the queue to the sender, with the case number, written as a draft on the case.
        /// The flow sends it. A plugin can't: a failed send inside this transaction would undo the new case as well.
        /// The queue's Response Email Template gives its subject and text; without one, a short standard text.
        /// </summary>
        private Guid WriteAcknowledgement(Guid caseId, Entity queue, SenderInfo sender, string originalSubject, Guid userId, out string note)
        {
            var to = new Entity("activityparty");
            if (sender.Party != null && (sender.Party.LogicalName == "contact" || sender.Party.LogicalName == "account")) to["partyid"] = sender.Party;
            else if (!string.IsNullOrEmpty(sender.Address) && UnresolvedAllowed()) to["addressused"] = sender.Address;
            else
            {
                note = "No automatic reply: the sender isn't a known contact or account, and email to unknown addresses is off in the email settings.";
                return Guid.Empty;
            }

            var number = _system.Retrieve("ofs_case", caseId, new ColumnSet("ofs_ticketnumber")).GetAttributeValue<string>("ofs_ticketnumber") ?? "";
            note = "Wrote an automatic reply to send";
            var filled = FillTemplate(queue.GetAttributeValue<string>("ofs_responsetemplateid"), sender, userId, ref note);
            var subject = Clean(filled?.GetAttributeValue<string>("subject"));
            var body = filled?.GetAttributeValue<string>("description");
            if (string.IsNullOrWhiteSpace(body)) body = WebUtility.HtmlEncode(DefaultAcknowledgement).Replace("\r\n", "\n").Replace("\n", "<br>");
            if (subject.Length == 0)
            {
                var original = Clean(originalSubject);
                subject = original.Length > 0 ? "RE: " + original : number;
            }
            var mail = new Entity("email")
            {
                // The case number is added to the subject by the email's own create step (BL22.12).
                ["subject"] = Cut(subject.Replace("{CaseNumber}", number), SubjectLength - number.Length - 3),
                ["description"] = body.Replace("{CaseNumber}", WebUtility.HtmlEncode(number)),
                ["regardingobjectid"] = new EntityReference("ofs_case", caseId),
                ["directioncode"] = true,
                ["from"] = new EntityCollection(new List<Entity> { new Entity("activityparty") { ["partyid"] = queue.ToEntityReference() } }),
                ["to"] = new EntityCollection(new List<Entity> { to }),
            };
            var owner = queue.GetAttributeValue<EntityReference>("ownerid");
            if (owner != null) mail["ownerid"] = owner;
            note += ".";
            return _system.Create(mail);
        }

        /// <summary>
        /// The queue's email template filled in for the sender: a Contact template from the case's contact, an Account template
        /// from its account. A User template is filled in by Dataverse for the calling user whatever record is given, here the
        /// system, so it suits text without user fields and works for every sender. Null, with the reason in the note, when there
        /// is no template or it can't be filled; the standard text is sent instead. Nothing here may fail: a failed call would undo the case.
        /// </summary>
        private Entity FillTemplate(string templateText, SenderInfo sender, Guid userId, ref string note)
        {
            if (string.IsNullOrWhiteSpace(templateText)) { note += " with the standard text (no email template on the queue)"; return null; }
            if (!Guid.TryParse(templateText.Trim(), out var templateId)) { note += " with the standard text: the queue's Response Email Template isn't a template's id"; return null; }
            var query = new QueryExpression("template") { ColumnSet = new ColumnSet("title", "templatetypecode"), TopCount = 1 };
            query.Criteria.AddCondition("templateid", ConditionOperator.Equal, templateId);
            var template = _system.RetrieveMultiple(query).Entities.FirstOrDefault();
            if (template == null) { note += " with the standard text: the queue's email template no longer exists"; return null; }

            var title = template.GetAttributeValue<string>("title");
            var type = template.GetAttributeValue<string>("templatetypecode");
            Guid record;
            switch (type)
            {
                case "contact": record = sender.Contact?.Id ?? Guid.Empty; break;
                case "account": record = sender.Account?.Id ?? Guid.Empty; break;
                case "systemuser": record = userId; break;
                default: record = Guid.Empty; break;
            }
            if (record == Guid.Empty)
            {
                note += " with the standard text: email template \"" + title + "\" is for " + type + " records, and the case has none";
                return null;
            }
            var response = _system.Execute(new OrganizationRequest("InstantiateTemplate")
            {
                ["TemplateId"] = templateId,
                ["ObjectType"] = type,
                ["ObjectId"] = record,
            });
            var mail = (response.Results["EntityCollection"] as EntityCollection)?.Entities.FirstOrDefault();
            note += mail != null ? " from email template \"" + title + "\"" : " with the standard text: email template \"" + title + "\" gave no email";
            return mail;
        }

        private bool UnresolvedAllowed()
        {
            var org = _system.RetrieveMultiple(new QueryExpression("organization") { ColumnSet = new ColumnSet("allowunresolvedpartiesonemailsend"), TopCount = 1 }).Entities.FirstOrDefault();
            return org?.GetAttributeValue<bool?>("allowunresolvedpartiesonemailsend") == true;
        }

        /// <summary>BL22.10 step 8: our cases don't use queue items, so the email leaves the queue's item list.</summary>
        private void RemoveQueueItems(Guid emailId)
        {
            var query = new QueryExpression("queueitem") { ColumnSet = new ColumnSet(false) };
            query.Criteria.AddCondition("objectid", ConditionOperator.Equal, emailId);
            foreach (var item in _system.RetrieveMultiple(query).Entities)
            {
                try { _system.Delete("queueitem", item.Id); }
                catch (Exception e) { _trace?.Trace("Queue item {0} not removed: {1}", item.Id, e.Message); }
            }
        }

        private static CaseEmailResult Result(Guid caseId, string outcome) => new CaseEmailResult { CaseId = caseId, Outcome = outcome };

        // ---------- Text ----------

        /// <summary>A subject without RE:/FW: prefixes and extra spaces.</summary>
        public static string Clean(string subject)
        {
            var s = (subject ?? "").Trim();
            while (true)
            {
                var m = Regex.Match(s, @"^(re|fw|fwd|sv|vs|aw|wg|antw|tr)\s*:\s*", RegexOptions.IgnoreCase);
                if (!m.Success) break;
                s = s.Substring(m.Length);
            }
            return Regex.Replace(s, @"\s+", " ").Trim();
        }

        /// <summary>An email's HTML body as plain text, for the case's Description.</summary>
        public static string PlainText(string html)
        {
            if (string.IsNullOrEmpty(html)) return "";
            var s = Regex.Replace(html, @"<(style|script|head)[^>]*>[\s\S]*?</\1>", "", RegexOptions.IgnoreCase);
            s = Regex.Replace(s, @"<br\s*/?>|</(p|div|li|tr|h[1-6])>", "\n", RegexOptions.IgnoreCase);
            s = Regex.Replace(s, @"<[^>]+>", "");
            s = WebUtility.HtmlDecode(s).Replace("\u00a0", " ").Replace("\r\n", "\n");
            s = Regex.Replace(s, @"[ \t]+\n", "\n");
            s = Regex.Replace(s, @"\n{3,}", "\n\n");
            return s.Trim();
        }

        public static string Cut(string text, int length) => string.IsNullOrEmpty(text) || text.Length <= length ? text ?? "" : text.Substring(0, Math.Max(0, length - 1)) + "…";
    }
}
