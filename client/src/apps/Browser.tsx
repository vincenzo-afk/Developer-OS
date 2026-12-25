import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Globe,
  Plus,
  RotateCw,
  Star,
  X,
} from "lucide-react";
import { profile, repos } from "@/data/portfolio";
import {
  createBrowserTab,
  navigateBrowserTab,
  readBookmarks,
  readBrowserSession,
  toggleBookmark,
  writeBookmarks,
  writeBrowserSession,
} from "@/lib/browserWorkspace";
import { embedFor, hostOf, toAddress } from "@/lib/embed";
import type { AppProps } from "@/desktop/registry";

const demos = repos.filter(
  repo => repo.homepage && repo.name !== "Developer-OS"
);

export default function Browser({ win }: AppProps) {
  const [session, setSession] = useState(readBrowserSession);
  const [bookmarks, setBookmarks] = useState(readBookmarks);
  const [reload, setReload] = useState(0);
  const tab =
    session.tabs.find(item => item.id === session.activeTabId) ??
    session.tabs[0];
  const url = tab.history[tab.historyIndex] ?? "";
  const [address, setAddress] = useState(url);
  const handled = useRef(-1);

  useEffect(() => setAddress(url), [url, tab.id]);
  useEffect(() => {
    writeBrowserSession(session);
  }, [session]);

  const navigate = (value: string) => {
    const next = toAddress(value);
    if (next) {
      setSession(current =>
        navigateBrowserTab(current, current.activeTabId, next, hostOf(next))
      );
    }
  };
  useEffect(() => {
    if (win.target && handled.current !== win.request) navigate(win.target);
    handled.current = win.request;
  }, [win.target, win.request]);

  const go = (step: number) =>
    setSession({
      ...session,
      tabs: session.tabs.map(item =>
        item.id === tab.id
          ? { ...item, historyIndex: item.historyIndex + step }
          : item
      ),
    });
  const close = (id: string) => {
    const rest = session.tabs.filter(item => item.id !== id);
    const tabs = rest.length ? rest : [createBrowserTab()];
    setSession({
      tabs,
      activeTabId: id === tab.id ? tabs[tabs.length - 1].id : tab.id,
    });
  };
  const add = () => {
    const next = createBrowserTab();
    setSession({ tabs: [...session.tabs, next], activeTabId: next.id });
  };

  const embed = embedFor(url);
  const starred = bookmarks.some(item => item.url === url);
  return (
    <div className="browser">
      <div className="browser-tabs">
        <div role="tablist" aria-label="Tabs">
          {session.tabs.map(item => (
            <div key={item.id} data-active={item.id === tab.id}>
              <button
                role="tab"
                aria-selected={item.id === tab.id}
                onClick={() => setSession({ ...session, activeTabId: item.id })}
              >
                {item.title}
              </button>
              <button
                aria-label={`Close tab ${item.title}`}
                onClick={() => close(item.id)}
              >
                <X size={12} />
              </button>
            </div>
          ))}
        </div>
        <button
          aria-label="New tab"
          disabled={session.tabs.length >= 8}
          onClick={add}
        >
          <Plus size={15} />
        </button>
      </div>
      <form
        className="toolbar"
        onSubmit={event => {
          event.preventDefault();
          navigate(address);
        }}
      >
        <button
          type="button"
          aria-label="Back"
          disabled={tab.historyIndex <= 0}
          onClick={() => go(-1)}
        >
          <ArrowLeft size={16} />
        </button>
        <button
          type="button"
          aria-label="Forward"
          disabled={tab.historyIndex >= tab.history.length - 1}
          onClick={() => go(1)}
        >
          <ArrowRight size={16} />
        </button>
        <button
          type="button"
          aria-label="Reload"
          disabled={!embed}
          onClick={() => setReload(reload + 1)}
        >
          <RotateCw size={15} />
        </button>
        <label className="search address">
          <input
            aria-label="Address"
            placeholder="Search or enter address"
            spellCheck={false}
            value={address}
            onChange={event => setAddress(event.target.value)}
          />
        </label>
        <button
          type="button"
          aria-label={starred ? "Remove bookmark" : "Bookmark this page"}
          aria-pressed={starred}
          disabled={!url}
          onClick={() =>
            setBookmarks(
              writeBookmarks(toggleBookmark(bookmarks, url, hostOf(url)))
            )
          }
        >
          <Star size={15} fill={starred ? "currentColor" : "none"} />
        </button>
        {url && (
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            aria-label="Open in a real browser tab"
            title="Open in a real browser tab"
          >
            <ExternalLink size={15} />
          </a>
        )}
      </form>
      {embed ? (
        <iframe
          key={`${tab.id}-${embed}-${reload}`}
          title={hostOf(url)}
          src={embed}
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
          allow="fullscreen; encrypted-media; picture-in-picture"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      ) : url ? (
        <div className="page handoff">
          <Globe size={34} aria-hidden="true" />
          <h2>{hostOf(url)}</h2>
          <p>
            Only Bharani's demos and YouTube videos run inside this window.
            Other sites open in a real tab.
          </p>
          <a
            className="button primary"
            href={url}
            target="_blank"
            rel="noreferrer"
          >
            <ExternalLink size={14} /> Open {hostOf(url)}
          </a>
        </div>
      ) : (
        <div className="page">
          {bookmarks.length > 0 && (
            <>
              <h2>Bookmarks</h2>
              <ul className="demo-grid">
                {bookmarks.map(item => (
                  <li key={item.url}>
                    <button onClick={() => navigate(item.url)}>
                      <b>{item.label}</b>
                      <small>{item.url}</small>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          <h2>Live demos</h2>
          <ul className="demo-grid">
            {[
              { name: "Main portfolio", homepage: profile.portfolio },
              ...demos.filter(repo => repo.name !== "PORTFOLIO"),
            ].map(item => (
              <li key={item.name}>
                <button onClick={() => navigate(item.homepage!)}>
                  <b>{item.name}</b>
                  <small>{hostOf(item.homepage!)}</small>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
