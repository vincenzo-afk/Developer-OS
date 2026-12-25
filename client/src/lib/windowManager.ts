// Pure window-manager state. React only renders what this reducer returns.
export type Rect = { x: number; y: number; w: number; h: number };
export type SnapZone =
  | "left"
  | "right"
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right"
  | "full";

export type Win<App extends string = string> = {
  id: string;
  app: App;
  rect: Rect;
  /** Geometry to return to after un-maximising or un-snapping. */
  restore: Rect | null;
  maximized: boolean;
  minimized: boolean;
  workspace: number;
  z: number;
  /** What the app was asked to show, for example a path or URL. */
  target?: string;
  /** Increases on every request so that repeating a target still navigates. */
  request: number;
};

export type WmState<App extends string = string> = {
  windows: Win<App>[];
  workspace: number;
  nextZ: number;
};

export type WmAction<App extends string = string> =
  | {
      type: "open";
      app: App;
      size: { w: number; h: number };
      area: Rect;
      target?: string;
      fresh?: boolean;
    }
  | { type: "focus" | "close" | "minimize"; id: string }
  | { type: "maximize"; id: string }
  | { type: "place"; id: string; rect: Rect }
  | { type: "snap"; id: string; zone: SnapZone; area: Rect }
  | { type: "send"; id: string; workspace: number }
  | { type: "workspace"; workspace: number }
  | { type: "showDesktop" | "closeAll" }
  | { type: "fit"; area: Rect }
  | { type: "limitWorkspaces"; count: number };

export const MIN_W = 340;
export const MIN_H = 240;
const TITLE_REACH = 120;

const clamp = (value: number, low: number, high: number) =>
  Math.max(low, Math.min(high, value));

export const initialWm = { windows: [], workspace: 0, nextZ: 1 };

/** The focused window is the topmost visible one on the current workspace. */
export function focusedWindow<App extends string>(state: WmState<App>) {
  return state.windows
    .filter(win => !win.minimized && win.workspace === state.workspace)
    .reduce<
      Win<App> | undefined
    >((top, win) => (!top || win.z > top.z ? win : top), undefined);
}

/** Keeps the title bar reachable: never above the area, never lost sideways. */
export function keepReachable(rect: Rect, area: Rect): Rect {
  return {
    ...rect,
    x: clamp(
      rect.x,
      area.x - rect.w + TITLE_REACH,
      area.x + area.w - TITLE_REACH
    ),
    y: clamp(rect.y, area.y, area.y + Math.max(0, area.h - 40)),
  };
}

export function snapRect(zone: SnapZone, area: Rect): Rect {
  const w = Math.floor(area.w / 2);
  const h = Math.floor(area.h / 2);
  const x = zone.endsWith("right") ? area.x + w : area.x;
  const y = zone.startsWith("bottom") ? area.y + h : area.y;
  if (zone === "full") return area;
  return {
    x,
    y,
    w: zone.endsWith("right") ? area.w - w : w,
    h: zone.includes("-")
      ? zone.startsWith("bottom")
        ? area.h - h
        : h
      : area.h,
  };
}

export function snapZoneAt(
  point: { x: number; y: number },
  area: Rect
): SnapZone | null {
  const reach = 14;
  const corner = 90;
  const left = point.x <= area.x + reach;
  const right = point.x >= area.x + area.w - reach;
  if (left || right) {
    const side = left ? "left" : "right";
    if (point.y < area.y + corner) return `top-${side}`;
    if (point.y > area.y + area.h - corner) return `bottom-${side}`;
    return side;
  }
  return point.y <= area.y + 4 ? "full" : null;
}

export function resizeRect(
  start: Rect,
  edge: string,
  dx: number,
  dy: number
): Rect {
  const next = { ...start };
  if (edge.includes("e")) next.w = Math.max(MIN_W, start.w + dx);
  if (edge.includes("s")) next.h = Math.max(MIN_H, start.h + dy);
  if (edge.includes("w")) {
    next.w = Math.max(MIN_W, start.w - dx);
    next.x = start.x + start.w - next.w;
  }
  if (edge.includes("n")) {
    next.h = Math.max(MIN_H, start.h - dy);
    next.y = start.y + start.h - next.h;
  }
  return next;
}

