import { describe, expect, it } from "vitest";
import {
  focusedWindow,
  initialWm,
  keepReachable,
  MIN_H,
  MIN_W,
  resizeRect,
  snapRect,
  snapZoneAt,
  wmReducer,
  type WmAction,
  type WmState,
} from "./windowManager";

const area = { x: 0, y: 32, w: 1200, h: 768 };
const size = { w: 700, h: 500 };
const run = (...actions: WmAction[]) =>
  actions.reduce<WmState>(wmReducer, initialWm);
const open = (app: string, extra = {}): WmAction => ({
  type: "open",
  app,
  size,
  area,
  ...extra,
});

describe("window manager", () => {
  it("reuses a window unless a fresh one is requested", () => {
    expect(run(open("a"), open("a")).windows).toHaveLength(1);
    expect(run(open("a"), open("a", { fresh: true })).windows).toHaveLength(2);
  });

  it("passes a repeated target on as a new request", () => {
    const [win] = run(
      open("a", { target: "x" }),
      open("a", { target: "x" })
    ).windows;
    expect(win).toMatchObject({ target: "x", request: 1 });
  });

  it("fits new windows inside the area", () => {
    const small = { x: 0, y: 32, w: 390, h: 700 };
    const { rect } = run(open("a", { area: small })).windows[0];
    expect(rect.x).toBeGreaterThanOrEqual(0);
    expect(rect.x + rect.w).toBeLessThanOrEqual(small.w);
    expect(rect.y).toBeGreaterThanOrEqual(small.y);
    expect(rect.y + rect.h).toBeLessThanOrEqual(small.y + small.h);
  });

  it("moves focus to the next window when one is minimised or closed", () => {
    const two = run(open("a"), open("b"));
    const [a, b] = two.windows;
    expect(focusedWindow(two)?.id).toBe(b.id);
    expect(
      focusedWindow(wmReducer(two, { type: "minimize", id: b.id }))?.id
    ).toBe(a.id);
    expect(focusedWindow(wmReducer(two, { type: "close", id: b.id }))?.id).toBe(
      a.id
    );
  });

  it("switches workspace to focus a window that lives elsewhere", () => {
    const state = run(open("a"), { type: "workspace", workspace: 2 });
    expect(focusedWindow(state)).toBeUndefined();
    expect(
      wmReducer(state, { type: "focus", id: state.windows[0].id }).workspace
    ).toBe(0);
  });

  it("remembers the floating size across repeated snaps", () => {
    const start = run(open("a"));
    const { id, rect } = start.windows[0];
    const snapped = [
      { type: "snap", id, zone: "left", area },
      { type: "snap", id, zone: "top-right", area },
    ].reduce<WmState>(
      (state, action) => wmReducer(state, action as WmAction),
      start
    );
    expect(snapped.windows[0].restore).toEqual(rect);
    expect(snapped.windows[0].rect).toEqual({ x: 600, y: 32, w: 600, h: 384 });
  });

  it("pulls windows back when workspaces are removed", () => {
    const state = run({ type: "workspace", workspace: 3 }, open("a"), {
      type: "limitWorkspaces",
      count: 2,
    });
    expect(state.workspace).toBe(1);
    expect(state.windows[0].workspace).toBe(1);
  });

  it("detects snap zones only at the edges", () => {
    expect(snapZoneAt({ x: 2, y: 400 }, area)).toBe("left");
    expect(snapZoneAt({ x: 1199, y: 50 }, area)).toBe("top-right");
    expect(snapZoneAt({ x: 600, y: 33 }, area)).toBe("full");
    expect(snapZoneAt({ x: 600, y: 400 }, area)).toBeNull();
    const left = snapRect("left", area);
    const right = snapRect("right", area);
    expect(left.w + right.w).toBe(area.w);
  });

  it("holds the opposite edge still at the minimum size", () => {
    const start = { x: 100, y: 100, w: 500, h: 400 };
    expect(resizeRect(start, "nw", 900, 900)).toEqual({
      x: 600 - MIN_W,
      y: 500 - MIN_H,
      w: MIN_W,
      h: MIN_H,
    });
  });

  it("never loses the title bar off screen", () => {
    const lost = keepReachable({ x: 9000, y: -400, w: 500, h: 400 }, area);
    expect(lost.x).toBeLessThan(area.w);
    expect(lost.y).toBe(area.y);
  });
});
