import { expect, it } from "vitest";
import { emptyTrash, moveToTrash, restoreFromTrash, TRASH } from "./trash";
import { HOME, lookup, writeFile } from "./vfs";

it("keeps deleted files until the trash is emptied", () => {
  const path = `${HOME}/Documents/a.txt`;
  writeFile(path, "first");
  moveToTrash(path);
  expect(lookup(path)).toBeNull();
  restoreFromTrash("a.txt");
  expect(lookup(path)).toMatchObject({ content: "first" });

  // Two files with one name do not overwrite each other.
  moveToTrash(path);
  writeFile(path, "second");
  moveToTrash(path);
  expect(lookup(`${TRASH}/a 2.txt`)).toMatchObject({ content: "second" });

  // Restoring never replaces a newer file.
  writeFile(path, "third");
  expect(() => restoreFromTrash("a.txt")).toThrow();
  expect(() => moveToTrash(HOME)).toThrow();

  emptyTrash();
  expect(lookup(TRASH)).toMatchObject({ children: new Map() });
  expect(lookup(path)).toMatchObject({ content: "third" });
});