export function wmReducer<App extends string>(
  state: WmState<App>,
  action: WmAction<App>
): WmState<App> {
  const update = (id: string, change: (win: Win<App>) => Partial<Win<App>>) =>
    state.windows.map(win =>
      win.id === id ? { ...win, ...change(win) } : win
    );
  const raise = (id: string, change: (win: Win<App>) => Partial<Win<App>>) => ({
    ...state,
    nextZ: state.nextZ + 1,
    windows: update(id, win => ({ ...change(win), z: state.nextZ })),
  });

  switch (action.type) {
    case "open": {
      const existing = state.windows
        .filter(win => win.app === action.app)
        .sort((a, b) => b.z - a.z)[0];
      if (existing && !action.fresh) {
        return {
          ...raise(existing.id, win => ({
            minimized: false,
            target: action.target ?? win.target,
            request: win.request + (action.target === undefined ? 0 : 1),
          })),
          workspace: existing.workspace,
        };
      }
      const { area } = action;
      const w = Math.min(action.size.w, area.w - 16);
      const h = Math.min(action.size.h, area.h - 16);
      const step = (state.windows.length % 6) * 28;
      const win: Win<App> = {
        id: `${action.app}-${state.nextZ}`,
        app: action.app,
        rect: {
          w,
          h,
          x: Math.min(
            area.x + Math.max(8, Math.round((area.w - w) / 2) - 60) + step,
            area.x + area.w - w - 8
          ),
          y: Math.min(
            area.y + Math.max(8, Math.round((area.h - h) / 2) - 50) + step,
            area.y + area.h - h - 8
          ),
        },
        restore: null,
        maximized: false,
        minimized: false,
        workspace: state.workspace,
        z: state.nextZ,
        target: action.target,
        request: 0,
      };
      return {
        ...state,
        nextZ: state.nextZ + 1,
        windows: [...state.windows, win],
      };
    }
    case "focus": {
      const win = state.windows.find(item => item.id === action.id);
      if (!win) return state;
      if (focusedWindow(state)?.id === win.id) return state;
      return {
        ...raise(win.id, () => ({ minimized: false })),
        workspace: win.workspace,
      };
    }
    case "close":
      return {
        ...state,
        windows: state.windows.filter(win => win.id !== action.id),
      };
    case "closeAll":
      return { ...state, windows: [] };
    case "minimize":
      return {
        ...state,
        windows: update(action.id, () => ({ minimized: true })),
      };
    case "maximize":
      return raise(action.id, win => ({
        maximized: !win.maximized,
        minimized: false,
      }));
    case "place":
      return {
        ...state,
        windows: update(action.id, () => ({
          rect: action.rect,
          restore: null,
          maximized: false,
        })),
      };
    case "snap":
      return raise(action.id, win =>
        action.zone === "full"
          ? { maximized: true, minimized: false }
          : {
              rect: snapRect(action.zone, action.area),
              restore: win.restore ?? win.rect,
              maximized: false,
              minimized: false,
            }
      );
    case "send":
      return {
        ...state,
        windows: update(action.id, () => ({ workspace: action.workspace })),
      };
    case "workspace":
      return { ...state, workspace: action.workspace };
    case "showDesktop": {
      const here = state.windows.filter(
        win => win.workspace === state.workspace
      );
      const hide = here.some(win => !win.minimized);
      return {
        ...state,
        windows: state.windows.map(win =>
          win.workspace === state.workspace ? { ...win, minimized: hide } : win
        ),
      };
    }
    case "fit":
      return {
        ...state,
        windows: state.windows.map(win => ({
          ...win,
          rect: keepReachable(win.rect, action.area),
        })),
      };
    case "limitWorkspaces": {
      const last = action.count - 1;
      return {
        ...state,
        workspace: Math.min(state.workspace, last),
        windows: state.windows.map(win => ({
          ...win,
          workspace: Math.min(win.workspace, last),
        })),
      };
    }
  }
}
