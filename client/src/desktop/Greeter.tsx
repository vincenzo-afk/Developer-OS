import { useEffect, useState } from "react";
import { Power } from "lucide-react";
import { profile } from "@/data/portfolio";
import { bootLog } from "@/lib/bootLog";
import type { Config } from "@/lib/config";
import { formatClock, useNow } from "./Panel";
import { BrandMark } from "./ui";

const bootEntries = [
  { id: "normal", label: "Developer OS" },
  { id: "settings", label: "Developer OS (recovery mode: default settings)" },
  { id: "files", label: "Developer OS (recovery mode: original files)" },
] as const;
export type BootEntry = (typeof bootEntries)[number]["id"];

/** The boot loader's menu, shown after a restart. */
export function BootMenu({ onBoot }: { onBoot: (entry: BootEntry) => void }) {
  const [selected, setSelected] = useState(0);
  const [seconds, setSeconds] = useState<number | null>(5);
  useEffect(() => {
    if (seconds === null) return;
    const timer = setTimeout(
      () => (seconds > 1 ? setSeconds(seconds - 1) : onBoot("normal")),
      1000
    );
    return () => clearTimeout(timer);
  }, [seconds, onBoot]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      setSeconds(null);
      if (event.key === "Enter") {
        event.preventDefault();
        onBoot(bootEntries[selected].id);
      } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const step = event.key === "ArrowDown" ? 1 : bootEntries.length - 1;
        setSelected((selected + step) % bootEntries.length);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, onBoot]);
  return (
    <main className="grub">
      <h1>Boot menu</h1>
      <ul>
        {bootEntries.map((entry, index) => (
          <li key={entry.id}>
            <button
              aria-current={index === selected}
              onPointerEnter={() => setSelected(index)}
              onClick={() => onBoot(entry.id)}
            >
              {entry.label}
            </button>
          </li>
        ))}
      </ul>
      <p>Use the arrow keys to choose an entry and Enter to start it.</p>
      <p role="timer">
        {seconds === null
          ? ""
          : `The first entry starts automatically in ${seconds}s.`}
      </p>
    </main>
  );
}

export function BootScreen({ onDone }: { onDone: () => void }) {
  const [shown, setShown] = useState(1);
  useEffect(() => {
    const timer = setTimeout(
      () => (shown < bootLog.length ? setShown(shown + 1) : onDone()),
      shown < bootLog.length ? 90 : 350
    );
    return () => clearTimeout(timer);
  }, [shown, onDone]);
  useEffect(() => {
    window.addEventListener("keydown", onDone);
    return () => window.removeEventListener("keydown", onDone);
  }, [onDone]);
  return (
    <main className="boot" onClick={onDone}>
      <div role="log" aria-label="Boot log">
        {bootLog.slice(0, shown).map(line => (
          <p key={line}>
            [<b>{"  OK  "}</b>] {line}
          </p>
        ))}
      </div>
      <small>Press any key to skip</small>
    </main>
  );
}

export function LoginScreen({
  config,
  locked,
  onLogin,
}: {
  config: Config;
  locked: boolean;
  onLogin: () => void;
}) {
  const now = useNow();
  return (
    <main className="login">
      <header>
        <span>kali</span>
        <time>
          {now.toLocaleDateString([], {
            weekday: "long",
            day: "numeric",
            month: "long",
          })}
          {", "}
          {formatClock(now, config.clock)}
        </time>
      </header>
      <form
        onSubmit={event => {
          event.preventDefault();
          onLogin();
        }}
      >
        <BrandMark size={44} />
        <img src={profile.avatar} alt="" width={88} height={88} />
        <h1>{profile.name}</h1>
        <p>{profile.role}</p>
        <button className="button primary" type="submit" autoFocus>
          {locked ? "Unlock" : "Log in as guest"}
        </button>
        <small>No password needed</small>
      </form>
    </main>
  );
}

/** A machine that is switched off. Any key or click starts it again. */
export function PowerOff({ onStart }: { onStart: () => void }) {
  return (
    <main className="powered-off">
      <button autoFocus onClick={onStart}>
        <Power size={30} aria-hidden="true" />
        Power on
      </button>
    </main>
  );
}
