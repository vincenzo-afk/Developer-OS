import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type MouseEvent,
} from "react";
import {
  AppWindow,
  FilePlus2,
  FolderOpen,
  FolderPlus,
  Image,
  Monitor,
  Settings,
  SquareTerminal,
} from "lucide-react";
import {
  resetConfig,
  setConfig,
  useConfig,
  schema,
  type Config,
} from "@/lib/config";
import {
  CUSTOM_WALLPAPER_EVENT,
  restoreWallpaper,
  type CustomWallpaper,
} from "@/lib/customWallpaper";
import { useGitHub } from "@/lib/github";
import { createProcessTable } from "@/lib/processes";
import { playSound } from "@/lib/sound";
import { readableOn, themes, type Theme } from "@/lib/themes";
import { freeName } from "@/lib/trash";
import {
  joinPath,
  makeDir,
  projectPath,
  resetFiles,
  VfsError,
  writeFile,
} from "@/lib/vfs";
import { notify } from "@/lib/notifications";
import {
  focusedWindow,
  initialWm,
  snapRect,
  wmReducer,
  type Rect,
  type SnapZone,
  type Win,
  type WmAction,
  type WmState,
} from "@/lib/windowManager";
import { Conky } from "./Conky";
import { DesktopContext, type DesktopActions } from "./context";
import { DESKTOP_FOLDER, DesktopIcons } from "./DesktopIcons";
import {
  BootMenu,
  BootScreen,
  LoginScreen,
  PowerOff,
  type BootEntry,
} from "./Greeter";
import { Panel } from "./Panel";
import { apps, isAppId, type AppId } from "./registry";
import { StartMenu } from "./StartMenu";
import { Toasts } from "./Tray";
import { PopupMenu, type MenuItem, type MenuState } from "./ui";
import { Wallpaper } from "./Wallpaper";
import { WindowFrame } from "./WindowFrame";

const uiFonts: Record<Config["uiFont"], string> = {
  cantarell: '"Cantarell", system-ui, sans-serif',
  plex: '"IBM Plex Sans", system-ui, sans-serif',
  system: "system-ui, sans-serif",
  mono: "var(--mono)",
};
const monoFonts: Record<Config["termFont"], string> = {
  fira: '"Fira Code Variable", monospace',
  jetbrains: '"JetBrains Mono Variable", monospace',
  plexmono: '"IBM Plex Mono", monospace',
  system: "ui-monospace, Consolas, monospace",
};

export const accentFor = (config: Config) =>
  config.accent === "auto" ? themes[config.theme].accent : config.accent;

/** Publishes the theme as CSS variables and data attributes on <html>. */
function useAppearance(config: Config) {
  useEffect(() => {
    const root = document.documentElement;
    const theme: Theme = themes[config.theme];
    const terminal =
      config.termScheme === "auto"
        ? theme.terminal
        : themes[config.termScheme].terminal;
    const accent = accentFor(config);
    const variables: Record<string, string> = {
      "--desktop": theme.desktop,
      "--panel": theme.panel,
      "--window": theme.window,
      "--surface": theme.surface,
      "--raised": theme.raised,
      "--line": theme.line,
      "--text": theme.text,
      "--dim": theme.dim,
      "--accent": accent,
      "--on-accent": readableOn(accent),
      "--ui": uiFonts[config.uiFont],
      "--mono": monoFonts[config.termFont],
      "--panel-size": `${config.panelSize}px`,
      "--panel-opacity": `${config.panelOpacity}%`,
      "--radius": `${config.windowRadius}px`,
      "--window-opacity": `${config.windowOpacity}%`,
      "--icon-size": `${config.desktopIconSize}px`,
      "--term-size": `${config.termSize}px`,
      "--term-opacity": `${config.termOpacity}%`,
      ...Object.fromEntries(
        Object.entries(terminal).map(([name, value]) => [
          `--term-${name}`,
          value,
        ])
      ),
    };
    for (const [name, value] of Object.entries(variables)) {
      root.style.setProperty(name, value);
    }
    root.style.fontSize = `${config.uiScale}%`;
    root.style.colorScheme = theme.mode;
    Object.assign(root.dataset, {
      mode: theme.mode,
      icons: config.iconStyle,
      buttons: config.buttonStyle,
      buttonSide: config.buttonSide,
      titles: config.titleAlign,
      motion: config.motion,
      // Blurring behind an opaque window costs a lot and shows nothing.
      blur: String(config.windowBlur && config.windowOpacity < 100),
      shadow: String(config.windowShadow),
      panel: config.panelPosition,
      autohide: String(config.panelAutohide),
      cursor: config.cursor,
      blink: String(config.cursorBlink),
    });
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", theme.panel);
  }, [config]);
}

