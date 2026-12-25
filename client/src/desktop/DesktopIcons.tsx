import { useState, type CSSProperties } from "react";
import {
  FileText,
  Folder,
  HardDrive,
  House,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import type { Config } from "@/lib/config";
import { TRASH } from "@/lib/trash";
import { HOME, joinPath, lookup, useFiles } from "@/lib/vfs";
import type { Rect } from "@/lib/windowManager";
import { useDesktop } from "./context";
import { apps, desktopApps } from "./registry";
import { AppIcon } from "./ui";

export const DESKTOP_FOLDER = `${HOME}/Desktop`;

type Place = { path: string; label: string; icon: LucideIcon; color: string };
const places: Place[] = [
  { path: TRASH, label: "Trash", icon: Trash2, color: "#566074" },
  { path: "/", label: "File System", icon: HardDrive, color: "#4b5468" },
  { path: HOME, label: "Home", icon: House, color: "#2d6fd6" },
];

/** Trash, File System and Home, then apps, then whatever is in ~/Desktop. */
export function DesktopIcons({
  config,
  area,
  compact,
}: {
  config: Config;
  area: Rect;
  compact: boolean;
}) {
  const { openApp } = useDesktop();
  const [selected, setSelected] = useState("");
  useFiles();
  const folder = lookup(DESKTOP_FOLDER);
  const saved: Place[] =
    folder?.type === "dir"
      ? Array.from(folder.children, ([name, node]) => ({
          path: joinPath(DESKTOP_FOLDER, name),
          label: name,
          icon: node.type === "dir" ? Folder : FileText,
          color: node.type === "dir" ? "#2d6fd6" : "#4a7a5c",
        }))
      : [];
  const size = config.desktopIconSize;

  const asPlace = ({ path, label, icon: Icon, color }: Place) => ({
    id: path,
    label,
    icon: (
      <span
        className="app-icon"
        aria-hidden="true"
        style={{ "--size": `${size}px`, "--tile": color } as CSSProperties}
      >
        <Icon size={Math.round(size * 0.62)} strokeWidth={1.7} />
      </span>
    ),
    open: () =>
      lookup(path)?.type === "file"
        ? openApp("editor", { target: path, fresh: true })
        : openApp("files", { target: path }),
  });
  const items = [
    ...places.map(asPlace),
    ...desktopApps
      .filter(id => id !== "files")
      .map(id => ({
        id: id as string,
        label: apps[id].title,
        icon: <AppIcon id={id} size={size} />,
        open: () => openApp(id),
      })),
    ...saved.map(asPlace),
  ];

  return (
    <ul
      className="desktop-icons"
      data-side={config.desktopIconSide}
      style={
        { "--top": `${area.y}px`, "--rows": `${area.h}px` } as CSSProperties
      }
      onBlur={() => setSelected("")}
    >
      {items.map(item => (
        <li key={item.id}>
          <button
            className={selected === item.id ? "is-selected" : undefined}
            onClick={event => {
              setSelected(item.id);
              // Keyboard and touch have no double-click.
              if (event.detail === 0 || compact) item.open();
            }}
            onDoubleClick={() => !compact && item.open()}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
