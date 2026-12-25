import { useEffect, useState } from "react";
import { Lock, Volume2, VolumeX, Wifi, WifiOff } from "lucide-react";
import { profile } from "@/data/portfolio";
import { setConfig, type Config } from "@/lib/config";
import type { Win } from "@/lib/windowManager";
import { apps, launchers, type AppId } from "./registry";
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

function Calendar({ now }: { now: Date }) {
  const [offset, setOffset] = useState(0);
  const month = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const lead = (month.getDay() + 6) % 7;
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  return (
    <div className="calendar" role="dialog" aria-label="Calendar">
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
  onLock: () => void;
};

export function Panel(props: Props) {
  const { config, windows, workspace } = props;
  const now = useNow();
  const online = useOnline();
  const [calendar, setCalendar] = useState(false);

  useEffect(() => {
    if (!calendar) return;
    const close = (event: Event) => {
      const inside =
        event.target instanceof Element && event.target.closest(".clock-area");
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !inside) {
        setCalendar(false);
      }
    };
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", close);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", close);
    };
  }, [calendar]);

  return (
    <nav
      className={`panel ${props.menuOpen || calendar ? "is-held" : ""}`}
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
              aria-label={`${apps[win.app].title}${win.minimized ? ", minimised" : ""}`}
              aria-pressed={props.focusedId === win.id}
              title={apps[win.app].title}
              onClick={() => props.onTask(win)}
              onContextMenu={event => props.onTaskMenu(event, win)}
            >
              <AppIcon id={win.app} size={18} />
              {config.panelLabels && <span>{apps[win.app].title}</span>}
            </button>
          ))}
      </div>
      <div className="tray">
        <span
          role="img"
          title={online ? "Online" : "Offline"}
          aria-label={online ? "Online" : "Offline"}
        >
          {online ? <Wifi size={16} /> : <WifiOff size={16} />}
        </span>
        <button
          aria-label="Interface sounds"
          aria-pressed={config.sound}
          title={config.sound ? "Mute sounds" : "Enable sounds"}
          onClick={() => setConfig({ sound: !config.sound })}
        >
          {config.sound ? <Volume2 size={16} /> : <VolumeX size={16} />}
        </button>
        <div className="clock-area">
          <button
            aria-expanded={calendar}
            aria-label="Clock and calendar"
            onClick={() => setCalendar(!calendar)}
          >
            {config.clockDate && (
              <span className="clock-date">
                {now.toLocaleDateString([], {
                  weekday: "short",
                  day: "numeric",
                  month: "short",
                })}
              </span>
            )}
            <time>{formatClock(now, config.clock)}</time>
          </button>
          {calendar && <Calendar now={now} />}
        </div>
        <button aria-label="Lock screen" title="Lock" onClick={props.onLock}>
          <Lock size={15} />
        </button>
      </div>
    </nav>
  );
}
