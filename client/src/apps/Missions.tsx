import { CheckSquare, Github, Square } from "lucide-react";
import { useState } from "react";
import { identity, missions, repoUrl } from "@/data/portfolio";

const tabs = { missions: "Missions", research: "Research", quests: "Quests" };
type Tab = keyof typeof tabs;

export default function Missions() {
  const [tab, setTab] = useState<Tab>("missions");
  const { research, quests, experiment } = identity;
  return (
    <div className="tabbed">
      <div className="tabs" role="tablist">
        {(Object.keys(tabs) as Tab[]).map(id => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
          >
            {tabs[id]}
          </button>
        ))}
      </div>
      <div className="page" role="tabpanel">
        {tab === "missions" && (
          <>
            <ul className="mission-list">
              {missions.map(mission => (
                <li key={mission.id}>
                  <span className="mission-id">{mission.id}</span>
                  <div>
                    <h3>{mission.name}</h3>
                    <p>{mission.objective}</p>
                    <small>{mission.stack}</small>
                  </div>
                  <div className="mission-state">
                    <b data-status={mission.status}>
                      {mission.status.toLowerCase()}
                    </b>
                    <progress
                      max={100}
                      value={mission.progress}
                      aria-label={`${mission.name} progress`}
                    />
                    <span>{mission.progress}%</span>
                    <a
                      href={repoUrl(mission.repo)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <Github size={13} /> Source
                    </a>
                  </div>
                </li>
              ))}
            </ul>
            <p className="note">
              Progress is Bharani's own estimate, set by hand.
            </p>
          </>
        )}
        {tab === "research" && (
          <>
            <h2>Open question</h2>
            <blockquote>{research.current_question}</blockquote>
            <div className="columns">
              {(
                ["investigating", "experimenting", "understanding"] as const
              ).map(group => (
                <section key={group}>
                  <h2>{group[0].toUpperCase() + group.slice(1)}</h2>
                  <ul className="plain">
                    {research[group].map(item => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
            <h2>Current experiment</h2>
            <p>{experiment.title}</p>
            <p className="note">
              Running on {experiment.vehicle}. Status:{" "}
              {experiment.status.toLowerCase()}.
            </p>
          </>
        )}
        {tab === "quests" && (
          <>
            <h2>Main quest</h2>
            <p className="lead">{quests.main.title}</p>
            <p className="note">{quests.main.status.toLowerCase()}</p>
            <h2>Side quests</h2>
            <ul className="quests">
              {quests.side.map(quest => (
                <li key={quest.title}>
                  {quest.done ? (
                    <CheckSquare size={16} aria-label="Done" />
                  ) : (
                    <Square size={16} aria-label="Open" />
                  )}
                  {quest.title}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
