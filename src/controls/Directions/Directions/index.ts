// Open Field Service · Directions (D54, BL21.20): where a visit is, on the technician's booking form, with a button that
// opens directions in the phone's own maps app. The address comes from the booking's work order, read through the Web
// API, so it also shows offline (D26); the maps app opens without a connection too and does what it can.

import { IInputs, IOutputs } from "./generated/ManifestTypes";
import { cleanId, el, icon } from "../../shared/dom";
import { addressLine, deviceLinks, type Destination } from "../../shared/directions";

const COLUMNS = "ofs_address1,ofs_address2,ofs_address3,ofs_postalcode,ofs_city,ofs_stateorprovince,ofs_country,ofs_latitude,ofs_longitude";

export class Directions implements ComponentFramework.StandardControl<IInputs, IOutputs> {
  private context!: ComponentFramework.Context<IInputs>;
  private root!: HTMLDivElement;
  private token = 0;
  private timer: number | undefined;

  public init(context: ComponentFramework.Context<IInputs>, _notify: () => void, _state: ComponentFramework.Dictionary, container: HTMLDivElement): void {
    this.context = context;
    this.root = el("div", "ofs-dir");
    container.appendChild(this.root);
    void this.load();
  }

  /** The form was saved or refreshed: the booking may have another work order now. */
  public updateView(context: ComponentFramework.Context<IInputs>): void {
    this.context = context;
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => void this.load(), 300);
  }

  public getOutputs(): IOutputs { return {}; }

  public destroy(): void { window.clearTimeout(this.timer); this.token++; }

  private async load(): Promise<void> {
    const token = ++this.token;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const info = (this.context.mode as any).contextInfo;
    const bookingId = info?.entityTypeName === "ofs_bookableresourcebooking" ? cleanId(info.entityId) : "";
    let to: Destination = { address: "", latitude: null, longitude: null };
    try {
      const booking = bookingId ? await this.context.webAPI.retrieveRecord("ofs_bookableresourcebooking", bookingId, "?$select=_ofs_workorder_value") : null;
      const workOrderId = cleanId(booking?._ofs_workorder_value);
      if (workOrderId) {
        const r = await this.context.webAPI.retrieveRecord("ofs_workorder", workOrderId, `?$select=${COLUMNS}`);
        to = {
          address: addressLine({ address1: r.ofs_address1, address2: r.ofs_address2, address3: r.ofs_address3, postalCode: r.ofs_postalcode, city: r.ofs_city, state: r.ofs_stateorprovince, country: r.ofs_country }),
          latitude: typeof r.ofs_latitude === "number" ? r.ofs_latitude : null, longitude: typeof r.ofs_longitude === "number" ? r.ofs_longitude : null,
        };
      }
    } catch { /* the address can't be read: no directions */ }
    if (token === this.token) this.draw(to);
  }

  private draw(to: Destination): void {
    const links = deviceLinks(to);
    this.root.replaceChildren();
    if (!links.length) { this.root.append(el("div", "ofs-dir-none", "No address.")); return; }
    const actions = el("div", "ofs-dir-actions");
    for (const l of links) {
      const b = el("button", "ofs-dir-btn");
      b.type = "button";
      b.title = `Directions in ${l.label}`;
      b.setAttribute("aria-label", b.title);
      b.append(icon("open", "ofs-dir-icon"), el("span", undefined, l.label));
      b.addEventListener("click", () => this.context.navigation.openUrl(l.url));
      actions.append(b);
    }
    this.root.append(el("div", "ofs-dir-address", to.address || "Position on the map"), actions);
  }
}
