import type { CSSProperties } from "react";
import { identity, repos, skills } from "@/data/portfolio";
import { useDesktop } from "@/desktop/context";

export default function Toolchain() {
  const { github } = useDesktop();
  const { loadout } = identity;
  const max = github.totals.languages[0]?.count ?? 1;
  return (
    <div className="page">
      <h2>Tools</h2>
      <dl className="tool-groups">
        {Object.entries(skills).map(([group, items]) => (
          <div key={group}>
            <dt>{group}</dt>
            <dd>{items.join(", ")}</dd>
          </div>
        ))}
        <div>
          <dt>Learning now</dt>
          <dd>{loadout.learning.join(", ")}</dd>
        </div>
        <div>
          <dt>Experimenting with</dt>
          <dd>{loadout.experimental.join(", ")}</dd>
        </div>
      </dl>
      <h2>Repositories by main language</h2>
      <ul className="bars">
        {github.totals.languages.map(({ label, count }) => (
          <li key={label}>
            <span>{label}</span>
            <i style={{ "--share": count / max } as CSSProperties} />
            <b>{count}</b>
          </li>
        ))}
      </ul>
      <p className="note">
        Counts cover {repos.length} public repositories. They describe the
        repositories, not skill levels.
      </p>
    </div>
  );
}
