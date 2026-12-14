// Open Field Service · Service task form script: work order, incident type and agreement booking
// service tasks, and service task types.
// Name, Estimated Duration and Description default from the task type (Work Order Service Task
// specification). BL17.4: the inspection template defaults from the task type too, Has Inspection
// follows the template, and the work order service task's Inspection tab shows only when the task
// has an inspection, and opens by itself. Works offline.
/* global Xrm */
var OFS = window.OFS || {};
OFS.ServiceTask = (function () {
  "use strict";

  var INSPECTION_TAB = "tab_inspection";

  /** Shows the Inspection tab when the task has an inspection; returns the tab when shown. */
  function showInspection(formContext) {
    var tab = formContext.ui.tabs.get(INSPECTION_TAB);
    if (!tab) return null;
    var enabled = formContext.getAttribute("ofs_inspectionenabled");
    var template = formContext.getAttribute("ofs_inspection");
    var has = (enabled && enabled.getValue() === true) || !!(template && template.getValue());
    tab.setVisible(has);
    return has ? tab : null;
  }

  return {
    onLoad: function (executionContext) {
      var formContext = executionContext.getFormContext();
      var tab = showInspection(formContext);
      // A saved task with an inspection opens on its checklist.
      if (tab && formContext.ui.getFormType() !== 1) tab.setFocus();
    },

    onTaskTypeChange: function (executionContext) {
      var formContext = executionContext.getFormContext();
      var value = formContext.getAttribute("ofs_tasktype").getValue();
      if (!value || !value.length) return;
      Xrm.WebApi.retrieveRecord("ofs_servicetasktype", value[0].id.replace(/[{}]/g, ""),
        "?$select=ofs_name,ofs_estimatedduration,ofs_description,_ofs_inspection_value").then(function (t) {
        var set = function (column, v) {
          var a = formContext.getAttribute(column);
          if (a && (a.getValue() === null || a.getValue() === "") && v !== undefined && v !== null) a.setValue(v);
        };
        set("ofs_name", t.ofs_name);
        set("ofs_estimatedduration", t.ofs_estimatedduration);
        set("ofs_description", t.ofs_description);
        var template = formContext.getAttribute("ofs_inspection");
        if (template && !template.getValue() && t._ofs_inspection_value) {
          template.setValue([{ id: t._ofs_inspection_value, entityType: "ofs_inspection",
            name: t["_ofs_inspection_value@OData.Community.Display.V1.FormattedValue"] || "" }]);
          template.fireOnChange();
        }
      });
    },

    onInspectionChange: function (executionContext) {
      var formContext = executionContext.getFormContext();
      var template = formContext.getAttribute("ofs_inspection");
      var enabled = formContext.getAttribute("ofs_inspectionenabled");
      if (template && enabled) enabled.setValue(!!template.getValue());
      showInspection(formContext);
    },
  };
})();
window.OFS = OFS;
