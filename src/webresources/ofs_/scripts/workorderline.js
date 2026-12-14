// Open Field Service · Work order product and service form script.
// BL08.3: Unit defaults to the product's default unit and is limited to its unit group.
// BL08.4: quantities use at most the product's Decimals Supported.
// BL08.5: Customer Asset defaults from the line's incident.
// BL08.9: Unit Amount defaults to the product's List Price.
// The product lookup is ofs_product on products and ofs_service on services.
/* global Xrm */
var OFS = window.OFS || {};
OFS.WorkOrderLine = (function () {
  "use strict";

  var product = null; // { id, unitGroupId, decimals }
  var QUANTITIES = ["ofs_quantity", "ofs_estimatequantity", "ofs_qtytobill"];

  function productColumn(formContext) {
    return formContext.getAttribute("ofs_product") ? "ofs_product" : "ofs_service";
  }

  function lookupId(formContext, column) {
    var a = formContext.getAttribute(column);
    var v = a && a.getValue();
    return v && v.length ? v[0].id.replace(/[{}]/g, "") : null;
  }

  function loadProduct(formContext) {
    var id = lookupId(formContext, productColumn(formContext));
    if (!id) { product = null; return Promise.resolve(null); }
    return Xrm.WebApi.retrieveRecord("ofs_product", id,
      "?$select=ofs_price,ofs_quantitydecimal,_ofs_defaultuomid_value,_ofs_defaultuomscheduleid_value").then(function (p) {
      product = {
        id: id,
        price: p.ofs_price === undefined ? null : p.ofs_price,
        decimals: p.ofs_quantitydecimal === undefined || p.ofs_quantitydecimal === null ? 2 : p.ofs_quantitydecimal,
        unitGroupId: p._ofs_defaultuomscheduleid_value,
        unit: p._ofs_defaultuomid_value ? [{ id: p._ofs_defaultuomid_value, name: p["_ofs_defaultuomid_value@OData.Community.Display.V1.FormattedValue"], entityType: "ofs_uom" }] : null,
      };
      return product;
    });
  }

  function filterUnits(formContext) {
    var control = formContext.getControl("ofs_unit");
    if (!control || control.__ofsFiltered) return;
    control.__ofsFiltered = true;
    control.addPreSearch(function () {
      if (!product || !product.unitGroupId) return;
      control.addCustomFilter('<filter type="and"><condition attribute="ofs_uomscheduleid" operator="eq" value="' + product.unitGroupId + '" /></filter>', "ofs_uom");
    });
  }

  function checkDecimals(formContext, column) {
    var attribute = formContext.getAttribute(column);
    var control = formContext.getControl(column);
    if (!attribute || !control) return;
    var value = attribute.getValue();
    var decimals = product ? product.decimals : 2;
    var text = value === null ? "" : String(value);
    var places = text.indexOf(".") >= 0 ? text.length - text.indexOf(".") - 1 : 0;
    if (value !== null && places > decimals) control.setNotification("This product allows at most " + decimals + " decimal places.", "ofs-decimals");
    else control.clearNotification("ofs-decimals");
  }

  /** BL08.3, BL08.9: the product's defaults on a line; also used when a new line opens with its product filled in. */
  function applyProductDefaults(formContext) {
    return loadProduct(formContext).then(function (p) {
        if (!p) return;
        var unit = formContext.getAttribute("ofs_unit");
        if (unit && p.unit) unit.setValue(p.unit); // BL08.3
        var amount = formContext.getAttribute("ofs_unitamount");
        if (amount) amount.setValue(p.price); // BL08.9: the List Price, or empty
        var name = formContext.getAttribute("ofs_name");
        var lookup = formContext.getAttribute(productColumn(formContext)).getValue();
        if (name && !name.getValue() && lookup && lookup.length) name.setValue(lookup[0].name);
        QUANTITIES.forEach(function (c) { checkDecimals(formContext, c); });
      });
  }

  return {
    onLoad: function (executionContext) {
      var formContext = executionContext.getFormContext();
      filterUnits(formContext);
      var unit = formContext.getAttribute("ofs_unit");
      // A new line that opens with its product but no unit gets the product's defaults.
      if (formContext.ui.getFormType() === 1 && lookupId(formContext, productColumn(formContext)) && unit && !unit.getValue()) applyProductDefaults(formContext);
      else loadProduct(formContext);
    },
    onProductChange: function (executionContext) {
      applyProductDefaults(executionContext.getFormContext());
    },
    onQuantityChange: function (executionContext) {
      checkDecimals(executionContext.getFormContext(), executionContext.getEventSource().getName());
    },
    onIncidentChange: function (executionContext) {
      var formContext = executionContext.getFormContext();
      var incidentId = lookupId(formContext, "ofs_workorderincident");
      var asset = formContext.getAttribute("ofs_customerasset");
      if (!incidentId || !asset) return;
      Xrm.WebApi.retrieveRecord("ofs_workorderincident", incidentId, "?$select=_ofs_customerasset_value").then(function (i) {
        if (i._ofs_customerasset_value) {
          asset.setValue([{ id: i._ofs_customerasset_value, name: i["_ofs_customerasset_value@OData.Community.Display.V1.FormattedValue"], entityType: "ofs_customerasset" }]);
        }
      });
    },
  };
})();
window.OFS = OFS;
