import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Check, Download, RotateCcw, Upload } from "lucide-react";
import { syncedAt } from "@/data/portfolio";
import {
  applyPreset,
  getConfig,
  presets,
  resetConfig,
  sanitizeConfig,
  schema,
  sections,
  setConfig,
  useConfig,
  type Config,
  type ConfigKey,
  type Field,
} from "@/lib/config";
import {
  clearSavedWallpaper,
  CUSTOM_WALLPAPER_EVENT,
  restoreWallpaper,
  saveUploadedWallpaper,
  saveWallpaperUrl,
} from "@/lib/customWallpaper";
import { themes, type Theme } from "@/lib/themes";
import { wallpaperImage, type WallpaperId } from "@/lib/wallpapers";
import type { AppProps } from "@/desktop/registry";

const MAX_WALLPAPER_MB = 40;
const swatches = [
  "#367bf0",
  "#47d4b9",
  "#3ddc6d",
  "#d79921",
  "#e8683a",
  "#d8433b",
  "#e0569b",
  "#a06bff",
];
const announceWallpaper = () =>
  window.dispatchEvent(new Event(CUSTOM_WALLPAPER_EVENT));

function ThemePicker({ config }: { config: Config }) {
  return (
    <div className="picker" role="group" aria-label="Theme">
      {(Object.entries(themes) as [Config["theme"], Theme][]).map(
        ([id, theme]) => (
          <button
            key={id}
            aria-pressed={config.theme === id}
            onClick={() => setConfig({ theme: id })}
          >
            <span
              className="theme-preview"
              style={
                {
                  background: theme.desktop,
                  "--p": theme.panel,
                  "--w": theme.window,
                  "--a": theme.accent,
                  "--t": theme.text,
                } as CSSProperties
              }
            >
              <i />
              <b>
                <u />
                <u />
                <u />
              </b>
            </span>
            {theme.label}
          </button>
        )
      )}
    </div>
  );
}

function WallpaperPicker({ config }: { config: Config }) {
  const [url, setUrl] = useState("");
  const [message, setMessage] = useState("");
  const [custom, setCustom] = useState("");
  const theme: Theme = themes[config.theme];
  const accent = config.accent === "auto" ? theme.accent : config.accent;

  useEffect(() => {
    void restoreWallpaper().then(saved => {
      setCustom(saved?.name ?? "");
      if (saved?.src.startsWith("blob:")) URL.revokeObjectURL(saved.src);
    });
  }, []);
  const clear = async () => {
    await clearSavedWallpaper();
    setCustom("");
    announceWallpaper();
  };
  const upload = async (file: File) => {
    if (!/^(image|video)\//.test(file.type)) {
      setMessage("Choose an image or video file.");
      return;
    }
    if (file.size > MAX_WALLPAPER_MB * 1024 * 1024) {
      setMessage(`Choose a file under ${MAX_WALLPAPER_MB} MB.`);
      return;
    }
    try {
      await clearSavedWallpaper();
      const saved = await saveUploadedWallpaper(file);
      URL.revokeObjectURL(saved.src);
      setCustom(file.name);
      setMessage("");
      announceWallpaper();
    } catch {
      setMessage("This browser could not store the file.");
    }
  };

  return (
    <>
      <div className="picker" role="group" aria-label="Wallpaper">
        {(
          Object.entries(schema.wallpaper.options) as [WallpaperId, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            aria-pressed={!custom && config.wallpaper === id}
            onClick={() => {
              setConfig({ wallpaper: id });
              if (custom) void clear();
            }}
          >
            <span
              className={`wallpaper-preview ${id === "rain" ? "is-rain" : ""}`}
              style={{
                backgroundImage: wallpaperImage(id, {
                  base: theme.desktop,
                  accent,
                  mode: theme.mode,
                }),
              }}
            />
            {label}
          </button>
        ))}
      </div>
      <div className="setting">
        <span>
          Your own
          <small>
            {custom || "An image or video. Uploads stay in this browser."}
          </small>
        </span>
        <div className="setting-actions">
          <label className="button">
            <Upload size={14} /> Choose file
            <input
              type="file"
              className="sr-only"
              accept="image/*,video/*"
              onChange={event => {
                const file = event.target.files?.[0];
                if (file) void upload(file);
                event.target.value = "";
              }}
            />
          </label>
          {custom && (
            <button className="button" onClick={() => void clear()}>
              Remove
            </button>
          )}
        </div>
      </div>
      <form
        className="setting"
        onSubmit={event => {
          event.preventDefault();
          void clearSavedWallpaper().then(() => {
            saveWallpaperUrl(url);
            setCustom(url);
            setUrl("");
            announceWallpaper();
          });
        }}
      >
        <input
          type="url"
          required
          pattern="https://.*"
          aria-label="Wallpaper address"
          placeholder="https:// address of an image or video"
          value={url}
          onChange={event => setUrl(event.target.value)}
        />
        <button className="button">Use address</button>
      </form>
      {message && (
        <p className="alert" role="alert">
          {message}
        </p>
      )}
    </>
  );
}