function useViewport() {
  const read = () => ({ w: window.innerWidth, h: window.innerHeight });
  const [viewport, setViewport] = useState(read);
  useEffect(() => {
    const update = () => setViewport(read());
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return viewport;
}

const BOOTED_KEY = "developer-os-booted";
const RESTARTED_KEY = "developer-os-restarted";
const params = new URLSearchParams(window.location.search);

type Phase = "grub" | "boot" | "login" | "desktop" | "off";

function firstPhase(): Phase {
  if (params.has("desktop") || params.has("app")) return "desktop";
  try {
    if (sessionStorage.getItem(RESTARTED_KEY)) {
      sessionStorage.removeItem(RESTARTED_KEY);
      return "grub";
    }
    if (sessionStorage.getItem(BOOTED_KEY)) return "login";
  } catch {
    // Without storage the boot sequence simply plays again.
  }
  return "boot";
}

type Reducer = (
  state: WmState<AppId>,
  action: WmAction<AppId>
) => WmState<AppId>;

export function Desktop() {
  const config = useConfig();
  const github = useGitHub();
  const viewport = useViewport();
  const [phase, setPhase] = useState(firstPhase);
  const [locked, setLocked] = useState(false);
  const [wm, dispatch] = useReducer(
    wmReducer as Reducer,
    initialWm as WmState<AppId>
  );
  const [menuOpen, setMenuOpen] = useState(false);
  const [popup, setPopup] = useState<MenuState | null>(null);
  const [preview, setPreview] = useState<SnapZone | null>(null);
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [custom, setCustom] = useState<CustomWallpaper | null>(null);
  const [startedAt] = useState(() => Date.now());

  useAppearance(config);

  const compact = viewport.w <= 720;
  const area = useMemo<Rect>(() => {
    const reserved = config.panelAutohide ? 0 : config.panelSize;
    return {
      x: 0,
      y: config.panelPosition === "top" ? reserved : 0,
      w: viewport.w,
      h: viewport.h - reserved,
    };
  }, [viewport, config.panelAutohide, config.panelSize, config.panelPosition]);
  const areaRef = useRef(area);
  areaRef.current = area;
  const focused = focusedWindow(wm);

  useEffect(() => dispatch({ type: "fit", area }), [area]);
  useEffect(
    () => dispatch({ type: "limitWorkspaces", count: config.workspaces }),
    [config.workspaces]
  );
  useEffect(() => {
    const refresh = () => void restoreWallpaper().then(setCustom);
    refresh();
    window.addEventListener(CUSTOM_WALLPAPER_EVENT, refresh);
    return () => window.removeEventListener(CUSTOM_WALLPAPER_EVENT, refresh);
  }, []);

  const openApp = useCallback<DesktopActions["openApp"]>((id, options) => {
    playSound("open");
    setMenuOpen(false);
    dispatch({
      type: "open",
      app: id,
      size: apps[id].size,
      area: areaRef.current,
      ...options,
    });
  }, []);
  const guards = useRef(new Map<string, () => boolean>());
  const guardClose = useCallback<DesktopActions["guardClose"]>((id, guard) => {
    if (guard) guards.current.set(id, guard);
    else guards.current.delete(id);
  }, []);
  const closeWindow = useCallback((id: string, force = false) => {
    if (!force && guards.current.get(id)?.() === false) return;
    playSound("close");
    dispatch({ type: "close", id });
  }, []);
  const [listProcesses] = useState(() => createProcessTable(startedAt));
  const processes = useMemo(
    () =>
      listProcesses(wm.windows, app =>
        isAppId(app) ? apps[app].command : app
      ),
    [listProcesses, wm.windows]
  );
  const power = useCallback<DesktopActions["power"]>(action => {
    setMenuOpen(false);
    if (action !== "lock") {
      // Ask about unsaved work before everything closes.
      const blocked = Array.from(guards.current.values()).some(ask => !ask());
      if (blocked) return;
    }
    if (action === "lock" || action === "logout") {
      setLocked(action === "lock");
      setPhase("login");
      if (action === "logout") dispatch({ type: "closeAll" });
      return;
    }
    if (action === "off") {
      dispatch({ type: "closeAll" });
      setPhase("off");
      return;
    }
    try {
      sessionStorage.removeItem(BOOTED_KEY);
      sessionStorage.setItem(RESTARTED_KEY, "1");
    } catch {
      // The reload below is still a restart.
    }
    window.location.assign(window.location.pathname);
  }, []);
  const setTitle = useCallback<DesktopActions["setTitle"]>(
    (id, title) =>
      setTitles(current =>
        current[id] === title ? current : { ...current, [id]: title }
      ),
    []
  );
  const actions = useMemo<DesktopActions>(
    () => ({
      openApp,
      closeWindow,
      openUrl: url => openApp("browser", { target: url }),
      guardClose,
      setTitle,
      power,
      processes,
      github,
      startedAt,
    }),
    [
      openApp,
      closeWindow,
      guardClose,
      setTitle,
      power,
      processes,
      github,
      startedAt,
    ]
  );

  const enter = useCallback(() => {
    playSound("login");
    setLocked(false);
    setPhase("desktop");
  }, []);
  const finishBoot = useCallback(() => {
    try {
      sessionStorage.setItem(BOOTED_KEY, "1");
    } catch {
      // See firstPhase.
    }
    setPhase("login");
  }, []);
  const titleOf = (win: Win<AppId>) => titles[win.id] ?? apps[win.app].title;
  const bootEntry = useCallback((entry: BootEntry) => {
    if (entry === "settings") resetConfig();
    if (entry === "files") {
      resetFiles();
      // Only a fresh page rebuilds the original tree.
      window.location.reload();
      return;
    }
    setPhase("boot");
  }, []);
  const closePopup = useCallback(() => setPopup(null), []);

  // Greet first-time visitors with a terminal, or the app named in the URL.
  const greeted = useRef(false);
  useEffect(() => {
    if (phase !== "desktop" || greeted.current) return;
    greeted.current = true;
    const requested = params.get("app") ?? "";
    openApp(isAppId(requested) ? requested : "terminal");
  }, [phase, openApp]);

  useEffect(() => {
    if (phase !== "desktop") return;
    const onKey = (event: KeyboardEvent) => {
      const command = event.ctrlKey || event.metaKey;
      if (command && !event.altKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setMenuOpen(open => !open);
      } else if (event.key === "Escape") {
        setMenuOpen(false);
      } else if (event.ctrlKey && event.altKey) {
        if (event.key.toLowerCase() === "t") {
          event.preventDefault();
          openApp("terminal", { fresh: true });
        } else if (event.key.toLowerCase() === "l") {
          event.preventDefault();
          power("lock");
        } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          const step = event.key === "ArrowRight" ? 1 : -1;
          dispatch({
            type: "workspace",
            workspace:
              (wm.workspace + step + config.workspaces) % config.workspaces,
          });
        }
      } else if (event.altKey && event.code === "Backquote") {
        event.preventDefault();
        const next = wm.windows
          .filter(win => win.workspace === wm.workspace)
          .sort((a, b) => a.z - b.z)[0];
        if (next) dispatch({ type: "focus", id: next.id });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, openApp, power, wm, config.workspaces]);

  const accent = accentFor(config);
  const backdrop = (
    <Wallpaper config={config} accent={accent} custom={custom} />
  );

  const windowMenu = (event: MouseEvent, win: Win<AppId>) => {
    event.preventDefault();
    event.stopPropagation();
    const snap = (label: string, zone: SnapZone): MenuItem => ({
      label,
      run: () => dispatch({ type: "snap", id: win.id, zone, area }),
    });
    setPopup({
      x: event.clientX,
      y: event.clientY,
      items: [
        {
          label: win.minimized ? "Restore" : "Minimise",
          run: () =>
            dispatch({
              type: win.minimized ? "focus" : "minimize",
              id: win.id,
            }),
        },
        {
          label: win.maximized ? "Unmaximise" : "Maximise",
          run: () => dispatch({ type: "maximize", id: win.id }),
        },
        ...(compact
          ? []
          : [snap("Tile left", "left"), snap("Tile right", "right")]),
        "separator",
        ...Array.from({ length: config.workspaces }, (_, index) => index)
          .filter(index => index !== win.workspace)
          .map(
            (index): MenuItem => ({
              label: `Move to workspace ${index + 1}`,
              run: () =>
                dispatch({ type: "send", id: win.id, workspace: index }),
            })
          ),
        "separator",
        { label: "Close", danger: true, run: () => closeWindow(win.id) },
      ],
    });
  };

  const create = (name: string) => {
    const path = joinPath(DESKTOP_FOLDER, freeName(DESKTOP_FOLDER, name));
    try {
      if (name.includes(".")) writeFile(path, "");
      else makeDir(path);
    } catch (error) {
      if (!(error instanceof VfsError)) throw error;
      notify("Could not create it", error.message);
    }
  };

  const desktopMenu = (event: MouseEvent) => {
    event.preventDefault();
    const names = Object.keys(
      schema.wallpaper.options
    ) as Config["wallpaper"][];
    const next = names[(names.indexOf(config.wallpaper) + 1) % names.length];
    setPopup({
      x: event.clientX,
      y: event.clientY,
      items: [
        {
          label: "Open terminal",
          icon: <SquareTerminal size={15} />,
          run: () => openApp("terminal", { fresh: true }),
        },
        {
          label: "Open file manager",
          icon: <FolderOpen size={15} />,
          run: () => openApp("files"),
        },
        "separator",
        {
          label: "Create folder",
          icon: <FolderPlus size={15} />,
          run: () => create("New folder"),
        },
        {
          label: "Create file",
          icon: <FilePlus2 size={15} />,
          run: () => create("New file.txt"),
        },
        "separator",
        {
          label: `Next wallpaper: ${schema.wallpaper.options[next]}`,
          icon: <Image size={15} />,
          run: () => setConfig({ wallpaper: next }),
        },
        {
          label: config.conky ? "Hide system monitor" : "Show system monitor",
          icon: <Monitor size={15} />,
          run: () => setConfig({ conky: !config.conky }),
        },
        {
          label: "Show or hide windows",
          icon: <AppWindow size={15} />,
          run: () => dispatch({ type: "showDesktop" }),
        },
        "separator",
        {
          label: "Desktop settings",
          icon: <Settings size={15} />,
          run: () => openApp("settings"),
        },
      ],
    });
  };

  if (phase === "off") return <PowerOff onStart={() => power("restart")} />;
  if (phase === "grub" && config.bootScreen) {
    return <BootMenu onBoot={bootEntry} />;
  }
  if (phase === "boot" && config.bootScreen && config.motion !== "off") {
    return <BootScreen onDone={finishBoot} />;
  }

  return (
    <DesktopContext.Provider value={actions}>
      {backdrop}
      {phase !== "desktop" && (
        <LoginScreen config={config} locked={locked} onLogin={enter} />
      )}
      {/* Kept mounted while locked so that windows keep their contents. */}
      <main
        className="desktop"
        hidden={phase !== "desktop"}
        onContextMenu={event => {
          if (event.target === event.currentTarget) desktopMenu(event);
        }}
      >
        <h1 className="sr-only">
          Bharani Kumar S, developer portfolio desktop
        </h1>
        {config.desktopIcons && (
          <DesktopIcons config={config} area={area} compact={compact} />
        )}
        {config.conky && viewport.w > 900 && (
          <Conky github={github} config={config} startedAt={startedAt} />
        )}
        {preview && (
          <div
            className="snap-preview"
            style={{
              left: snapRect(preview, area).x,
              top: snapRect(preview, area).y,
              width: snapRect(preview, area).w,
              height: snapRect(preview, area).h,
              zIndex: wm.nextZ,
            }}
          />
        )}
        {wm.windows.map(win => (
          <WindowFrame
            key={win.id}
            win={win}
            active={focused?.id === win.id}
            hidden={win.minimized || win.workspace !== wm.workspace}
            full={win.maximized || compact}
            title={titleOf(win)}
            config={config}
            area={area}
            onFocus={() => dispatch({ type: "focus", id: win.id })}
            onClose={() => closeWindow(win.id)}
            onMinimize={() => dispatch({ type: "minimize", id: win.id })}
            onMaximize={() => dispatch({ type: "maximize", id: win.id })}
            onPlace={rect => dispatch({ type: "place", id: win.id, rect })}
            onSnap={zone => dispatch({ type: "snap", id: win.id, zone, area })}
            onSnapPreview={setPreview}
            onMenu={event => windowMenu(event, win)}
          />
        ))}
        {menuOpen && (
          <>
            <div className="scrim" onPointerDown={() => setMenuOpen(false)} />
            <StartMenu
              onApp={id => openApp(id)}
              onProject={name =>
                openApp("files", { target: projectPath(name) })
              }
              onPower={power}
              onClose={() => setMenuOpen(false)}
            />
          </>
        )}
        <Panel
          config={config}
          windows={wm.windows}
          focusedId={focused?.id}
          workspace={wm.workspace}
          menuOpen={menuOpen}
          onMenu={() => setMenuOpen(!menuOpen)}
          onLaunch={id => openApp(id, { fresh: id === "terminal" })}
          onTask={win =>
            dispatch({
              type: focused?.id === win.id ? "minimize" : "focus",
              id: win.id,
            })
          }
          onTaskMenu={windowMenu}
          onWorkspace={workspace => dispatch({ type: "workspace", workspace })}
          titleOf={titleOf}
        />
        <Toasts />
        {popup && <PopupMenu menu={popup} onClose={closePopup} />}
      </main>
      {config.scanlines && <div className="scanlines" aria-hidden="true" />}
    </DesktopContext.Provider>
  );
}
