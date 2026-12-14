// Open Field Service · Bookable resource commands (BL20).
// BL20.8: Crew planner on the Crews list opens the crew planner, a custom page with the schedule
// board's code component set to show only the planner.
/* global Xrm */
var OFS = window.OFS || {};
OFS.Resource = (function () {
  "use strict";

  /** The crew planner page's unique name, given by Power Apps when the page was created (D37). */
  var CREW_PLANNER_PAGE = "ofs_crewplanner_e1bf9";

  return {
    /** BL20.8, on the resources list: opens the crew planner in the app's main area. No parameters. */
    openCrewPlanner: function () {
      return Xrm.Navigation.navigateTo({ pageType: "custom", name: CREW_PLANNER_PAGE }, { target: 1 });
    }
  };
})();
window.OFS = OFS;
