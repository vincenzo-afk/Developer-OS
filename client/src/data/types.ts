export type SnapshotRepo = {
  name: string;
  description: string;
  language: string;
  stars: number;
  forks: number;
  fork: boolean;
  archived: boolean;
  homepage: string;
  topics: string[];
  createdAt: string;
  pushedAt: string;
};

export type Mission = {
  id: string;
  name: string;
  repo: string;
  type: string;
  stack: string;
  objective: string;
  status: string;
  progress: number;
};

export type Milestone = { id: string; label: string; test: string };

export type ProfileSnapshot = {
  syncedAt: string;
  user: {
    followers: number;
    following: number;
    publicRepos: number;
    createdAt: string;
    hireable: boolean;
  };
  identity: {
    philosophy: string;
    objective: string;
    currently: {
      building: string;
      experimenting: string;
      learning: string;
      researching: string;
      next: string;
    };
    research: {
      investigating: string[];
      experimenting: string[];
      understanding: string[];
      current_question: string;
    };
    quests: {
      main: { title: string; status: string };
      side: { title: string; done: boolean }[];
    };
    experiment: { title: string; status: string; vehicle: string };
    loadout: { equipped: string[]; learning: string[]; experimental: string[] };
    lore: { year: string; text: string }[];
  };
  missions: Mission[];
  milestones: Milestone[];
  repos: SnapshotRepo[];
};
