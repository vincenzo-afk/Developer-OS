import { useEffect, useState } from "react";
import { missions, profile, repos, skills, socials } from "@/data/portfolio";
import type { Config } from "@/lib/config";
import { formatClock, useNow } from "./Panel";
import { BrandMark } from "./ui";

const bootLog = [
  "Loading Developer OS ...",
  `Mounted /home/bharani/projects (${repos.length} repositories)`,
  `Mounted /home/bharani/missions (${missions.length} missions)`,
  `Loaded ${Object.values(skills).flat().length} toolchain modules`,
  `Resolved ${socials.length} network endpoints`,
  "Started Portfolio Shell (read-only)",
  "Started Window Manager",
  "Reached target Graphical Interface",
];

export function BootScreen({ onDone }: { onDone: () => void }) {
  const [shown, setShown] = useState(1);
  useEffect(() => {
    const timer = setTimeout(
      () => (shown < bootLog.length ? setShown(shown + 1) : onDone()),
      shown < bootLog.length ? 130 : 350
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
        {bootLog.slice(0, shown).map((line, index) => (
          <p key={line}>
            {index > 0 && (
              <>
                [<b> OK </b>]{" "}
              </>
            )}
            {line}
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
