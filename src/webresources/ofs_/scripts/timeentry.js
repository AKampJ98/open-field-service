// Open Field Service · Time entry form script.
// BL10.1: Duration = End − Start in minutes, and End must be after Start.
// BL10.2: Start and Duration without End give End = Start + Duration.
// BL10.4: a new entry's Bookable Resource defaults to the current user's resource.
/* global Xrm */
var OFS = window.OFS || {};
OFS.TimeEntry = (function () {
  "use strict";

  function attr(formContext, name) { return formContext.getAttribute(name); }

  function recalculate(formContext, changed) {
    var start = attr(formContext, "ofs_start").getValue();
    var end = attr(formContext, "ofs_end").getValue();
    var duration = attr(formContext, "ofs_duration");
    var endControl = formContext.getControl("ofs_end");
    if (endControl) endControl.clearNotification("ofs-end");

    if (start && end && changed !== "ofs_duration") {
      if (end <= start) {
        if (endControl) endControl.setNotification("End must be after Start.", "ofs-end");
        return;
      }
      duration.setValue(Math.round((end - start) / 60000));
      return;
    }
    if (start && duration.getValue() !== null && (!end || changed === "ofs_duration")) {
      attr(formContext, "ofs_end").setValue(new Date(start.getTime() + duration.getValue() * 60000));
    }
  }

  function defaultResource(formContext) {
    var resource = attr(formContext, "ofs_bookableresource");
    if (!resource || resource.getValue()) return;
    var userId = Xrm.Utility.getGlobalContext().userSettings.userId.replace(/[{}]/g, "");
    Xrm.WebApi.retrieveMultipleRecords("ofs_bookableresource",
      "?$select=ofs_bookableresourceid,ofs_name&$filter=_ofs_userid_value eq " + userId + " and statecode eq 0&$top=1").then(function (r) {
      if (r.entities.length && !resource.getValue()) {
        resource.setValue([{ id: r.entities[0].ofs_bookableresourceid, name: r.entities[0].ofs_name, entityType: "ofs_bookableresource" }]);
      }
    });
  }

  return {
    onLoad: function (executionContext) {
      var formContext = executionContext.getFormContext();
      if (formContext.ui.getFormType() === 1) defaultResource(formContext);
    },
    onTimeChange: function (executionContext) {
      recalculate(executionContext.getFormContext(), executionContext.getEventSource().getName());
    },
  };
})();
window.OFS = OFS;
