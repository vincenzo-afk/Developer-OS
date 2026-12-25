import { Lock, Unlock } from "lucide-react";
import {
  achievements,
  milestones,
  milestoneUnlocked,
  repoUrl,
} from "@/data/portfolio";
import { useDesktop } from "@/desktop/context";

export default function Achievements() {
  const { github } = useDesktop();
  const rules = milestones.map(rule => ({
    ...rule,
    unlocked: milestoneUnlocked(rule.test, github.totals),
  }));
  return (
    <div className="page">
      <h2>Hackathons</h2>
      <ul className="entries">
        {achievements.map(([event, project, result, about]) => (
          <li key={event}>
            <h3>{event}</h3>
            <p>
              <a href={repoUrl(project)} target="_blank" rel="noreferrer">
                {project}
              </a>
              : {about}.
            </p>
            <small>{result}</small>
          </li>
        ))}
      </ul>
      <h2>
        GitHub milestones{" "}
        <small>
          {rules.filter(rule => rule.unlocked).length} of {rules.length}
        </small>
      </h2>
      <ul className="milestones">
        {rules.map(rule => (
          <li key={rule.id} className={rule.unlocked ? "unlocked" : undefined}>
            {rule.unlocked ? (
              <Unlock size={15} aria-label="Unlocked" />
            ) : (
              <Lock size={15} aria-label="Locked" />
            )}
            {rule.label[0] + rule.label.slice(1).toLowerCase()}
          </li>
        ))}
      </ul>
      <p className="note">
        Checked against{" "}
        {github.source === "live" ? "live GitHub data" : "the bundled snapshot"}
        . Nothing is unlocked by hand.
      </p>
    </div>
  );
}
