import { profile, repos, repoUrl } from "@/data/portfolio";
import { useActivity } from "@/lib/github";
import { useDesktop } from "@/desktop/context";

const starred = [...repos]
  .filter(repo => repo.status !== "fork")
  .sort((a, b) => b.stars - a.stars)
  .slice(0, 8);

export default function GitHub() {
  const { github } = useDesktop();
  const activity = useActivity();
  const { totals, source, asOf, loading } = github;
  const figures: [string, number][] = [
    ["Repositories", totals.publicRepos],
    ["Stars", totals.stars],
    ["Followers", totals.followers],
    ["Following", totals.following],
    ["Forks", totals.forks],
  ];
  return (
    <div className="page">
      <p className="note" role="status">
        {loading
          ? "Contacting api.github.com…"
          : source === "live"
            ? `Live from api.github.com at ${asOf}.`
            : `GitHub is unreachable or rate-limited. Showing the snapshot from ${asOf}.`}
      </p>
      <dl className="figures">
        {figures.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value.toLocaleString("en")}</dd>
          </div>
        ))}
      </dl>
      <div className="columns">
        <section>
          <h2>Recent activity</h2>
          {activity.status === "ready" && activity.items.length > 0 ? (
            <ol className="activity">
              {activity.items.map(item => (
                <li key={item.id}>
                  <time dateTime={item.at}>
                    {new Date(item.at).toLocaleString([], {
                      day: "2-digit",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </time>
                  <span>
                    {item.text}{" "}
                    <a
                      href={`https://github.com/${item.repo}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {item.repo.replace(`${profile.handle}/`, "")}
                    </a>
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="note">
              {activity.status === "loading"
                ? "Loading public events…"
                : "No public events are available right now."}
            </p>
          )}
        </section>
        <section>
          <h2>Most starred</h2>
          <table>
            <tbody>
              {starred.map(repo => (
                <tr key={repo.name}>
                  <td>
                    <a
                      href={repoUrl(repo.name)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {repo.name}
                    </a>
                  </td>
                  <td>{repo.language}</td>
                  <td>{repo.stars}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}
