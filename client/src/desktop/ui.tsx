// Small shared pieces: app icons, the brand mark, popup menus and tags.
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useConfig } from "@/lib/config";
import { statusLabel, type RepoStatus } from "@/data/portfolio";
import { apps, type AppId } from "./registry";

export function AppIcon({ id, size = 20 }: { id: AppId; size?: number }) {
  const { icon: Icon, color } = apps[id];
  return (
    <span
      className="app-icon"
      aria-hidden="true"
      style={{ "--size": `${size}px`, "--tile": color } as CSSProperties}
    >
      <Icon size={Math.round(size * 0.62)} strokeWidth={size > 30 ? 1.7 : 2} />
    </span>
  );
}

/** A prompt inside a shield. Original artwork, not the Kali dragon. */
export function BrandMark({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M16 2.5 27.5 6v10.5c0 6.6-4.6 10.8-11.5 13-6.900-2.200-11.500-6.400-11.500-13V6Z" />
      <path d="m10.500 11 5 5-5 5M17.500 21h5" />
    </svg>
  );
}

export function StatusTag({ status }: { status: RepoStatus }) {
  return <span className={`tag tag-${status}`}>{statusLabel[status]}</span>;
}

export type MenuItem =
  | {
      label: string;
      icon?: ReactNode;
      danger?: boolean;
      disabled?: boolean;
      run: () => void;
    }
  | "separator";
export type MenuState = { x: number; y: number; items: MenuItem[] };

export function PopupMenu({
  menu,
  onClose,
}: {
  menu: MenuState;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const previous = document.activeElement as HTMLElement | null;
    const { width, height } = element.getBoundingClientRect();
    element.style.left = `${Math.max(4, Math.min(menu.x, window.innerWidth - width - 4))}px`;
    element.style.top = `${Math.max(4, Math.min(menu.y, window.innerHeight - height - 4))}px`;
    element.querySelector<HTMLElement>("button:enabled")?.focus();
    const outside = (event: PointerEvent) => {
      if (!element.contains(event.target as Node)) onClose();
    };
    window.addEventListener("pointerdown", outside);
    return () => {
      window.removeEventListener("pointerdown", outside);
      if (element.contains(document.activeElement)) previous?.focus();
    };
  }, [menu, onClose]);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") onClose();
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const buttons = Array.from(
      ref.current?.querySelectorAll<HTMLButtonElement>("button:enabled") ?? []
    );
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const step = event.key === "ArrowDown" ? 1 : -1;
    buttons[(at + step + buttons.length) % buttons.length]?.focus();
  };

  return (
    <div
      ref={ref}
      className="popup-menu"
      role="menu"
      onKeyDown={onKeyDown}
      onContextMenu={event => event.preventDefault()}
    >
      {menu.items.map((item, index) =>
        item === "separator" ? (
          <hr key={index} />
        ) : (
          <button
            key={index}
            role="menuitem"
            disabled={item.disabled}
            className={item.danger ? "danger" : undefined}
            onClick={() => {
              onClose();
              item.run();
            }}
          >
            {item.icon}
            {item.label}
          </button>
        )
      )}
    </div>
  );
}

/** The File, Edit, View row at the top of a window. */
export function MenuBar({ menus }: { menus: [string, MenuItem[]][] }) {
  const { menuBars } = useConfig();
  const [open, setOpen] = useState<MenuState | null>(null);
  const close = useCallback(() => setOpen(null), []);
  if (!menuBars) return null;
  return (
    <div className="menu-bar">
      {menus.map(([label, items]) => (
        <button
          key={label}
          aria-haspopup="menu"
          onClick={event => {
            const box = event.currentTarget.getBoundingClientRect();
            setOpen({ x: box.left, y: box.bottom, items });
          }}
        >
          {label}
        </button>
      ))}
      {open &&
        createPortal(<PopupMenu menu={open} onClose={close} />, document.body)}
    </div>
  );
}
