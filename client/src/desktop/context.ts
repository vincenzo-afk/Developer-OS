import { createContext, useContext } from "react";
import type { GitHubState } from "@/lib/github";
import type { AppId } from "./registry";

export type DesktopActions = {
  openApp: (id: AppId, options?: { target?: string; fresh?: boolean }) => void;
  /** Opens a link in the desktop's browser window. */
  openUrl: (url: string) => void;
  closeWindow: (id: string) => void;
  github: GitHubState;
  startedAt: number;
};

export const DesktopContext = createContext<DesktopActions | null>(null);

export function useDesktop() {
  const value = useContext(DesktopContext);
  if (!value) throw new Error("useDesktop needs a DesktopContext provider");
  return value;
}