function Control({ name, config }: { name: ConfigKey; config: Config }) {
  const field: Field = schema[name];
  const value = config[name];
  const set = (next: unknown) => setConfig({ [name]: next } as Partial<Config>);
  if (field.kind === "toggle") {
    return (
      <label className="setting">
        <span>{field.label}</span>
        <input
          type="checkbox"
          role="switch"
          checked={Boolean(value)}
          onChange={event => set(event.target.checked)}
        />
      </label>
    );
  }
  if (field.kind === "range") {
    return (
      <label className="setting">
        <span>{field.label}</span>
        <input
          type="range"
          min={field.min}
          max={field.max}
          step={field.step}
          value={Number(value)}
          onChange={event => set(Number(event.target.value))}
        />
        <output>
          {String(value)}
          {field.unit}
        </output>
      </label>
    );
  }
  if (field.kind === "accent") {
    const own = themes[config.theme].accent;
    return (
      <div className="setting" role="group" aria-label={field.label}>
        <span>{field.label}</span>
        <div className="swatches">
          <button
            aria-pressed={value === "auto"}
            onClick={() => set("auto")}
            className="button"
          >
            From theme
          </button>
          {swatches.map(colour => (
            <button
              key={colour}
              className="swatch"
              style={{ background: colour }}
              aria-label={`Accent ${colour}`}
              aria-pressed={value === colour}
              onClick={() => set(colour)}
            >
              {value === colour && <Check size={13} />}
            </button>
          ))}
          <input
            type="color"
            aria-label="Custom accent"
            title="Custom accent"
            value={value === "auto" ? own : String(value)}
            onChange={event => set(event.target.value)}
          />
        </div>
      </div>
    );
  }
  return (
    <label className="setting">
      <span>{field.label}</span>
      <select value={String(value)} onChange={event => set(event.target.value)}>
        {Object.entries(field.options).map(([id, label]) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}

function Backup() {
  const [message, setMessage] = useState("");
  const download = () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(getConfig(), null, 2)], {
        type: "application/json",
      })
    );
    link.download = "developer-os-config.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  const load = async (file: File) => {
    try {
      setConfig(sanitizeConfig(JSON.parse(await file.text())));
      setMessage(
        "Preferences imported. Unknown or invalid values were skipped."
      );
    } catch {
      setMessage("That file is not valid JSON.");
    }
  };
  return (
    <>
      <div className="setting">
        <span>
          Preferences file
          <small>Move your setup to another browser.</small>
        </span>
        <div className="setting-actions">
          <button className="button" onClick={download}>
            <Download size={14} /> Export
          </button>
          <label className="button">
            <Upload size={14} /> Import
            <input
              type="file"
              className="sr-only"
              accept="application/json,.json"
              onChange={event => {
                const file = event.target.files?.[0];
                if (file) void load(file);
                event.target.value = "";
              }}
            />
          </label>
        </div>
      </div>
      <div className="setting">
        <span>
          Reset everything
          <small>Restores the default desktop.</small>
        </span>
        <button className="button" onClick={resetConfig}>
          <RotateCcw size={14} /> Reset
        </button>
      </div>
      {message && <p role="status">{message}</p>}
      <p className="note">
        Every preference is also available in the terminal: try{" "}
        <code>config list</code>. Portfolio data was synced on {syncedAt}.
        Developer OS is an independent project, not affiliated with Kali Linux
        or OffSec.
      </p>
    </>
  );
}

const tabs = [
  { id: "presets", label: "Presets" },
  ...sections.map(({ id, label }) => ({ id, label })),
  { id: "backup", label: "Backup & about" },
];

export default function Settings({ win }: AppProps) {
  const config = useConfig();
  const [tab, setTab] = useState(
    tabs.some(item => item.id === win.target) ? win.target! : "presets"
  );
  const main = useRef<HTMLDivElement>(null);
  // Braces matter: newer browsers return a promise from scrollTo, and React
  // would call whatever an effect returns.
  useEffect(() => {
    main.current?.scrollTo(0, 0);
  }, [tab]);
  const section = sections.find(item => item.id === tab);
  return (
    <div className="settings">
      <nav aria-label="Settings sections">
        {tabs.map(item => (
          <button
            key={item.id}
            aria-current={tab === item.id ? "page" : undefined}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </nav>
      <div className="page" ref={main}>
        <h2>{tabs.find(item => item.id === tab)?.label}</h2>
        {tab === "presets" && (
          <>
            <p>
              A preset replaces every preference at once. Adjust anything
              afterwards.
            </p>
            <div className="picker">
              {Object.entries(presets).map(([id, preset]) => {
                const theme: Theme = themes[preset.config.theme ?? "kali-dark"];
                return (
                  <button key={id} onClick={() => applyPreset(id)}>
                    <span
                      className={`wallpaper-preview ${preset.config.wallpaper === "rain" ? "is-rain" : ""}`}
                      style={
                        {
                          "--accent": theme.accent,
                          "--desktop": theme.desktop,
                          backgroundImage: wallpaperImage(
                            preset.config.wallpaper ?? "facet",
                            {
                              base: theme.desktop,
                              accent: theme.accent,
                              mode: theme.mode,
                            }
                          ),
                        } as CSSProperties
                      }
                    />
                    {preset.label}
                    <small>{preset.note}</small>
                  </button>
                );
              })}
            </div>
          </>
        )}
        {section?.keys.map(name =>
          name === "theme" ? (
            <ThemePicker key={name} config={config} />
          ) : name === "wallpaper" ? (
            <WallpaperPicker key={name} config={config} />
          ) : (
            <Control key={name} name={name} config={config} />
          )
        )}
        {tab === "backup" && <Backup />}
      </div>
    </div>
  );
}
