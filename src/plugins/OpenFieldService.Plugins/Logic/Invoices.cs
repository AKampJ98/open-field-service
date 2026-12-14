using System;
using System.Collections.Generic;
using System.Linq;
using Microsoft.Crm.Sdk.Messages;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;
using OpenFieldService.Plugins.Common;

namespace OpenFieldService.Plugins.Logic
{
    /// <summary>BL14: the invoice basis created when a completed work order is posted (D35).</summary>
    public sealed class Invoices
    {
        private readonly IOrganizationService _userService;   // the posting user: technicians can't create invoices (BL14.1)
        private readonly IOrganizationService _systemService; // reads the user's time zone setting

        public Invoices(IOrganizationService userService, IOrganizationService systemService)
        {
            _userService = userService;
            _systemService = systemService;
        }

        /// <summary>
        /// BL14.2, BL14.3: one invoice with a line per used product and service, unless nothing
        /// is billable. Returns the invoice id, or null when no invoice was created.
        /// </summary>
        public Guid? CreateForWorkOrder(Guid workOrderId, Guid postingUserId)
        {
            var existing = new QueryExpression("ofs_invoice") { ColumnSet = new ColumnSet(false), TopCount = 1 };
            existing.Criteria.AddCondition("ofs_workorder", ConditionOperator.Equal, workOrderId);
            if (_userService.RetrieveMultiple(existing).Entities.Count > 0) return null; // one invoice per work order (retries)

            var workOrder = _userService.Retrieve("ofs_workorder", workOrderId, new ColumnSet("ofs_name", "ofs_billingaccount", "ofs_serviceaccount", "ofs_completedon"));
            var lines = BillableLines(workOrderId);
            if (lines.Count == 0) return null;

            var invoice = new Entity("ofs_invoice")
            {
                ["ofs_name"] = workOrder.GetAttributeValue<string>("ofs_name"),
                ["ofs_workorder"] = workOrder.ToEntityReference(),
                ["ofs_customerid"] = workOrder.GetAttributeValue<EntityReference>("ofs_billingaccount") ?? workOrder.GetAttributeValue<EntityReference>("ofs_serviceaccount"),
            };
            var completedOn = workOrder.GetAttributeValue<DateTime?>("ofs_completedon");
            if (completedOn.HasValue) invoice["ofs_datedelivered"] = LocalDate(completedOn.Value, postingUserId);
            var invoiceId = _userService.Create(invoice);

            var number = 1;
            foreach (var line in lines)
            {
                line["ofs_invoiceid"] = new EntityReference("ofs_invoice", invoiceId);
                line["ofs_lineitemnumber"] = number++;
                _userService.Create(line);
            }
            return invoiceId;
        }

        /// <summary>
        /// BL14.3: active Used lines, unless their quantity or duration to bill is 0. Products
        /// first, then services, each in Line Order. Services are billed in hours.
        /// </summary>
        private List<Entity> BillableLines(Guid workOrderId)
        {
            var result = new List<Entity>();

            foreach (var p in UsedLines("ofs_workorderproduct", workOrderId, "ofs_product", "ofs_unit", "ofs_name", "ofs_description", "ofs_quantity", "ofs_qtytobill", "ofs_unitamount", "ofs_discountpercent"))
            {
                var quantity = p.GetAttributeValue<decimal?>("ofs_qtytobill") ?? p.GetAttributeValue<decimal?>("ofs_quantity") ?? 0m;
                if (quantity == 0m) continue;
                result.Add(Line(p, "ofs_product", quantity));
            }

            foreach (var s in UsedLines("ofs_workorderservice", workOrderId, "ofs_service", "ofs_unit", "ofs_name", "ofs_description", "ofs_duration", "ofs_durationtobill", "ofs_unitamount", "ofs_discountpercent"))
            {
                var minutes = s.GetAttributeValue<int?>("ofs_durationtobill") ?? s.GetAttributeValue<int?>("ofs_duration") ?? 0;
                if (minutes == 0) continue;
                result.Add(Line(s, "ofs_service", Math.Round(minutes / 60m, 5)));
            }
            return result;
        }

        private IEnumerable<Entity> UsedLines(string table, Guid workOrderId, params string[] columns)
        {
            var query = new QueryExpression(table) { ColumnSet = new ColumnSet(columns) };
            query.Criteria.AddCondition("ofs_workorder", ConditionOperator.Equal, workOrderId);
            query.Criteria.AddCondition("ofs_linestatus", ConditionOperator.Equal, Choices.LineStatus.Used);
            query.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
            query.AddOrder("ofs_lineorder", OrderType.Ascending);
            query.AddOrder("createdon", OrderType.Ascending);
            return _userService.RetrieveMultiple(query).Entities;
        }

        private static Entity Line(Entity source, string productColumn, decimal quantity)
        {
            var unitAmount = source.GetAttributeValue<Money>("ofs_unitamount");
            var discountPercent = source.GetAttributeValue<decimal?>("ofs_discountpercent");
            var line = new Entity("ofs_invoicedetail")
            {
                ["ofs_productid"] = source.GetAttributeValue<EntityReference>(productColumn),
                ["ofs_uomid"] = source.GetAttributeValue<EntityReference>("ofs_unit"),
                ["ofs_invoicedetailname"] = source.GetAttributeValue<EntityReference>(productColumn)?.Name ?? source.GetAttributeValue<string>("ofs_name"),
                ["ofs_description"] = source.GetAttributeValue<string>("ofs_description") ?? source.GetAttributeValue<string>("ofs_name"),
                ["ofs_quantity"] = quantity,
            };
            if (unitAmount != null)
            {
                line["ofs_priceperunit"] = new Money(unitAmount.Value);
                // Always set when there is a price, so the calculated Extended Amount isn't empty (BL14.4).
                line["ofs_manualdiscountamount"] = new Money(Math.Round(unitAmount.Value * quantity * (discountPercent ?? 0m) / 100m, 2));
            }
            return line;
        }

        /// <summary>The calendar date of a UTC moment in the user's time zone (BL14.2).</summary>
        private DateTime LocalDate(DateTime utc, Guid userId)
        {
            var settings = _systemService.RetrieveMultiple(new QueryExpression("usersettings")
            {
                ColumnSet = new ColumnSet("timezonecode"),
                Criteria = { Conditions = { new ConditionExpression("systemuserid", ConditionOperator.Equal, userId) } },
            }).Entities.FirstOrDefault();
            var code = settings?.GetAttributeValue<int?>("timezonecode");
            if (code == null) return DateTime.SpecifyKind(utc.Date, DateTimeKind.Unspecified);
            var local = (LocalTimeFromUtcTimeResponse)_systemService.Execute(new LocalTimeFromUtcTimeRequest { TimeZoneCode = code.Value, UtcTime = DateTime.SpecifyKind(utc, DateTimeKind.Utc) });
            return DateTime.SpecifyKind(local.LocalTime.Date, DateTimeKind.Unspecified);
        }
    }
}
