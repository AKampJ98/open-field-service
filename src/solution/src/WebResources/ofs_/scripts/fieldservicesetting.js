// Open Field Service · Field Service Settings commands (D52, BL21.10, BL21.14, BL21.19).
// Geocode Missing on the settings form opens a dialog, pages/geocodemissing.html, where you choose what to
// geocode; the dialog calls the Custom API ofs_GeocodeMissing until nothing remains.
/* global Xrm */
var OFS = window.OFS || {};
OFS.Settings = (function () {
  "use strict";

  var TITLE = "Geocode Missing";

  return {
    /**
     * BL21.14, on change of Assigned Jobs and Pickup: turning it off gives every assigned or pickup job back
     * to the office when saved, so ask first, and put it back when the answer is no.
     */
    onAssignedJobsChange: function (executionContext) {
      var attribute = executionContext.getEventSource();
      if (attribute.getValue() !== false) return undefined;
      var query = "?$select=ofs_resourcerequirementid&$filter=statecode eq 0 and (_ofs_assignedto_value ne null or ofs_openforpickup eq true)&$top=500";
      return Xrm.WebApi.retrieveMultipleRecords("ofs_resourcerequirement", query).then(function (r) {
        var n = r.entities.length;
        if (!n) return undefined;
        return Xrm.Navigation.openConfirmDialog({
          title: "Turn off assigned jobs and pickup?",
          text: (n >= 500 ? "500 or more jobs are" : n + (n === 1 ? " job is" : " jobs are")) + " assigned to a technician or open for pickup. When you save, they all go back to the office to plan, and the board and the technician app work with bookings only. This can't be undone: turning it on again doesn't give the jobs back.",
          confirmButtonLabel: "Turn off",
        }).then(function (answer) {
          if (!answer.confirmed) attribute.setValue(true);
        });
      });
    },

    /** BL21.19, on change of Azure Maps Drive Times: turning it on says what is different and what it costs, and asks. */
    onDriveTimesChange: function (executionContext) {
      var attribute = executionContext.getEventSource();
      if (attribute.getValue() !== true) return undefined;
      var travel = executionContext.getFormContext().getAttribute("ofs_calculatetravel");
      return Xrm.Navigation.openConfirmDialog({
        title: "Use Azure Maps for drive times?",
        text: "Now: travel is estimated from the straight line and average speeds. It's free, but less exact.\n\n"
          + "With Azure Maps: the drive to a visit follows the real roads, with the traffic expected at that day and time.\n\n"
          + "Price: Microsoft includes 1,000 routes a month, then charges about USD 4.50 per 1,000 (list price, December 2026). Each new or moved visit uses one to three routes.\n\n"
          + "Visits already planned keep the estimate until they are changed. Assign and the suggested order of jobs always use the estimate.\n\n"
          + "It needs an Azure Maps key" + (travel && travel.getValue() !== true ? ", and Calculate Travel, which is off now." : "."),
        confirmButtonLabel: "Turn on",
      }, { width: 520, height: 460 }).then(function (answer) {
        if (!answer.confirmed) attribute.setValue(false);
      });
    },

    /** BL21.10, on the Field Service Settings form: looks up the coordinates of saved addresses. Parameters: PrimaryControl. */
    geocodeMissing: function (primaryControl) {
      var form = primaryControl;
      if (form && form.data && form.data.entity.getIsDirty()) {
        return Xrm.Navigation.openAlertDialog({ title: TITLE, text: "Save the settings first." });
      }
      return Xrm.Navigation.navigateTo({ pageType: "webresource", webresourceName: "ofs_/pages/geocodemissing.html" },
        { target: 2, position: 1, width: { value: 520, unit: "px" }, height: { value: 560, unit: "px" }, title: TITLE });
    }
  };
})();
window.OFS = OFS;
