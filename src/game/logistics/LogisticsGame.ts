import * as THREE from "three";
import type EngineContext from "@/core/EngineContext";
import type Game from "@/core/Game";
import type { LevelDefinition } from "@/game/logistics/model/LevelDefinition";
import { LEVELS } from "@/game/logistics/model/levels";
import LocationArrows from "@/game/logistics/ui/LocationArrows";
import ShiftHud from "@/game/logistics/ui/ShiftHud";
import ShiftScreens from "@/game/logistics/ui/ShiftScreens";
import { loadTypeface } from "@/game/logistics/ui/typeface";
import Progress from "./Progress";
import ShiftSession from "./ShiftSession";
import {
  Actions,
  CAMERA,
  CHOOSING_CONTEXT,
  LOGISTICS_CONTEXTS,
  LOGISTICS_GRAVITY_Y,
  MENU_CONTEXT,
  OUTDOORS_COLOR,
  PAUSED_CONTEXT,
  REPORT_CONTEXT,
  SHIFT_CONTEXT,
} from "./constants";
import { STRINGS } from "./strings";

type Stage = "choosing" | "starting" | "playing" | "paused" | "report";

/**
 * A calm game about order: a logist carts oxygen cylinders round one hospital
 * floor while the world keeps the books. This class only moves between the
 * chooser, a shift, its pause and its report; the shift itself is a
 * ShiftSession.
 */
export default class LogisticsGame implements Game {
  private readonly hud = new ShiftHud();
  private readonly arrows = new LocationArrows();
  private readonly screens = new ShiftScreens();
  private readonly progress = new Progress();

  private stage: Stage = "choosing";
  private session?: ShiftSession;
  /** The action of the screen option taken this frame with the arrows or the mouse. */
  private takenOnScreen?: string;
  private isDisposed = false;

  public async load(ctx: EngineContext): Promise<void> {
    ctx.cameras.setClipPlanes(CAMERA.nearMeters, CAMERA.farMeters);
    ctx.cameras.setFieldOfView(CAMERA.fieldOfViewDegrees);
    ctx.physics.setGravity(new THREE.Vector3(0, LOGISTICS_GRAVITY_Y, 0));
    ctx.world.scene.background = new THREE.Color(OUTDOORS_COLOR);
    Object.entries(LOGISTICS_CONTEXTS).forEach(([name, bindings]) =>
      ctx.input.defineContext(name, bindings)
    );
    ctx.input.addClickablePanel(this.screens.panel);
    await loadTypeface();
    this.chooseShift(ctx);
  }

  public update(deltaSeconds: number, ctx: EngineContext): void {
    this.takenOnScreen = this.screens.poll(ctx.input);
    switch (this.stage) {
      case "choosing":
        return this.updateChooser(ctx);
      case "playing":
        return this.updateShift(deltaSeconds, ctx);
      case "paused":
        return this.updatePause(ctx);
      case "report":
        return this.updateReport(ctx);
      case "starting":
        // the floor is being built; the keys wait for it
        return;
    }
  }

  public dispose(ctx: EngineContext): void {
    this.isDisposed = true;
    this.leaveSession(ctx);
    ctx.input.removeClickablePanel(this.screens.panel);
    this.hud.dispose();
    this.arrows.dispose();
    this.screens.dispose();
    ctx.world.scene.background = null;
  }

  private chooseShift(ctx: EngineContext): void {
    this.leaveSession(ctx);
    this.showHud(false);
    this.screens.showChooser(
      LEVELS.map((level) => {
        const record = this.progress.recordOf(level.number);
        return {
          levelNumber: level.number,
          isUnlocked: this.progress.isUnlocked(level.number),
          bestScore: record?.bestScore,
          stars: record?.stars ?? 0,
        };
      })
    );
    this.enter("choosing", ctx, CHOOSING_CONTEXT, MENU_CONTEXT);
  }

