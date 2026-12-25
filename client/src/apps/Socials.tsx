import { useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { profile, socials } from "@/data/portfolio";

export default function Socials() {
  const [copied, setCopied] = useState(false);
  return (
    <div className="page">
      <div className="mail-row">
        <a href={`mailto:${profile.email}`}>{profile.email}</a>
        <button
          className="button"
          onClick={() =>
            navigator.clipboard
              .writeText(profile.email)
              .then(() => setCopied(true))
              .catch(() => setCopied(false))
          }
        >
          {copied ? <Check size={14} /> : <Copy size={14} />}
          {copied ? "Copied" : "Copy address"}
        </button>
      </div>
      <ul className="social-list">
        {socials.map(([name, handle, url]) => (
          <li key={name}>
            <a href={url} target="_blank" rel="noreferrer">
              <b>{name}</b>
              <span>{handle}</span>
              <ExternalLink size={13} aria-hidden="true" />
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
