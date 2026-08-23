declare module "stats.js" {
  export default class Stats {
    dom: HTMLDivElement;
    begin(): void;
    end(): void;
    update(): void;
    showPanel(panel: number): void;
  }
}