  private updateChooser(ctx: EngineContext): void {
    const chosen = LEVELS.find(
      (level, index) =>
        this.isAsked(Actions.chooseShift[index], ctx) && this.progress.isUnlocked(level.number)
    );
    if (chosen) {
      void this.startShift(ctx, chosen);
    }
  }

  private async startShift(ctx: EngineContext, level: LevelDefinition): Promise<void> {
    this.enter("starting", ctx);
    this.leaveSession(ctx);
    this.screens.showLoading();

    const session = await ShiftSession.start(ctx, level, this.hud, this.arrows);
    if (this.isDisposed) {
      // the engine was torn down while the floor was being built
      session.dispose(ctx);
      return;
    }
    this.session = session;
    this.screens.hide();
    this.showHud(true);
    this.hud.showBanner(
      STRINGS.banners.shiftStarted(level.number, STRINGS.levels[level.number - 1].name)
    );
    this.enter("playing", ctx, SHIFT_CONTEXT);
  }

  private updateShift(deltaSeconds: number, ctx: EngineContext): void {
    if (!this.session) {
      return;
    }
    this.session.update(deltaSeconds, ctx);
    this.hud.update(deltaSeconds);

    if (this.session.isOver) {
      this.showReport(ctx, this.session);
    } else if (ctx.input.wasPressed(Actions.pause)) {
      this.screens.showPause();
      this.session.isPaused = true;
      this.enter("paused", ctx, PAUSED_CONTEXT, MENU_CONTEXT);
    }
  }

  /** The engine never pauses; the shift does, because its model is simply not advanced. */
  private updatePause(ctx: EngineContext): void {
    if (this.isAsked(Actions.resume, ctx)) {
      this.screens.hide();
      if (this.session) {
        this.session.isPaused = false;
      }
      this.enter("playing", ctx, SHIFT_CONTEXT);
    } else if (this.isAsked(Actions.restart, ctx)) {
      this.restartShift(ctx);
    } else if (this.isAsked(Actions.leave, ctx)) {
      this.chooseShift(ctx);
    }
  }

  private showReport(ctx: EngineContext, session: ShiftSession): void {
    const report = session.report();
    this.progress.keepBest(session.levelNumber, report.total, report.stars);
    session.isPaused = true;
    this.showHud(false);
    this.screens.showReport(session.levelNumber, report, this.nextUnlockedLevel() !== undefined);
    this.enter("report", ctx, REPORT_CONTEXT, MENU_CONTEXT);
  }

  private updateReport(ctx: EngineContext): void {
    const next = this.nextUnlockedLevel();
    if (next && this.isAsked(Actions.nextShift, ctx)) {
      void this.startShift(ctx, next);
    } else if (this.isAsked(Actions.restart, ctx)) {
      this.restartShift(ctx);
    } else if (this.isAsked(Actions.leave, ctx)) {
      this.chooseShift(ctx);
    }
  }

  private restartShift(ctx: EngineContext): void {
    const level = LEVELS.find((candidate) => candidate.number === this.session?.levelNumber);
    if (level) {
      void this.startShift(ctx, level);
    }
  }

  private nextUnlockedLevel(): LevelDefinition | undefined {
    const next = LEVELS.find((level) => level.number === (this.session?.levelNumber ?? 0) + 1);
    return next && this.progress.isUnlocked(next.number) ? next : undefined;
  }

  /** By its own key, or by the arrows and Enter or a click on the screen that is up. */
  private isAsked(action: string, ctx: EngineContext): boolean {
    return this.takenOnScreen === action || ctx.input.wasPressed(action);
  }

  /** With no context active every action reads as released, which is what stands the logist still. */
  private enter(stage: Stage, ctx: EngineContext, ...contexts: string[]): void {
    this.stage = stage;
    ctx.input.useContexts(...contexts);
  }

  private showHud(isVisible: boolean): void {
    this.hud.setVisible(isVisible);
    this.arrows.setVisible(isVisible);
  }

  private leaveSession(ctx: EngineContext): void {
    this.session?.dispose(ctx);
    this.session = undefined;
  }
}
