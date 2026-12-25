import type { Process } from "./shellTypes";

type OpenWindow = { id: string; app: string; target?: string };

/**
 * The parts of the desktop that are running. Every open window is a process,
 * numbered in the order it was opened.
 */
export function createProcessTable(startedAt: number) {
  const system = ["init", "xfwm4", "xfdesktop", "xfce4-panel"].map(
    (command, index): Process => ({
      pid: index ? 800 + index * 7 : 1,
      user: index ? "bharani" : "root",
      command,
      since: startedAt,
    })
  );
  const known = new Map<string, { pid: number; since: number }>();
  let nextPid = 1200;
  return (windows: OpenWindow[], commandOf: (app: string) => string) => {
    const open = windows.map((win): Process => {
      let entry = known.get(win.id);
      if (!entry) {
        nextPid += 3;
        entry = { pid: nextPid, since: Date.now() };
        known.set(win.id, entry);
      }
      return {
        ...entry,
        user: "bharani",
        command: [commandOf(win.app), win.target].filter(Boolean).join(" "),
        windowId: win.id,
      };
    });
    return [...system, ...open.sort((a, b) => a.pid - b.pid)];
  };
}
