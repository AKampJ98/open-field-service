// Open Field Service · Work hours editor (D03, BL13.13).
// On the Work Hour Template form, in place of the Calendar Rules subgrid. Users draw the
// pattern on a grid of cycle days; saving writes the Calendar Rule rows, joining neighbouring
// days with the same hours into one row named like "Day 1–5 08:00–16:00". Changes made in the
// editor save themselves a moment later; Save on the top bar saves at once.
import { IInputs, IOutputs } from "./generated/ManifestTypes";
import { cycleDay, addDays, weekday, localBlocks, dayNumber, subtractIntervals, type Template, type DateKey } from "../../shared/availability";

type Block = [number, number]; // minutes from the day's midnight; end may pass 1440 (ends the next day)
interface Row { id?: string; startDay: number; endDay: number | null; start: number; end: number; name: string }

const PREFIX = 583120000;
const STEP = 15;
/** Changes made in the editor save themselves this long after the last one. */
const AUTOSAVE_MS = 1500;
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const hhmm = (m: number) => `${String(Math.floor((m % 1440) / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
/** "07" for 07:00, "07:30" for 07:30: short enough for the calendar cells. */
const shortTime = (m: number) => (m % 60 ? hhmm(m) : hhmm(m).slice(0, 2));
/** Minutes from midnight of a date to a local date-time like "2026-12-24T12:00". */
const minutesFrom = (date: DateKey, value: string) =>
  (dayNumber(value.slice(0, 10)) - dayNumber(date)) * 1440 + Number(value.slice(11, 13)) * 60 + Number(value.slice(14, 16));
const parseTime = (s: string): number | null => {
  const m = /^(\d{1,2}):?(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const v = Number(m[1]) * 60 + Number(m[2]);
  return v >= 0 && v <= 1440 && v % STEP === 0 ? v : null;
};

export class WorkHoursEditor implements ComponentFramework.StandardControl<IInputs, IOutputs> {
  private context!: ComponentFramework.Context<IInputs>;
  private root!: HTMLDivElement;
  private templateId = "";
  private cycleLength = 7;
  private cycleStart: DateKey = "2026-01-05";
  private closureCalendarId: string | null = null;
  private days: Block[][] = [];
  private saved: Row[] = [];
  private selected = new Set<number>();
  private dirty = false;
  private mode: "pattern" | "calendar" = "pattern";
  private status = "";
  private saving = false;
  /** What the Start and End boxes hold, kept across redraws. */
  private startText = "08:00";
  private endText = "16:00";
  private loaded = false;
  private drawnDisabled: boolean | null = null;
  private drag: { day: number; startMin: number; kind: "draw" | "resize-start" | "resize-end"; index?: number; current?: number } | null = null;
  private closures: { name: string; start: string; end: string }[] = [];
  /** The block picked with a click: it shows its delete button, and Delete removes it. */
  private selectedBlock: { day: number; index: number } | null = null;
  /** Repeats Every as saved on the template; while the form holds another value, only Save writes rules. */
  private savedCycleLength = 7;
  private autosaveTimer: number | undefined;
  /** Goes up with every edit, so a save knows whether something changed while it ran. */
  private editVersion = 0;

  public init(context: ComponentFramework.Context<IInputs>, _notify: () => void, _state: ComponentFramework.Dictionary, container: HTMLDivElement): void {
    this.context = context;
    this.root = document.createElement("div");
    this.root.className = "ofs-whe";
    container.appendChild(this.root);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    this.templateId = ((context.mode as any).contextInfo?.entityId ?? "").replace(/[{}]/g, "");
    this.watchFormFields();
    void this.load();
    document.addEventListener("mouseup", this.onMouseUp);
  }

  public updateView(context: ComponentFramework.Context<IInputs>): void {
    // The form calls this often (every change while it is unsaved). The editor draws from its own
    // state, so redraw only when read-only access changes: a rebuild between mouse down and mouse up
    // would swallow the click, and one while typing would take focus out of the time boxes.
    const disabled = context.mode.isControlDisabled;
    this.context = context;
    if (this.loaded && disabled !== this.drawnDisabled) this.render();
  }

  public getOutputs(): IOutputs { return {}; }

  public destroy(): void {
    document.removeEventListener("mouseup", this.onMouseUp);
    window.clearTimeout(this.autosaveTimer);
  }

  // ---------- Data ----------

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private formAttribute(name: string): any {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (window as any).Xrm?.Page?.getAttribute?.(name) ?? null;
  }

  /** Repeats Every and Cycle Start can change on the form before it is saved. */
  private watchFormFields(): void {
    const repeat = this.formAttribute("ofs_repeateverydays");
    const start = this.formAttribute("ofs_cyclestart");
    repeat?.addOnChange(() => { this.setCycleLength(Number(repeat.getValue()) || 7); this.render(); });
    start?.addOnChange(() => { const d: Date | null = start.getValue(); if (d) this.cycleStart = this.toKey(d); this.render(); });
    const closures = this.formAttribute("ofs_businessclosurecalendar");
    closures?.addOnChange(() => {
      const v: { id: string }[] | null = closures.getValue();
      this.closureCalendarId = v?.[0]?.id.replace(/[{}]/g, "").toLowerCase() ?? null;
      void this.loadClosures().then(() => this.render());
    });
  }

  private toKey(d: Date): DateKey {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  private async load(): Promise<void> {
    if (!this.templateId) { this.status = "Save the template first, then draw its work hours."; this.loaded = true; this.render(); return; }
    const api = this.context.webAPI;
    const t = await api.retrieveRecord("ofs_workhourtemplate", this.templateId, "?$select=ofs_repeateverydays,ofs_cyclestart,_ofs_businessclosurecalendar_value");
    const formRepeat = this.formAttribute("ofs_repeateverydays")?.getValue();
    this.cycleStart = (t.ofs_cyclestart as string)?.slice(0, 10) ?? this.cycleStart;
    this.closureCalendarId = (t._ofs_businessclosurecalendar_value as string) ?? null;
    this.savedCycleLength = Number(t.ofs_repeateverydays) || 7;
    this.setCycleLength(Number(formRepeat ?? t.ofs_repeateverydays) || 7);
    this.saved = await this.loadRules();
    this.days = this.blocksFromRows(this.saved, this.cycleLength);
    this.flagRowsOutsideCycle();
    await this.loadClosures();
    this.loaded = true;
    this.render();
  }

  private setCycleLength(n: number): void {
    n = Math.max(1, Math.min(365, n));
    const next: Block[][] = [];
    for (let i = 0; i < n; i++) next.push(this.days[i] ?? []);
    if (n !== this.cycleLength && this.loaded) { this.dirty = true; this.status = ""; }
    this.cycleLength = n;
    this.days = next;
    for (const d of [...this.selected]) if (d >= n) this.selected.delete(d);
  }

  /** Expands rule rows into blocks per cycle day, using the same rules as the availability code (BL13.3). */
  private blocksFromRows(rows: Row[], n: number): Block[][] {
    const template: Template = { id: "", name: "", repeatEveryDays: n, cycleStart: "2026-01-05",
      rules: rows.map((r) => ({ startDay: r.startDay, endDay: r.endDay, startMinutes: r.start, endMinutes: r.end })) };
    const out: Block[][] = [];
    for (let day = 1; day <= n; day++) out.push(localBlocks(template, addDays("2026-01-05", day - 1)));
    return out;
  }

  /** Joins neighbouring days with the same blocks into rows (BL13.13). */
  private rowsFromBlocks(): Row[] {
    const key = (blocks: Block[]) => blocks.map((b) => `${b[0]}-${b[1]}`).join(",");
    const rows: Row[] = [];
    let i = 0;
    while (i < this.days.length) {
      if (!this.days[i].length) { i++; continue; }
      let j = i;
      while (j + 1 < this.days.length && key(this.days[j + 1]) === key(this.days[i])) j++;
      for (const [s, e] of this.days[i]) {
        const label = i === j ? `Day ${i + 1}` : `Day ${i + 1}–${j + 1}`;
        rows.push({ startDay: i + 1, endDay: i === j ? null : j + 1, start: s, end: e % 1440, name: `${label} ${hhmm(s)}–${hhmm(e)}` });
      }
      i = j + 1;
    }
    return rows;
  }

  /** Saved rows for days after Repeats Every are ignored (BL13.3); offer to remove them so the rows match what applies. */
  private flagRowsOutsideCycle(): void {
    const n = this.cycleLength;
    if (!this.saved.some((r) => r.startDay > n || (r.endDay ?? r.startDay) > n)) return;
    this.dirty = true;
    this.status = `Some saved rows are for days after day ${n} and are ignored. Save work hours to remove them.`;
  }

  /** The closures of the template's Business Closure Calendar (local date-times). */
  private async loadClosures(): Promise<void> {
    if (!this.closureCalendarId) { this.closures = []; return; }
    const c = await this.context.webAPI.retrieveMultipleRecords("ofs_businessclosure",
      `?$select=ofs_name,ofs_starttime,ofs_endtime&$filter=_ofs_businessclosurecalendar_value eq ${this.closureCalendarId} and statecode eq 0`);
    this.closures = c.entities.map((x) => ({ name: x.ofs_name as string, start: (x.ofs_starttime as string).slice(0, 16), end: (x.ofs_endtime as string).slice(0, 16) }));
  }

  /** The template's active calendar rules as saved in Dataverse. */
  private async loadRules(): Promise<Row[]> {
    const rows = await this.context.webAPI.retrieveMultipleRecords("ofs_calendarrule",
      `?$select=ofs_name,ofs_startday,ofs_endday,ofs_starttime,ofs_endtime&$filter=_ofs_workhourtemplate_value eq ${this.templateId} and statecode eq 0`);
    return rows.entities.map((r) => ({
      id: r.ofs_calendarruleid as string, startDay: r.ofs_startday as number, endDay: (r.ofs_endday as number) ?? null,
      start: (r.ofs_starttime as number) - PREFIX, end: (r.ofs_endtime as number) - PREFIX, name: (r.ofs_name as string) ?? "",
    }));
  }

  private async save(): Promise<void> {
    if (!this.templateId || this.saving) return;
    window.clearTimeout(this.autosaveTimer);
    const api = this.context.webAPI;
    const version = this.editVersion;
    const wanted = this.rowsFromBlocks();
    const sig = (r: Row) => `${r.startDay}|${r.endDay ?? ""}|${r.start}|${r.end}`;
    const keep = new Map(this.saved.map((r) => [sig(r), r]));
    try {
      this.status = "Saving…"; this.saving = true; this.render();
      for (const r of wanted) {
        const existing = keep.get(sig(r));
        if (existing) {
          keep.delete(sig(r));
          if (existing.name !== r.name) await api.updateRecord("ofs_calendarrule", existing.id!, { ofs_name: r.name });
          continue;
        }
        await api.createRecord("ofs_calendarrule", {
          ofs_name: r.name, ofs_startday: r.startDay, ofs_endday: r.endDay, ofs_starttime: PREFIX + r.start, ofs_endtime: PREFIX + r.end,
          "ofs_WorkHourTemplate@odata.bind": `/ofs_workhourtemplates(${this.templateId})`,
        });
      }
      for (const old of keep.values()) await api.deleteRecord("ofs_calendarrule", old.id!);
      this.saving = false;
      this.context.parameters.rules.refresh();
      if (version !== this.editVersion) {
        // Edited while saving: keep what is drawn, learn what is saved now, and save again shortly.
        this.saved = await this.loadRules();
        this.scheduleAutosave();
        this.render();
        return;
      }
      this.dirty = false;
      this.status = `Saved ${wanted.length} rule${wanted.length === 1 ? "" : "s"}`;
      await this.load();
    } catch (e) {
      // Keep the drawn hours, but re-read what was saved so a second try changes only what is still different.
      this.saving = false;
      this.status = `Couldn't save: ${(e as Error).message}`;
      try { this.saved = await this.loadRules(); } catch { /* keep the old list */ }
      this.render();
    }
  }

  // ---------- Editing ----------

  /** Saves a moment after the last edit, unless the form's Repeats Every is not saved yet. */
  private scheduleAutosave(): void {
    window.clearTimeout(this.autosaveTimer);
    if (!this.templateId) return;
    this.autosaveTimer = window.setTimeout(() => {
      if (this.drag || this.saving) { this.scheduleAutosave(); return; }
      if (!this.dirty) return;
      if (this.cycleLength !== this.savedCycleLength) {
        this.status = "Repeats Every has changed: save the template, or select Save, to apply the new cycle";
        this.render();
        return;
      }
      void this.save();
    }, AUTOSAVE_MS);
  }

  private deleteBlock(day: number, index: number): void {
    this.setBlocks(day, this.days[day].filter((_, i) => i !== index));
    this.selectedBlock = null;
    this.render();
  }

  private setBlocks(day: number, blocks: Block[]): void {
    const sorted = blocks.filter((b) => b[1] > b[0]).sort((a, b) => a[0] - b[0]);
    const merged: Block[] = [];
    for (const b of sorted) {
      const last = merged[merged.length - 1];
      if (last && b[0] <= last[1]) last[1] = Math.max(last[1], b[1]); else merged.push([b[0], b[1]]);
    }
    this.days[day] = merged;
    this.dirty = true;
    this.status = "";
    this.editVersion++;
    this.scheduleAutosave();
  }

  private minuteAt(track: HTMLElement, clientX: number): number {
    const r = track.getBoundingClientRect();
    const m = Math.round(((clientX - r.left) / r.width) * 1440 / STEP) * STEP;
    return Math.max(0, Math.min(1440, m));
  }

  private onMouseUp = (): void => {
    if (!this.drag) return;
    const d = this.drag;
    this.drag = null;
    if (d.current === undefined) { this.render(); return; }
    const blocks = [...this.days[d.day]];
    if (d.kind === "draw") {
      const s = Math.min(d.startMin, d.current), e = Math.max(d.startMin, d.current);
      if (e - s >= STEP) blocks.push([s, e]);
    } else if (d.index !== undefined) {
      const b = [...blocks[d.index]] as Block;
      if (d.kind === "resize-start") b[0] = Math.min(d.current, b[1] - STEP); else b[1] = Math.max(d.current, b[0] + STEP);
      blocks[d.index] = b;
    }
    this.setBlocks(d.day, blocks);
    this.render();
  };

  // ---------- Rendering ----------

  private dayLabel(day: number): string {
    const date = addDays(this.cycleStart, day);
    const wholeWeeks = this.cycleLength % 7 === 0;
    return `Day ${day + 1} ${DAYS[weekday(date)]}${wholeWeeks ? "" : ` ${date.slice(8, 10)}/${date.slice(5, 7)}`}`;
  }

  /** The cycle days that fall on Monday to Friday, or on Saturday and Sunday, from Day 1's date. */
  private daysWhere(test: (wd: number) => boolean): number[] {
    return this.days.map((_, day) => day).filter((day) => test(weekday(addDays(this.cycleStart, day))));
  }

  private select(days: number[]): void {
    this.selected = new Set(days);
    this.render();
  }

  private statusText(): string {
    if (this.status) return this.status;
    if (this.saving) return "Saving…";
    if (this.dirty) return this.cycleLength !== this.savedCycleLength ? "Unsaved: select Save to apply the new cycle" : "Unsaved changes, saving…";
    return this.templateId ? "All changes saved" : "";
  }

  private render(): void {
    const disabled = this.context.mode.isControlDisabled;
    this.drawnDisabled = disabled;
    const totalMin = this.days.flat().reduce((s, b) => s + (b[1] - b[0]), 0);
    const perWeek = (totalMin / 60) * 7 / this.cycleLength;
    this.root.innerHTML = "";
    this.root.tabIndex = 0;
    this.root.onkeydown = (ev) => {
      if (disabled || !this.selectedBlock || this.mode !== "pattern") return;
      if (ev.key === "Delete" || ev.key === "Backspace") { ev.preventDefault(); this.deleteBlock(this.selectedBlock.day, this.selectedBlock.index); }
      if (ev.key === "Escape") { this.selectedBlock = null; this.render(); }
    };

    // Top bar: what the pattern is, whether it is saved, and Save.
    const bar = el("div", "ofs-whe-bar");
    const saveButton = button(this.saving ? "Saving…" : "Save", () => void this.save(), disabled || this.saving || !this.dirty || !this.templateId);
    saveButton.classList.add("ofs-whe-primary");
    saveButton.title = "Saves at once. Changes made here also save themselves a moment later.";
    const status = el("span", `ofs-whe-status${this.status.startsWith("Couldn't") ? " ofs-whe-error" : this.dirty ? " ofs-whe-unsaved" : ""}`, this.statusText());
    bar.append(
      el("span", "ofs-whe-title", `Repeats every ${this.cycleLength} day${this.cycleLength === 1 ? "" : "s"} · Day 1 is ${DAYS[weekday(this.cycleStart)]} ${this.cycleStart}`),
      status,
      button(this.mode === "pattern" ? "Calendar view" : "Pattern view", () => { this.mode = this.mode === "pattern" ? "calendar" : "pattern"; this.render(); }),
      saveButton,
    );
    this.root.appendChild(bar);

    if (this.mode === "calendar") { this.root.appendChild(this.renderCalendar()); return; }

    // Choosing days: tick them on the left, or use a quick pick; then set their hours below.
    const n = this.selected.size;
    const picks = el("div", "ofs-whe-picks");
    picks.append(el("span", "ofs-whe-pickslabel", "Select days:"),
      chip("All", () => this.select(this.days.map((_, d) => d)), disabled),
      chip("Weekdays", () => this.select(this.daysWhere((wd) => wd >= 1 && wd <= 5)), disabled),
      chip("Weekend", () => this.select(this.daysWhere((wd) => wd === 0 || wd === 6)), disabled),
      chip("None", () => this.select([]), disabled || !n));
    this.root.appendChild(picks);

    const grid = el("div", "ofs-whe-grid");
    const scale = el("div", "ofs-whe-row ofs-whe-scale");
    const all = el("label", "ofs-whe-label ofs-whe-check");
    const allBox = el("input");
    allBox.type = "checkbox";
    allBox.disabled = disabled;
    allBox.checked = n > 0 && n === this.days.length;
    allBox.indeterminate = n > 0 && n < this.days.length;
    allBox.setAttribute("aria-label", "Select all days");
    allBox.onchange = () => this.select(allBox.checked ? this.days.map((_, d) => d) : []);
    all.append(allBox, el("span", "", "Day"));
    scale.append(all);
    const ticks = el("div", "ofs-whe-track ofs-whe-ticks");
    for (let h = 0; h <= 24; h += 3) { const t = el("span", "", String(h)); t.style.left = `${(h / 24) * 100}%`; ticks.append(t); }
    scale.append(ticks, el("div", "ofs-whe-sum"));
    grid.appendChild(scale);

    this.days.forEach((blocks, day) => {
      const isSelected = this.selected.has(day);
      const row = el("div", `ofs-whe-row${isSelected ? " ofs-selected" : ""}`);
      const label = el("label", "ofs-whe-label ofs-whe-check");
      label.title = "Tick to select this day. Shift-click to select a range.";
      const box = el("input");
      box.type = "checkbox";
      box.checked = isSelected;
      box.disabled = disabled;
      box.setAttribute("aria-label", `Select ${this.dayLabel(day)}`);
      box.onclick = (ev) => {
        if (ev.shiftKey && this.selected.size) {
          const from = Math.min(...this.selected, day), to = Math.max(...this.selected, day);
          for (let i = from; i <= to; i++) this.selected.add(i);
        } else if (this.selected.has(day)) this.selected.delete(day); else this.selected.add(day);
        this.render();
      };
      label.append(box, el("span", "", this.dayLabel(day)));
      const track = el("div", "ofs-whe-track");
      track.title = disabled ? "" : "Drag to draw working hours in 15-minute steps.";
      blocks.forEach(([s, e], index) => {
        const picked = this.selectedBlock?.day === day && this.selectedBlock.index === index;
        const block = el("div", `ofs-whe-block${picked ? " ofs-picked" : ""}`);
        block.style.left = `${(s / 1440) * 100}%`;
        block.style.width = `${((Math.min(e, 1440) - s) / 1440) * 100}%`;
        block.title = `${hhmm(s)}–${hhmm(e)}${e > 1440 ? " (next day)" : ""}. Drag an edge to change it; × deletes it.`;
        block.append(el("span", "ofs-whe-blocktext", `${hhmm(s)}–${hhmm(e)}${e > 1440 ? " →" : ""}`));
        if (!disabled) {
          for (const side of ["start", "end"] as const) {
            const h = el("span", `ofs-whe-handle ofs-${side}`);
            h.onmousedown = (ev) => { ev.stopPropagation(); this.drag = { day, startMin: side === "start" ? s : e, kind: side === "start" ? "resize-start" : "resize-end", index }; };
            block.appendChild(h);
          }
          const del = el("button", "ofs-whe-del", "×");
          del.type = "button";
          del.title = `Delete ${hhmm(s)}–${hhmm(e)}`;
          del.setAttribute("aria-label", del.title);
          del.onmousedown = (ev) => ev.stopPropagation();
          del.onclick = (ev) => { ev.stopPropagation(); this.deleteBlock(day, index); };
          block.appendChild(del);
          block.onmousedown = (ev) => ev.stopPropagation();
          // A click picks the block; it no longer deletes it.
          block.onclick = () => { this.selectedBlock = picked ? null : { day, index }; this.render(); this.root.focus(); };
        }
        track.appendChild(block);
      });
      if (!disabled) {
        track.onmousedown = (ev) => { const m = this.minuteAt(track, ev.clientX); this.selectedBlock = null; this.drag = { day, startMin: m, kind: "draw", current: m }; };
        track.onmousemove = (ev) => {
          if (!this.drag || this.drag.day !== day) return;
          this.drag.current = this.minuteAt(track, ev.clientX);
          preview.style.display = this.drag.kind === "draw" ? "block" : "none";
          const s = Math.min(this.drag.startMin, this.drag.current), e = Math.max(this.drag.startMin, this.drag.current);
          preview.style.left = `${(s / 1440) * 100}%`; preview.style.width = `${((e - s) / 1440) * 100}%`;
          preview.textContent = `${hhmm(s)}–${hhmm(e)}`;
        };
      }
      const preview = el("div", "ofs-whe-block ofs-preview");
      preview.style.display = "none";
      track.appendChild(preview);
      const sum = blocks.length ? blocks.map(([s, e]) => `${hhmm(s)}–${hhmm(e)}`).join(", ") : "off";
      row.append(label, track, el("div", "ofs-whe-sum", sum));
      grid.appendChild(row);
    });
    this.root.appendChild(grid);

    // Setting hours on the ticked days: active only when days are ticked, and says so.
    const tools = el("div", `ofs-whe-tools${n ? " ofs-active" : ""}`);
    const start = input(this.startText), end = input(this.endText);
    start.addEventListener("input", () => { this.startText = start.value; });
    end.addEventListener("input", () => { this.endText = end.value; });
    const what = n
      ? el("span", "ofs-whe-count", `${n} day${n === 1 ? "" : "s"} selected`)
      : el("span", "ofs-whe-hint", "← Tick days on the left, or use Select days above, to give them the same hours");
    tools.append(what,
      el("label", "", "Start"), start, el("label", "", "End"), end,
      button("Set hours", () => {
        const s = parseTime(start.value), e0 = parseTime(end.value);
        if (s === null || e0 === null) { this.status = "Use times in 15-minute steps, such as 08:00."; this.render(); return; }
        const e = e0 <= s ? e0 + 1440 : e0; // ends the next day
        for (const d of this.selected) this.setBlocks(d, [[s, e]]);
        this.render();
      }, disabled || !n),
      button("Set as off", () => { for (const d of this.selected) this.setBlocks(d, []); this.render(); }, disabled || !n),
    );
    this.root.appendChild(tools);

    const foot = el("div", "ofs-whe-foot");
    foot.append(el("span", "", `${round(totalMin / 60)} h per cycle · ${round(perWeek)} h per week`));
    this.root.appendChild(foot);
  }

  /** The pattern on real dates for the coming four weeks, with closures. */
  private renderCalendar(): HTMLElement {
    const template: Template = { id: "", name: "", repeatEveryDays: this.cycleLength, cycleStart: this.cycleStart,
      rules: this.rowsFromBlocks().map((r) => ({ startDay: r.startDay, endDay: r.endDay, startMinutes: r.start, endMinutes: r.end })) };
    const today = this.toKey(new Date());
    const monday = addDays(today, -((weekday(today) + 6) % 7));
    const table = el("table", "ofs-whe-cal");
    const head = el("tr");
    head.append(el("th", "", "Week of"), ...["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => el("th", "", d)), el("th", "", "Hours"));
    table.appendChild(head);
    for (let w = 0; w < 4; w++) {
      const tr = el("tr");
      const weekStart = addDays(monday, w * 7);
      tr.append(el("td", "", weekStart.slice(5).split("-").reverse().join("/")));
      let minutes = 0;
      for (let i = 0; i < 7; i++) {
        const date = addDays(weekStart, i);
        const blocks = localBlocks(template, date);
        // Closures are local date-times; a closure removes only the hours it covers (BL13.5).
        const dayEnd = Math.max(1440, ...blocks.map((b) => b[1]));
        const closures = this.closures.map((c) => ({ name: c.name, start: minutesFrom(date, c.start), end: minutesFrom(date, c.end) }))
          .filter((c) => c.start < dayEnd && c.end > 0);
        const open = subtractIntervals(blocks.map(([start, end]) => ({ start, end })), closures);
        const fullyClosed = closures.length > 0 && (open.length === 0 || closures.some((c) => c.start <= 0 && c.end >= dayEnd));
        minutes += open.reduce((sum, b) => sum + b.end - b.start, 0);
        const hours = open.map((b) => `${shortTime(b.start)}–${shortTime(b.end)}`).join(", ");
        const text = fullyClosed ? `Closed: ${closures[0].name}` : closures.length ? `${hours} (${closures[0].name})` : hours || "off";
        const td = el("td", fullyClosed ? "ofs-closed" : open.length ? "" : "ofs-off", text);
        td.title = `${date} · Day ${cycleDay(template, date)}${closures.length ? ` · ${closures.map((c) => c.name).join(", ")}` : ""}`;
        tr.append(td);
      }
      tr.append(el("td", "", String(round(minutes / 60))));
      table.appendChild(tr);
    }
    const wrap = el("div", "ofs-whe-calwrap");
    wrap.append(table, el("p", "ofs-whe-note", this.closureCalendarId ? "Closures come from the template's Business Closure Calendar." : "This template has no Business Closure Calendar, so holidays don't close it."));
    return wrap;
  }
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
function button(text: string, onClick: () => void, disabled = false): HTMLButtonElement {
  const b = el("button", "ofs-whe-btn", text);
  b.type = "button"; b.disabled = disabled; b.onclick = onClick;
  return b;
}
function chip(text: string, onClick: () => void, disabled = false): HTMLButtonElement {
  const b = button(text, onClick, disabled);
  b.classList.add("ofs-whe-chip");
  return b;
}
function input(value: string): HTMLInputElement {
  const i = el("input", "ofs-whe-input");
  i.value = value; i.size = 5; i.setAttribute("aria-label", "Time, such as 08:00");
  return i;
}
const round = (n: number) => Math.round(n * 10) / 10;
