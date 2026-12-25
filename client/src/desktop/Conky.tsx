import { identity, missions, profile } from "@/data/portfolio";
import type { GitHubState } from "@/lib/github";
import type { Config } from "@/lib/config";
import { useNow } from "./Panel";

function Meter({ label, value }: { label: string; value: number }) {
  return (
    <div className="conky-meter">
      <span>{label}</span>
      <b>{value}%</b>
      <i style={{ width: `${value}%` }} />
    </div>
  );
}

export function Conky({
  github,
  config,
  startedAt,
}: {
  github: GitHubState;
  config: Config;
  startedAt: number;
}) {
  const now = useNow(10_000);
  const { totals, source, asOf } = github;
  const minutes = Math.floor((now.getTime() - startedAt) / 60_000);
  const languageTotal = totals.languages.reduce(
    (sum, item) => sum + item.count,
    0
  );
  return (
    <aside
      className="conky"
      aria-label="System monitor"
      data-side={config.desktopIconSide === "left" ? "right" : "left"}
    >
      <h3>{profile.handle}</h3>
      <dl>
        <dt>session</dt>
        <dd>{minutes} min</dd>
        <dt>repos</dt>
        <dd>{totals.publicRepos}</dd>
        <dt>stars</dt>
        <dd>{totals.stars.toLocaleString("en")}</dd>
        <dt>followers</dt>
        <dd>{totals.followers}</dd>
        <dt>last push</dt>
        <dd>{totals.lastPush.slice(0, 10)}</dd>
      </dl>
      <h3>languages</h3>
      {totals.languages.slice(0, 4).map(item => (
        <Meter
          key={item.label}
          label={item.label}
          value={Math.round((item.count / languageTotal) * 100)}
        />
      ))}
      <h3>building</h3>
      <ul>
        {missions
          .filter(mission => mission.status === "BUILDING")
          .map(mission => (
            <li key={mission.id}>{mission.name}</li>
          ))}
      </ul>
      <p>next: {identity.currently.next.toLowerCase()}</p>
      <small>
        {source === "live"
          ? `github live, ${asOf}`
          : `github snapshot, ${asOf}`}
      </small>
    </aside>
  );
}
