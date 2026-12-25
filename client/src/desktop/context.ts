import { createContext, useContext } from "react";
import type { GitHubState } from "@/lib/github";
import type { Process } from "@/lib/shellTypes";
import type { AppId } from "./registry";

export type PowerAction = "lock" | "logout" | "restart" | "off";

export type DesktopActions = {
  openApp: (id: AppId, options?: { target?: string; fresh?: boolean }) => void;
  /** Opens a link in the desktop's browser window. */
  openUrl: (url: string) => void;
  /** Closes a window. `force` skips its unsaved-changes question. */
  closeWindow: (id: string, force?: boolean) => void;
  /** Registers a check that can keep a window open by returning false. */
  guardClose: (id: string, guard: (() => boolean) | null) => void;
  /** Names a window after what it shows. */
  setTitle: (id: string, title: string) => void;
  power: (action: PowerAction) => void;
  processes: Process[];
  github: GitHubState;
  startedAt: number;
};

export const DesktopContext = createContext<DesktopActions | null>(null);

export function useDesktop() {
  const value = useContext(DesktopContext);
  if (!value) throw new Error("useDesktop needs a DesktopContext provider");
  return value;
}
