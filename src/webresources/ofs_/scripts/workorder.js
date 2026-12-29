// Open Field Service · Work order form script.
// BL01.2, BL01.5: Service Account is required when the work order type requires it.
// BL03.15: Primary Incident Type is required when the work order type has Incident Required, the same way.
// BL03.14: choosing a Primary Incident Type on a work order without a type fills the type from the
// incident type's Default Work Order Type, as in Field Service.
// BL02.1–BL02.3: the service address follows the functional location, then the service
// account, then the reported-by contact, copied as one unit.
// BL22.4: a new work order opened from a case arrives with those lookups filled by the mapping, so it
// fills its type and address on opening, as if they had been chosen on the form.
// Uses Xrm.WebApi, so it also works offline in the technician app.
/* global Xrm */
var OFS = window.OFS || {};
OFS.WorkOrder = (function () {
  "use strict";

  var ADDRESS = ["ofs_address1", "ofs_address2", "ofs_address3", "ofs_city", "ofs_stateorprovince", "ofs_postalcode", "ofs_country", "ofs_latitude", "ofs_longitude"];
  var LOCATION_COLUMNS = ADDRESS;
  var CUSTOMER_COLUMNS = ["address1_line1", "address1_line2", "address1_line3", "address1_city", "address1_stateorprovince", "address1_postalcode", "address1_country", "address1_latitude", "address1_longitude"];

  function lookupId(formContext, column) {
    var value = formContext.getAttribute(column) && formContext.getAttribute(column).getValue();
    return value && value.length ? value[0].id.replace(/[{}]/g, "") : null;
  }

  // BL01.2, BL03.15: on a new work order and when the type changes, never on load of an existing one
  // (BL01.5), so tightening a type doesn't block saving older orders.
  function applyTypeRequirements(formContext) {
    var account = formContext.getAttribute("ofs_serviceaccount");
    var incident = formContext.getAttribute("ofs_primaryincidenttype");
    var typeId = lookupId(formContext, "ofs_workordertype");
    if (!typeId) {
      if (account) account.setRequiredLevel("none");
      if (incident) incident.setRequiredLevel("none");
      return Promise.resolve();
    }
    return Xrm.WebApi.retrieveRecord("ofs_workordertype", typeId, "?$select=ofs_requireserviceaccount,ofs_incidentrequired").then(function (type) {
      if (account) account.setRequiredLevel(type.ofs_requireserviceaccount ? "required" : "none");
      if (incident) incident.setRequiredLevel(type.ofs_incidentrequired ? "required" : "none");
    });
  }

  // BL03.14: an empty Work Order Type takes the incident type's Default Work Order Type.
  function fillDefaultType(formContext) {
    var type = formContext.getAttribute("ofs_workordertype");
    var incidentTypeId = lookupId(formContext, "ofs_primaryincidenttype");
    if (!type || type.getValue() || !incidentTypeId) return Promise.resolve();
    return Xrm.WebApi.retrieveRecord("ofs_incidenttype", incidentTypeId, "?$select=_ofs_defaultworkordertype_value").then(function (row) {
      var id = row._ofs_defaultworkordertype_value;
      if (!id || type.getValue()) return;
      type.setValue([{ id: id, name: row["_ofs_defaultworkordertype_value@OData.Community.Display.V1.FormattedValue"] || "", entityType: "ofs_workordertype" }]);
      type.fireOnChange(); // applies the type's requirements (BL01.2, BL03.15)
    });
  }

  function usable(values) {
    // A usable address: a street, city or postal code, or coordinates (BL02.1).
    return !!(values[0] || values[3] || values[5] || (values[7] !== null && values[7] !== undefined && values[8] !== null && values[8] !== undefined));
  }

  function readSource(table, id, columns) {
    return Xrm.WebApi.retrieveRecord(table, id, "?$select=" + columns.join(",")).then(function (row) {
      return columns.map(function (c) { return row[c] === undefined ? null : row[c]; });
    });
  }

  // BL02.3: when one of the lookups changes, fill the address from the first usable source.
  function fillAddress(formContext) {
    var sources = [
      ["ofs_functionallocation", lookupId(formContext, "ofs_functionallocation"), LOCATION_COLUMNS],
      ["account", lookupId(formContext, "ofs_serviceaccount"), CUSTOMER_COLUMNS],
      ["contact", lookupId(formContext, "ofs_reportedbycontact"), CUSTOMER_COLUMNS],
    ].filter(function (s) { return s[1]; });

    function next(i) {
      if (i >= sources.length) return Promise.resolve(); // no usable source: keep what is there
      return readSource(sources[i][0], sources[i][1], sources[i][2]).then(function (values) {
        if (!usable(values)) return next(i + 1);
        ADDRESS.forEach(function (column, k) {
          var attribute = formContext.getAttribute(column);
          if (attribute) attribute.setValue(values[k]); // BL02.2: all parts from one source
        });
      });
    }
    return next(0);
  }

  return {
    onLoad: function (executionContext) {
      var formContext = executionContext.getFormContext();
      if (formContext.ui.getFormType() !== 1) return;
      applyTypeRequirements(formContext);
      if (lookupId(formContext, "ofs_servicerequest")) {
        fillDefaultType(formContext);
        fillAddress(formContext);
      }
    },
    onWorkOrderTypeChange: function (executionContext) {
      applyTypeRequirements(executionContext.getFormContext());
    },
    onPrimaryIncidentTypeChange: function (executionContext) {
      fillDefaultType(executionContext.getFormContext());
    },
    onAddressSourceChange: function (executionContext) {
      fillAddress(executionContext.getFormContext());
    },
  };
})();
window.OFS = OFS;
