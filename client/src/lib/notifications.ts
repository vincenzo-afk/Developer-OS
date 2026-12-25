import { useSyncExternalStore } from "react";
import { playSound } from "./sound";

export type Notice = { id: number; title: string; body: string; at: Date };

const KEEP = 20;
let notices: Notice[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const publish = (next: Notice[]) => {
  notices = next;
  listeners.forEach(listener => listener());
};

export function notify(title: string, body = "") {
  playSound("notify");
  const notice = { id: nextId++, title, body, at: new Date() };
  publish([notice, ...notices].slice(0, KEEP));
}
export const clearNotices = () => publish([]);

export const useNotices = () =>
  useSyncExternalStore(
    listener => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => notices
  );
