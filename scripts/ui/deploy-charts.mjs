// System charts for inspection reporting (BL17.10, inspections design "Analysis and reporting"):
// on Inspection Question Responses and on work order service tasks. They show beside any of the
// table's views (Show chart), and administrators can put them on dashboards of their own; the app
// ships no dashboard (owner, 3 December 2026). Safe to run again: a chart with the same name on the
// same table is updated.
//
// Run: node ui/deploy-charts.mjs

import { pathToFileURL } from "node:url";
import { get, post, patch, q, log } from "../lib/dataverse.mjs";

const FONT = "{0}";
const axis = (name) => `<${name} LabelAutoFitMinFontSize="8" TitleForeColor="59, 59, 59" TitleFont="${FONT}, 10.5px" LineColor="165, 172, 181" IntervalAutoMode="VariableCount"><MajorGrid LineColor="${name === "AxisY" ? "239, 242, 246" : "Transparent"}" /><MajorTickMark LineColor="165, 172, 181" /><LabelStyle Font="${FONT}, 10.5px" ForeColor="59, 59, 59" /></${name}>`;
const legend = `<Legends><Legend Alignment="Center" LegendStyle="Table" Docking="Bottom" IsEquallySpacedItems="True" Font="${FONT}, 11px" ShadowColor="0, 0, 0, 0" ForeColor="59, 59, 59" /></Legends>`;
const titles = `<Titles><Title Alignment="TopLeft" DockingOffset="-3" Font="${FONT}, 13px" ForeColor="59, 59, 59" /></Titles>`;
const presentation = (chartType, withLegend) => `<Chart Palette="None" PaletteCustomColors="15,108,189; 196,49,75; 98,100,167; 0,145,110; 202,80,16; 0,120,212; 135,100,184; 194,57,179">`
  + `<Series><Series ChartType="${chartType}" IsValueShownAsLabel="${chartType === "Pie" ? "True" : "False"}" Font="${FONT}, 9.5px" LabelForeColor="59, 59, 59" CustomProperties="PointWidth=0.75, MaxPixelPointWidth=40"${chartType === "Pie" ? ' Label="#PERCENT{P0}"' : ""} /></Series>`
  + `<ChartAreas><ChartArea BorderColor="White" BorderDashStyle="Solid">${axis("AxisY")}${axis("AxisX")}</ChartArea></ChartAreas>${titles}${withLegend ? legend : ""}</Chart>`;

/** A chart that counts or averages rows, grouped by one column, or by two (the second gives the series). */
const data = (table, measure, groupBy) => `<datadefinition><fetchcollection><fetch mapping="logical" aggregate="true"><entity name="${table}">`
  + `<attribute alias="aggregate_column" name="${measure.column}" aggregate="${measure.aggregate}" />`
  + groupBy.map((g, i) => `<attribute groupby="true" alias="groupby_column${i ? i + 1 : ""}" name="${g}" />`).join("")
  + `</entity></fetch></fetchcollection><categorycollection><category alias="groupby_column"><measurecollection><measure alias="aggregate_column" /></measurecollection></category></categorycollection></datadefinition>`;

export const CHARTS = [
  { table: "ofs_questionresponse", name: "Answers by Response", description: "How often each answer was given (BL17.10).",
    data: data("ofs_questionresponse", { column: "ofs_questionresponseid", aggregate: "count" }, ["ofs_response"]), presentation: presentation("Bar", false) },
  { table: "ofs_questionresponse", name: "Answers by Question and Response", description: "Each question's answers, stacked: for example the share of No per question (BL17.10).",
    data: data("ofs_questionresponse", { column: "ofs_questionresponseid", aggregate: "count" }, ["ofs_name", "ofs_response"]), presentation: presentation("StackedBar", true) },
  { table: "ofs_questionresponse", name: "Average Number Value by Question", description: "The average of number answers and numeric ratings per question (BL17.10).",
    data: data("ofs_questionresponse", { column: "ofs_numericvalue", aggregate: "avg" }, ["ofs_name"]), presentation: presentation("Bar", false) },
  { table: "ofs_workorderservicetask", name: "Inspection Results", description: "Inspections by the technician's Result: Pass, Fail, Partial Success, NA (BL17.7).",
    data: data("ofs_workorderservicetask", { column: "ofs_workorderservicetaskid", aggregate: "count" }, ["ofs_inspectiontaskresult"]), presentation: presentation("Pie", true) },
];

export async function deployCharts() {
  const ids = new Map();
  for (const c of CHARTS) {
    const body = { name: c.name, description: c.description, primaryentitytypecode: c.table, datadescription: c.data, presentationdescription: c.presentation, isdefault: false };
    const existing = (await get(`savedqueryvisualizations?$select=savedqueryvisualizationid&$filter=primaryentitytypecode eq ${q(c.table)} and name eq ${q(c.name)}`)).value[0];
    let id = existing?.savedqueryvisualizationid;
    if (id) { await patch(`savedqueryvisualizations(${id})`, body); log("updated chart", c.table, `"${c.name}"`); }
    else { id = (await post("savedqueryvisualizations", body, { solution: true })).entityId; log("created chart", c.table, `"${c.name}"`); }
    await post("AddSolutionComponent", { ComponentId: id, ComponentType: 59, SolutionUniqueName: "OpenFieldService", AddRequiredComponents: false });
    ids.set(`${c.table}|${c.name}`, id);
  }
  const tables = [...new Set(CHARTS.map((c) => c.table))];
  await post("PublishXml", { ParameterXml: `<importexportxml><entities>${tables.map((t) => `<entity>${t}</entity>`).join("")}</entities></importexportxml>` });
  log("Published charts.");
  return ids;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await deployCharts();
