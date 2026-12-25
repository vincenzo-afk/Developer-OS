import { useEffect, useState } from "react";
import { Power } from "lucide-react";
import { profile } from "@/data/portfolio";
import { bootLog } from "@/lib/bootLog";
import type { Config } from "@/lib/config";
import { formatClock, useNow } from "./Panel";
import { BrandMark } from "./ui";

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
