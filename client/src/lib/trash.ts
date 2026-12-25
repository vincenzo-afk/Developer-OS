// Deleted files wait here, laid out as the freedesktop.org Trash specification
// describes: the file itself, plus a note of where it came from.
import {
  HOME,
  joinPath,
  lookup,
  makeDir,
  movePath,
  nameOf,
  removePath,
  VfsError,
  writeFile,
} from "./vfs";

export const TRASH = `${HOME}/.local/share/Trash/files`;
const INFO = `${HOME}/.local/share/Trash/info`;

/** A name that is not used in `folder` yet, such as "notes 2.txt". */
export function freeName(folder: string, name: string) {
  const [, stem, suffix] = /^(.+?)(\.[^.]*)?$/.exec(name) ?? ["", name, ""];
  let candidate = name;
  for (let count = 2; lookup(joinPath(folder, candidate)); count += 1) {
    candidate = `${stem} ${count}${suffix ?? ""}`;
  }
  return candidate;
}

function ensure(path: string) {
  path
    .split("/")
    .slice(1)
    .reduce((parent, name) => {
      const next = joinPath(parent, name);
      if (!lookup(next)) makeDir(next);
      return next;
    }, "/");
}

const names = () => {
  const node = lookup(TRASH);
  return node?.type === "dir" ? Array.from(node.children.keys()) : [];
};

export function moveToTrash(path: string) {
  if (TRASH.startsWith(path)) throw new VfsError("Device or resource busy");
  ensure(TRASH);
  ensure(INFO);
  const name = freeName(TRASH, nameOf(path));
  movePath(path, joinPath(TRASH, name));
  writeFile(
    joinPath(INFO, `${name}.trashinfo`),
    `[Trash Info]\nPath=${path}\nDeletionDate=${new Date().toISOString()}`
  );
}

function forget(name: string) {
  const note = joinPath(INFO, `${name}.trashinfo`);
  if (lookup(note)) removePath(note);
}

export function restoreFromTrash(name: string) {
  const note = lookup(joinPath(INFO, `${name}.trashinfo`));
  const path =
    note?.type === "file" ? /^Path=(.+)$/m.exec(note.content)?.[1] : null;
  if (!path) throw new VfsError("Its original location is not known");
  if (lookup(path)) throw new VfsError("Something is already in its old place");
  movePath(joinPath(TRASH, name), path);
  forget(name);
}

export function deleteFromTrash(name: string) {
  removePath(joinPath(TRASH, name));
  forget(name);
}

export const emptyTrash = () => names().forEach(deleteFromTrash);
