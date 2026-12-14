// Open Field Service · time-only field (D41).
// Field Service stores Preferred Start Time, Time Window Start and End and Record Generation Time as
// date and time columns, but only the time is used. Dataverse has no time-only column, so the
// standard control shows a date that does nothing. This control shows the same column as a time
// of day only, in the browser's own time field: the time is typed, or picked from the browser's
// small hour and minute list, in the browser's 12- or 24-hour format. It keeps Microsoft's column
// type. The date it writes is 1 January 2000; it is never shown. The columns are time zone
// independent, so 08:00 stays 08:00.

import { IInputs, IOutputs } from "./generated/ManifestTypes";

const PLACEHOLDER_YEAR = 2000;

export class TimeOnly implements ComponentFramework.StandardControl<IInputs, IOutputs> {
  private input!: HTMLInputElement;
  private notify!: () => void;
  private minutes: number | null = null;
  private changed = false;

  public init(context: ComponentFramework.Context<IInputs>, notifyOutputChanged: () => void, _state: ComponentFramework.Dictionary, container: HTMLDivElement): void {
    this.notify = notifyOutputChanged;
    this.input = document.createElement("input");
    this.input.type = "time";
    this.input.className = "ofs-time";
    this.input.setAttribute("aria-label", context.parameters.value.attributes?.DisplayName ?? "Time");
    // "input" fires on every change of the value, also when it is cleared or still incomplete ("").
    this.input.addEventListener("input", () => {
      const minutes = parseTime(this.input.value);
      if (minutes === this.minutes) return;
      this.minutes = minutes;
      this.changed = true;
      this.notify();
    });
    container.appendChild(this.input);
    this.updateView(context);
  }

  public updateView(context: ComponentFramework.Context<IInputs>): void {
    const raw = context.parameters.value.raw;
    // A time zone independent value arrives as the stored clock time in UTC fields (08:00 is
    // 08:00Z), but is saved from the local fields of the value given back (getOutputs). Tested in
    // the browser, 2 December 2026: reading local fields showed 9:00 for 08:00 in Copenhagen, and
    // giving back UTC fields stored 13:30 for 12:30.
    const minutes = raw ? raw.getUTCHours() * 60 + raw.getUTCMinutes() : null;
    if (!this.changed || minutes === this.minutes) {
      this.changed = false;
      this.minutes = minutes;
      // Only when it differs, so the field isn't reset while the user is typing in it.
      const text = formatTime(minutes);
      if (this.input.value !== text) this.input.value = text;
    }
    this.input.disabled = context.mode.isControlDisabled;
    this.input.title = context.parameters.value.attributes?.Description ?? "";
  }

  public getOutputs(): IOutputs {
    if (this.minutes === null) return { value: undefined };
    return { value: new Date(PLACEHOLDER_YEAR, 0, 1, Math.floor(this.minutes / 60), this.minutes % 60) };
  }

  public destroy(): void { /* nothing to release */ }
}

/** The time field's value, "HH:MM" in 24 hours whatever it shows, as minutes after midnight. */
function parseTime(value: string): number | null {
  const m = /^(\d{2}):(\d{2})/.exec(value);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

function formatTime(minutes: number | null): string {
  if (minutes === null) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}
