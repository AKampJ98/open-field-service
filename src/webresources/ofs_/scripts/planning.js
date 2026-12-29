// Open Field Service · flexible planning form scripts (D52, BL21.14).
// With Assigned Jobs and Pickup off in Field Service Settings, the requirement form hides its Flexible
// Planning section and the resource form its Assigned Jobs, so nothing on them is about assigned jobs.
// Reads the settings through Xrm.WebApi, so it works offline in the technician app too.
/* global Xrm */
var OFS = window.OFS || {};
OFS.Planning = (function () {
  "use strict";

  var cached = null;

  /** Whether jobs can be assigned or opened for pickup. A missing settings row counts as off. */
  function enabled() {
    if (cached) return cached;
    cached = Xrm.WebApi.retrieveMultipleRecords("ofs_fieldservicesetting", "?$select=ofs_assignedjobsandpickup&$filter=statecode eq 0&$top=1").then(function (r) {
      return !!(r.entities[0] && r.entities[0].ofs_assignedjobsandpickup === true);
    }, function () {
      return true; // Unknown: show the fields rather than hide work someone relies on.
    });
    return cached;
  }

  function hideSection(formContext, sectionName) {
    return enabled().then(function (on) {
      if (on) return;
      formContext.ui.tabs.forEach(function (tab) {
        var section = tab.sections.get(sectionName);
        if (section) section.setVisible(false);
      });
    });
  }

  return {
    /** Requirement form, on load: the Flexible Planning section only while assigned jobs are on. */
    onRequirementLoad: function (executionContext) {
      return hideSection(executionContext.getFormContext(), "section_flexible_planning");
    },
    /** Bookable resource form, on load: the Assigned Jobs grid only while assigned jobs are on. */
    onResourceLoad: function (executionContext) {
      return hideSection(executionContext.getFormContext(), "section_assigned_jobs");
    }
  };
})();
window.OFS = OFS;
