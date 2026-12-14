// Open Field Service · Agreement form script and commands (D41, BL16).
// BL16.3: a new booking setup's Auto Generate Work Order starts with Field Service Settings.
// BL16.11: Generate Work Order on a booking date's form calls the Custom API
// ofs_GenerateAgreementWorkOrder, which generates the work order at once, then opens it.
/* global Xrm */
var OFS = window.OFS || {};
OFS.Agreement = (function () {
  "use strict";

  var DATE_TABLE = "ofs_agreementbookingdate";

  function generateRequest(id) {
    return {
      entity: { entityType: DATE_TABLE, id: id },
      getMetadata: function () {
        return {
          boundParameter: "entity",
          parameterTypes: { entity: { typeName: "mscrm." + DATE_TABLE, structuralProperty: 5 } },
          operationType: 0,
          operationName: "ofs_GenerateAgreementWorkOrder",
        };
      },
    };
  }

  function clean(id) {
    return id ? String(id).replace(/[{}]/g, "").toLowerCase() : null;
  }

  function message(error) {
    return (error && (error.message || error.raw)) || String(error);
  }

  /** Generates the work orders of the booking dates one after another; resolves with their ids. */
  function generate(ids) {
    var results = [];
    return ids.reduce(function (chain, id) {
      return chain.then(function () {
        return Xrm.WebApi.online.execute(generateRequest(id)).then(function (response) {
          return response.json();
        }).then(function (body) {
          results.push(body.WorkOrderId);
        });
      });
    }, Promise.resolve()).then(function () { return results; });
  }

  function withProgress(text, work) {
    Xrm.Utility.showProgressIndicator(text);
    return work().then(function (value) {
      Xrm.Utility.closeProgressIndicator();
      return value;
    }, function (error) {
      Xrm.Utility.closeProgressIndicator();
      return Xrm.Navigation.openAlertDialog({ title: "Generate Work Order", text: message(error) }).then(function () { throw error; });
    });
  }

  return {
    /** BL16.3: on a new booking setup, Auto Generate Work Order follows Field Service Settings. */
    onBookingSetupLoad: function (executionContext) {
      var formContext = executionContext.getFormContext();
      if (formContext.ui.getFormType() !== 1) return;
      var attribute = formContext.getAttribute("ofs_autogeneratewo");
      if (!attribute) return;
      Xrm.WebApi.retrieveMultipleRecords("ofs_fieldservicesetting", "?$select=ofs_autogeneratewoforagreementbooking&$filter=statecode eq 0&$orderby=createdon asc&$top=1").then(function (result) {
        var row = result.entities[0];
        if (row && typeof row.ofs_autogeneratewoforagreementbooking === "boolean") attribute.setValue(row.ofs_autogeneratewoforagreementbooking);
      });
    },

    /** BL16.11, on the booking date form: generates its work order and opens it. Parameters: FirstPrimaryItemId. */
    generateFromForm: function (firstPrimaryItemId) {
      var id = clean(firstPrimaryItemId);
      if (!id) return Xrm.Navigation.openAlertDialog({ title: "Generate Work Order", text: "Save the booking date first." });
      return withProgress("Generating the work order…", function () { return generate([id]); }).then(function (ids) {
        if (ids[0]) Xrm.Navigation.openForm({ entityName: "ofs_workorder", entityId: ids[0] });
      }, function () { /* the message is shown */ });
    }
  };
})();
window.OFS = OFS;
