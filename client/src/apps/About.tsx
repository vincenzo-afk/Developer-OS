import { ExternalLink, FolderGit2, Github, Mail } from "lucide-react";
import { identity, profile } from "@/data/portfolio";
import { useDesktop } from "@/desktop/context";

export default function About() {
  const { openApp } = useDesktop();
  const { currently, lore } = identity;
  return (
    <div className="page">
      <header className="profile-head">
        <img
          src={profile.avatar}
          alt="Bharani Kumar S"
          width={112}
          height={112}
        />
        <div>
          <h1>{profile.name}</h1>
          <p className="lead">{profile.role}</p>
          <p>{profile.bio}</p>
          <div className="actions">
            <button
              className="button primary"
              onClick={() => openApp("projects")}
            >
              <FolderGit2 size={15} /> See projects
            </button>
            <button className="button" onClick={() => openApp("contact")}>
              <Mail size={15} /> Contact
            </button>
            <a
              className="button"
              href={profile.github}
              target="_blank"
              rel="noreferrer"
            >
              <Github size={15} /> {profile.handle}
            </a>
          </div>
        </div>
      </header>
      <dl className="facts">
        <dt>Location</dt>
        <dd>{profile.location}</dd>
        <dt>Education</dt>
        <dd>{profile.education}</dd>
        <dt>On GitHub since</dt>
        <dd>
          {new Date(profile.joined).toLocaleDateString("en-GB", {
            month: "long",
            year: "numeric",
            timeZone: "UTC",
          })}
        </dd>
        <dt>Available for work</dt>
        <dd>{profile.hireable ? "Yes" : "Not right now"}</dd>
        <dt>Website</dt>
        <dd>
          <a href={profile.portfolio} target="_blank" rel="noreferrer">
            {new URL(profile.portfolio).hostname} <ExternalLink size={12} />
          </a>
        </dd>
      </dl>
      <blockquote>{identity.philosophy}</blockquote>
      <h2>Now</h2>
      <dl className="facts">
        {Object.entries(currently).map(([label, value]) => (
          <div key={label}>
            <dt>{label[0].toUpperCase() + label.slice(1)}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <h2>Timeline</h2>
      <ol className="timeline">
        {lore.map(item => (
          <li key={item.year}>
            <b>{item.year}</b>
            <span>{item.text}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
