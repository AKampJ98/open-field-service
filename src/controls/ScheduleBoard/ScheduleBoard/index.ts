// Open Field Service · schedule board (D37, BL15).
// A PCF control for a custom page in the back-office app. It reads and writes through the Dataverse
// Web API with the user's own rights, and uses the shared availability code (BL13), so it agrees
// with the work hours editor and the resource calendar (D04).

import { IInputs, IOutputs } from "./generated/ManifestTypes";
import { Board } from "./board/board";
import { PcfHost } from "./board/host";
import { BoardView } from "./board/view";

export class ScheduleBoard implements ComponentFramework.StandardControl<IInputs, IOutputs> {
  private root!: HTMLDivElement;
  private host!: PcfHost;
  private board!: Board;
  private view!: BoardView;

  public init(context: ComponentFramework.Context<IInputs>, _notify: () => void, _state: ComponentFramework.Dictionary, container: HTMLDivElement): void {
    context.mode.trackContainerResize(true);
    this.root = document.createElement("div");
    container.appendChild(this.root);
    this.host = new PcfHost(context);
    this.board = new Board(this.host);
    this.view = new BoardView(this.root, this.board);
    this.board.attach(this.view);
    this.size(context);
    this.view.render();
    void this.board.start();
  }

  public updateView(context: ComponentFramework.Context<IInputs>): void {
    // The board keeps its own state; only the space it is given matters here.
    this.host.setContext(context);
    if (this.size(context)) this.view.renderRows();
  }

  /** On a custom page the board fills the space it is given; on a form it takes most of the window. */
  private size(context: ComponentFramework.Context<IInputs>): boolean {
    const height = context.mode.allocatedHeight > 0 ? `${context.mode.allocatedHeight}px` : "max(640px, calc(100vh - 160px))";
    if (this.root.style.height === height) return false;
    this.root.style.height = height;
    return true;
  }

  public getOutputs(): IOutputs { return {}; }

  public destroy(): void {
    this.board.stop();
    this.view.destroy();
  }
}
