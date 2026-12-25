// The status icons at the end of the panel and the popovers they open.
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  BatteryCharging,
  BatteryMedium,
  Bell,
  BellDot,
  Lock,
  LogOut,
  Power,
  RotateCcw,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from "lucide-react";
import { setConfig, type Config } from "@/lib/config";
import { clearNotices, notify, useNotices } from "@/lib/notifications";
import { useDesktop, type PowerAction } from "./context";
import { Calendar, formatClock, useNow, useOnline } from "./Panel";

type Popover = "network" | "volume" | "battery" | "notices" | "clock" | "power";

type Battery = EventTarget & { level: number; charging: boolean };
type Connection = { effectiveType?: string; downlink?: number; rtt?: number };

/** The visitor's real battery, in browsers that report one. */
function useBattery() {
  const [state, setState] = useState<{ level: number; charging: boolean }>();
  useEffect(() => {
    let battery: Battery | undefined;
    let stopped = false;
    const read = () =>
      battery && setState({ level: battery.level, charging: battery.charging });
    const { getBattery } = navigator as {
      getBattery?: () => Promise<Battery>;
    };
    getBattery
      ?.call(navigator)
      .then(found => {
        if (stopped) return;
        battery = found;
        read();
        battery.addEventListener("levelchange", read);
        battery.addEventListener("chargingchange", read);
      })
      .catch(() => undefined);
    return () => {
      stopped = true;
      battery?.removeEventListener("levelchange", read);
      battery?.removeEventListener("chargingchange", read);
    };
  }, []);
  return state;
}

function Network({ online }: { online: boolean }) {
  const link = (navigator as { connection?: Connection }).connection;
  return (
    <>
      <strong>{online ? "Connected" : "Disconnected"}</strong>
      {online && link?.downlink !== undefined ? (
        <dl>
          <dt>Speed</dt>
          <dd>about {link.downlink} Mb/s</dd>
          <dt>Latency</dt>
          <dd>about {link.rtt ?? "?"} ms</dd>
          <dt>Quality</dt>
          <dd>{link.effectiveType ?? "unknown"}</dd>
        </dl>
      ) : (
        <p>
          {online
            ? "This browser does not share connection details."
            : "Live data and the web browser need a connection."}
        </p>
      )}
    </>
  );
}

const powerItems: [PowerAction, string, ReactNode][] = [
  ["lock", "Lock screen", <Lock size={15} />],
  ["logout", "Log out", <LogOut size={15} />],
  ["restart", "Restart", <RotateCcw size={15} />],
  ["off", "Shut down", <Power size={15} />],
];

export function Tray({
  config,
  onOpenChange,
}: {
  config: Config;
  onOpenChange: (open: boolean) => void;
}) {
  const { power } = useDesktop();
  const now = useNow();
  const online = useOnline();
  const battery = useBattery();
  const notices = useNotices();
  const [open, setOpen] = useState<Popover | null>(null);
  const [seen, setSeen] = useState(0);
  const tray = useRef<HTMLDivElement>(null);
  const wasOnline = useRef(online);
  const newest = notices[0]?.id ?? 0;

  useEffect(() => onOpenChange(open !== null), [open, onOpenChange]);
  useEffect(() => {
    if (wasOnline.current === online) return;
    wasOnline.current = online;
    notify(online ? "Connected" : "Disconnected", "Network status changed.");
  }, [online]);
  useEffect(() => {
    if (open === "notices") setSeen(newest);
  }, [open, newest]);
  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (
        event instanceof KeyboardEvent
          ? event.key === "Escape"
          : !tray.current?.contains(event.target as Node)
      ) {
        setOpen(null);
      }
    };
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", close);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", close);
    };
  }, [open]);

  const item = (
    id: Popover,
    label: string,
    icon: ReactNode,
    content: ReactNode
  ) => (
    <div className={`tray-item tray-${id}`}>
      <button
        aria-label={label}
        title={label}
        aria-expanded={open === id}
        onClick={() => setOpen(open === id ? null : id)}
      >
        {icon}
      </button>
      {open === id && (
        <div className="popover" role="dialog" aria-label={label}>
          {content}
        </div>
      )}
    </div>
  );
  const audible = config.sound && config.volume > 0;
  const percent = battery && Math.round(battery.level * 100);

  return (
    <div className="tray" ref={tray}>
      {item(
        "network",
        online ? "Network: connected" : "Network: disconnected",
        online ? <Wifi size={16} /> : <WifiOff size={16} />,
        <Network online={online} />
      )}
      {item(
        "volume",
        "Volume",
        audible ? <Volume2 size={16} /> : <VolumeX size={16} />,
        <>
          <strong>Interface sounds</strong>
          <label>
            <input
              type="checkbox"
              checked={config.sound}
              onChange={event => setConfig({ sound: event.target.checked })}
            />{" "}
            On
          </label>
          <input
            type="range"
            aria-label="Volume level"
            min={0}
            max={100}
            step={5}
            value={config.volume}
            disabled={!config.sound}
            onChange={event =>
              setConfig({ volume: Number(event.target.value) })
            }
          />
        </>
      )}
      {battery &&
        item(
          "battery",
          `Battery: ${percent}%`,
          battery.charging ? (
            <BatteryCharging size={17} />
          ) : (
            <BatteryMedium size={17} />
          ),
          <>
            <strong>Your battery: {percent}%</strong>
            <p>{battery.charging ? "Plugged in" : "On battery power"}</p>
          </>
        )}
      {item(
        "notices",
        newest > seen ? "Notifications, new" : "Notifications",
        newest > seen ? <BellDot size={16} /> : <Bell size={16} />,
        notices.length ? (
          <>
            <ul>
              {notices.map(notice => (
                <li key={notice.id}>
                  <strong>{notice.title}</strong>
                  <small>{formatClock(notice.at, config.clock)}</small>
                  {notice.body && <p>{notice.body}</p>}
                </li>
              ))}
            </ul>
            <button className="button" onClick={clearNotices}>
              Clear all
            </button>
          </>
        ) : (
          <p>No notifications.</p>
        )
      )}
      {item(
        "clock",
        "Clock and calendar",
        <>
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
        </>,
        <Calendar now={now} />
      )}
      {item(
        "power",
        "Session menu",
        <Power size={15} />,
        <div className="power-list">
          {powerItems.map(([action, label, icon]) => (
            <button
              key={action}
              onClick={() => {
                setOpen(null);
                power(action);
              }}
            >
              {icon} {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const TOAST_TIME = 5000;

/** Shows each new notification for a few seconds. */
export function Toasts() {
  const notices = useNotices();
  const [, refresh] = useState(0);
  const recent = notices.filter(
    notice => Date.now() - notice.at.getTime() < TOAST_TIME
  );
  const oldest = recent.at(-1);
  useEffect(() => {
    if (!oldest) return;
    const timer = setTimeout(
      () => refresh(count => count + 1),
      Math.max(0, TOAST_TIME - (Date.now() - oldest.at.getTime())) + 20
    );
    return () => clearTimeout(timer);
  });
  return (
    <div className="toasts" role="status">
      {recent.slice(0, 3).map(notice => (
        <div key={notice.id}>
          <strong>{notice.title}</strong>
          {notice.body && <p>{notice.body}</p>}
        </div>
      ))}
    </div>
  );
}
