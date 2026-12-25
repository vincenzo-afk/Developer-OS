import {
  Suspense,
  useRef,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type { Config } from "@/lib/config";
import {
  keepReachable,
  resizeRect,
  snapZoneAt,
  type Rect,
  type SnapZone,
  type Win,
} from "@/lib/windowManager";
import { apps, type AppId } from "./registry";
import { AppIcon } from "./ui";

const EDGES = ["n", "s", "e", "w", "ne", "nw", "se", "sw"];

type Props = {
  win: Win<AppId>;
  active: boolean;
  hidden: boolean;
  full: boolean;
  title: string;
  config: Config;
  area: Rect;
  onFocus: () => void;
  onClose: () => void;
  onMinimize: () => void;
  onMaximize: () => void;
  onPlace: (rect: Rect) => void;
  onSnap: (zone: SnapZone) => void;
  onSnapPreview: (zone: SnapZone | null) => void;
  onMenu: (event: MouseEvent) => void;
};

/** Follows the pointer until release, at most once per animation frame. */
function track(
  event: ReactPointerEvent,
  onMove: (dx: number, dy: number, move: PointerEvent) => void,
  onEnd: (moved: boolean) => void
) {
  const { clientX, clientY } = event;
  let frame = 0;
  let moved = false;
  let latest: PointerEvent | null = null;
  const flush = () => {
    frame = 0;
    if (latest) {
      onMove(latest.clientX - clientX, latest.clientY - clientY, latest);
    }
  };
  const move = (next: PointerEvent) => {
    latest = next;
    if (
      !moved &&
      Math.hypot(next.clientX - clientX, next.clientY - clientY) < 4
    ) {
      return;
    }
    moved = true;
    frame ||= requestAnimationFrame(flush);
  };
  const end = () => {
    if (frame) {
      cancelAnimationFrame(frame);
      flush();
    }
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", end);
    window.removeEventListener("pointercancel", end);
    document.body.classList.remove("dragging");
    onEnd(moved);
  };
  // Stops iframes and text selection from swallowing the gesture.
  document.body.classList.add("dragging");
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", end);
  window.addEventListener("pointercancel", end);
}

export function WindowFrame(props: Props) {
  const { win, active, hidden, full, config, area } = props;
  const { view: View } = apps[win.app];
  const { title } = props;
  const zone = useRef<SnapZone | null>(null);
  const titleId = `${win.id}-title`;

  const startDrag = (event: ReactPointerEvent) => {
    if (event.button !== 0 || full) return;
    if ((event.target as HTMLElement).closest("button")) return;
    // Dragging a snapped window gives it back its earlier size.
    const size = win.restore ?? win.rect;
    const ratio = (event.clientX - win.rect.x) / win.rect.w;
    const start = {
      ...size,
      x: win.restore ? event.clientX - size.w * ratio : win.rect.x,
      y: win.rect.y,
    };
    track(
      event,
      (dx, dy, move) => {
        props.onPlace(
          keepReachable({ ...start, x: start.x + dx, y: start.y + dy }, area)
        );
        const next = config.edgeSnap
          ? snapZoneAt({ x: move.clientX, y: move.clientY }, area)
          : null;
        if (next !== zone.current) props.onSnapPreview(next);
        zone.current = next;
      },
      () => {
        if (zone.current) props.onSnap(zone.current);
        zone.current = null;
        props.onSnapPreview(null);
      }
    );
  };

  const startResize = (event: ReactPointerEvent, edge: string) => {
    if (event.button !== 0) return;
    event.preventDefault();
    track(
      event,
      (dx, dy) => {
        const next = resizeRect(win.rect, edge, dx, dy);
        if (next.y >= area.y) props.onPlace(next);
      },
      () => undefined
    );
  };

  const rect = full ? area : win.rect;
  return (
    <section
      className={`window ${active ? "is-active" : ""} ${full ? "is-full" : ""}`}
      aria-labelledby={titleId}
      hidden={hidden}
      style={{
        left: rect.x,
        top: rect.y,
        width: rect.w,
        height: rect.h,
        zIndex: win.z,
      }}
      onPointerDownCapture={props.onFocus}
    >
      <header
        className="titlebar"
        onPointerDown={startDrag}
        onDoubleClick={event => {
          if (!(event.target as HTMLElement).closest("button")) {
            props.onMaximize();
          }
        }}
        onContextMenu={props.onMenu}
      >
        <AppIcon id={win.app} size={18} />
        <h2 id={titleId}>{title}</h2>
        <div className="window-buttons">
          <button
            className="minimize"
            aria-label={`Minimise ${title}`}
            onClick={props.onMinimize}
          />
          <button
            className="maximize"
            aria-label={`${win.maximized ? "Restore" : "Maximise"} ${title}`}
            onClick={props.onMaximize}
          />
          <button
            className="close"
            aria-label={`Close ${title}`}
            onClick={props.onClose}
          />
        </div>
      </header>
      <div className="window-body">
        <Suspense fallback={<p className="empty">Starting {title}…</p>}>
          <View win={win} active={active} />
        </Suspense>
      </div>
      {!full &&
        EDGES.map(edge => (
          <i
            key={edge}
            className={`resize resize-${edge}`}
            onPointerDown={event => startResize(event, edge)}
          />
        ))}
    </section>
  );
}
