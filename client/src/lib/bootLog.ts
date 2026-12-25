import { missions, repos, skills, socials } from "@/data/portfolio";

/** Shown while starting, and readable afterwards in /var/log/boot.log. */
export const bootLog = [
  "Started Journal Service.",
  "Mounted Root File System.",
  `Mounted /home/bharani/projects (${repos.length} repositories).`,
  `Mounted /home/bharani/missions (${missions.length} missions).`,
  "Finished Restore Saved Files.",
  "Reached target Local File Systems.",
  `Finished Load Toolchain (${Object.values(skills).flat().length} modules).`,
  "Started Network Name Resolution.",
  `Reached target Network (${socials.length} endpoints).`,
  "Started Z Shell.",
  "Started Window Manager.",
  "Started Light Display Manager.",
  "Reached target Graphical Interface.",
];
