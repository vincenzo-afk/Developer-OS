import { useEffect, useState } from "react";
import { profile } from "@/data/portfolio";
import type { Config } from "@/lib/config";
import type { Win } from "@/lib/windowManager";
import { apps, launchers, type AppId } from "./registry";
import { Tray } from "./Tray";
import { AppIcon, BrandMark } from "./ui";

export function useNow(interval = 1000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), interval);
    return () => clearInterval(timer);
  }, [interval]);
  return now;
}

export function useOnline() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}

export const formatClock = (now: Date, style: Config["clock"]) =>
  now.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: style === "h24s" ? "2-digit" : undefined,
    hour12: style === "h12",
  });

export function Calendar({ now }: { now: Date }) {
  const [offset, setOffset] = useState(0);
  const month = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const lead = (month.getDay() + 6) % 7;
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  return (
    <div className="calendar">
      <header>
        <button
          aria-label="Previous month"
          onClick={() => setOffset(offset - 1)}
        >
          ‹
        </button>
        <strong>
          {month.toLocaleDateString([], { month: "long", year: "numeric" })}
        </strong>
        <button aria-label="Next month" onClick={() => setOffset(offset + 1)}>
          ›
        </button>
      </header>
      <div className="calendar-grid">
        {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map(day => (
          <small key={day}>{day}</small>
        ))}
        {Array.from({ length: lead }, (_, index) => (
          <i key={index} />
        ))}
        {Array.from({ length: days }, (_, index) => (
          <span
            key={index}
            className={
              offset === 0 && index + 1 === now.getDate() ? "today" : undefined
            }
          >
            {index + 1}
          </span>
        ))}
      </div>
      <p>
        Vellore{" "}
        {now.toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          timeZone: profile.timezone,
        })}
      </p>
    </div>
  );
}

type Props = {
  config: Config;
  windows: Win<AppId>[];
  focusedId?: string;
  workspace: number;
  menuOpen: boolean;
  onMenu: () => void;
  onLaunch: (id: AppId) => void;
  onTask: (win: Win<AppId>) => void;
  onTaskMenu: (event: React.MouseEvent, win: Win<AppId>) => void;
  onWorkspace: (index: number) => void;
  titleOf: (win: Win<AppId>) => string;
};

export function Panel(props: Props) {
  const { config, windows, workspace } = props;
  const [trayOpen, setTrayOpen] = useState(false);

  return (
    <nav
      className={`panel ${props.menuOpen || trayOpen ? "is-held" : ""}`}
      aria-label="Panel"
    >
      <button
        className="menu-button"
        aria-label="Applications menu"
        aria-expanded={props.menuOpen}
        title="Applications (Ctrl+K)"
        onClick={props.onMenu}
      >
        <BrandMark size={20} />
      </button>
      {config.panelLaunchers && (
        <div className="launchers">
          {launchers.map(id => (
            <button
              key={id}
              aria-label={`Open ${apps[id].title}`}
              title={apps[id].title}
              onClick={() => props.onLaunch(id)}
            >
              <AppIcon id={id} size={22} />
            </button>
          ))}
        </div>
      )}
      {config.panelPager && config.workspaces > 1 && (
        <div className="pager" role="group" aria-label="Workspaces">
          {Array.from({ length: config.workspaces }, (_, index) => (
            <button
              key={index}
              aria-label={`Workspace ${index + 1}`}
              aria-pressed={index === workspace}
              className={
                windows.some(win => win.workspace === index)
                  ? "occupied"
                  : undefined
              }
              onClick={() => props.onWorkspace(index)}
            >
              {index + 1}
            </button>
          ))}
        </div>
      )}
      <div className="tasks">
        {windows
          .filter(win => win.workspace === workspace)
          .map(win => (
            <button
              key={win.id}
              className={win.minimized ? "is-minimized" : undefined}
              aria-label={`${props.titleOf(win)}${win.minimized ? ", minimised" : ""}`}
              aria-pressed={props.focusedId === win.id}
              title={props.titleOf(win)}
              onClick={() => props.onTask(win)}
              onContextMenu={event => props.onTaskMenu(event, win)}
            >
              <AppIcon id={win.app} size={18} />
              {config.panelLabels && <span>{props.titleOf(win)}</span>}
            </button>
          ))}
      </div>
      <Tray config={config} onOpenChange={setTrayOpen} />
    </nav>
  );
}
