// Open Field Service · Case form and commands (D53, BL22).
// BL22.18: opening a case marks its newest email as read.
// BL22.4: Convert to Work Order opens a new work order filled from the case through the relationship's
// column mappings; saving it adds the case's ticked assets as incidents (BL22.6).
// BL22.3: Resolve Case asks for the Resolution first, then closes the case as Problem Solved.
// Information Provided is chosen with the standard Deactivate button. Cancel Case closes it as Canceled.
/* global Xrm */
var OFS = window.OFS || {};
OFS.Case = (function () {
  "use strict";

  var STATUS = { problemSolved: 2, canceled: 583120004 };

  function caseOf(formContext) {
    var id = formContext.data.entity.getId().replace(/[{}]/g, "");
    var title = formContext.getAttribute("ofs_title");
    return { entityType: "ofs_case", id: id, name: (title && title.getValue()) || "" };
  }

  /** The case saved and still active, or an alert saying why not. */
  function ready(formContext, action) {
    if (formContext.ui.getFormType() === 1 || !formContext.data.entity.getId()) {
      return Xrm.Navigation.openAlertDialog({ title: action, text: "Save the case first." }).then(function () { return false; });
    }
    var state = formContext.getAttribute("statecode");
    if (state && state.getValue() !== 0) {
      return Xrm.Navigation.openAlertDialog({ title: action, text: "The case is closed. Reactivate it first." }).then(function () { return false; });
    }
    return (formContext.data.entity.getIsDirty() ? formContext.data.save() : Promise.resolve()).then(function () { return true; });
  }

  function close(formContext, statusCode) {
    formContext.getAttribute("statecode").setValue(1);
    formContext.getAttribute("statuscode").setValue(statusCode);
    return formContext.data.save().then(function () { formContext.data.refresh(false); });
  }

  return {
    /**
     * BL22.18: opening the case marks its newest email as read, for everyone. In the background and without the form's
     * own columns, so the form doesn't become unsaved. Only for people who may change the case (form type 2).
     */
    onLoad: function (executionContext) {
      var formContext = executionContext.getFormContext();
      if (formContext.ui.getFormType() !== 2) return;
      var id = formContext.data.entity.getId().replace(/[{}]/g, "");
      Xrm.WebApi.retrieveRecord("ofs_case", id, "?$select=ofs_unreademail").then(function (row) {
        if (row.ofs_unreademail) return Xrm.WebApi.updateRecord("ofs_case", id, { ofs_unreademail: false });
      }).catch(function () { /* Offline, or not allowed: the case stays unread. */ });
    },

    /** BL22.4: a new work order from this case, filled by the mappings; the user checks it and saves. */
    convertToWorkOrder: function (formContext) {
      return ready(formContext, "Convert to Work Order").then(function (ok) {
        if (!ok) return;
        return Xrm.Navigation.openForm({ entityName: "ofs_workorder", createFromEntity: caseOf(formContext) });
      });
    },

    /** BL22.3: needs a Resolution; then the case is closed as Problem Solved. */
    resolve: function (formContext) {
      return ready(formContext, "Resolve Case").then(function (ok) {
        if (!ok) return;
        var resolution = formContext.getAttribute("ofs_resolution");
        if (!resolution.getValue()) {
          resolution.setRequiredLevel("required");
          var tab = formContext.ui.tabs.get("tab_resolution");
          if (tab) tab.setFocus();
          formContext.getControl("ofs_resolution").setFocus();
          formContext.ui.setFormNotification("Write how the case was solved in Resolution, then choose Resolve Case again.", "INFO", "ofs_resolve");
          return;
        }
        return Xrm.Navigation.openConfirmDialog({ title: "Resolve Case", text: "Close the case as Problem Solved?", confirmButtonLabel: "Resolve" }).then(function (answer) {
          if (!answer.confirmed) return;
          formContext.ui.clearFormNotification("ofs_resolve");
          resolution.setRequiredLevel("none");
          return close(formContext, STATUS.problemSolved);
        });
      });
    },

    /** BL22.3: closes the case as Canceled, after asking. */
    cancel: function (formContext) {
      return ready(formContext, "Cancel Case").then(function (ok) {
        if (!ok) return;
        return Xrm.Navigation.openConfirmDialog({ title: "Cancel Case", text: "Close the case as Canceled? Its work orders stay as they are.", confirmButtonLabel: "Cancel Case", cancelButtonLabel: "Keep Open" }).then(function (answer) {
          if (answer.confirmed) return close(formContext, STATUS.canceled);
        });
      });
    },
  };
})();
window.OFS = OFS;
