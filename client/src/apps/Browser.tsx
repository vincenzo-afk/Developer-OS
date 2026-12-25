import { createElement, useEffect, useRef, useState } from "react";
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
import { hostOf, knownFrame, toAddress, viewFor } from "@/lib/embed";
import { trpc } from "@/lib/trpc";
import type { AppProps } from "@/desktop/registry";
import type { PageNode } from "@shared/page";

const demos = repos.filter(
  repo => repo.homepage && repo.name !== "Developer-OS"
);

const readable = new Set(
  "h1 h2 h3 h4 p ul ol li blockquote pre code strong em table tr td th div".split(
    " "
  )
);

/** Draws a fetched page from plain data. Its scripts and styles never arrive. */
function Content({
  nodes,
  onLink,
}: {
  nodes: PageNode[];
  onLink: (url: string) => void;
}) {
  return nodes.map((node, index) => {
    if (typeof node === "string") return node;
    const { tag, href, src, alt, children } = node;
    if (tag === "br") return <br key={index} />;
    if (tag === "hr") return <hr key={index} />;
    if (tag === "img") {
      return (
        <img
          key={index}
          src={src}
          alt={alt}
          loading="lazy"
          referrerPolicy="no-referrer"
        />
      );
    }
    const inner = <Content nodes={children} onLink={onLink} />;
    if (tag === "a" && href) {
      return (
        <a
          key={index}
          href={href}
          rel="noreferrer"
          onClick={event => {
            // Ctrl or middle click still opens a real tab.
            if (event.ctrlKey || event.metaKey || event.shiftKey) return;
            event.preventDefault();
            onLink(href);
          }}
        >
          {inner}
        </a>
      );
    }
    return createElement(
      readable.has(tag) ? tag : "span",
      { key: index },
      inner
    );
  });
}

export default function Browser({ win }: AppProps) {
  const [session, setSession] = useState(readBrowserSession);
  const [bookmarks, setBookmarks] = useState(readBookmarks);
  const [reload, setReload] = useState(0);
  const tab =
    session.tabs.find(item => item.id === session.activeTabId) ??
    session.tabs[0];
  const url = tab.history[tab.historyIndex] ?? "";
  const [address, setAddress] = useState(url);
  const [home, setHome] = useState("");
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

  const known = knownFrame(url);
  const query = trpc.page.open.useQuery(
    { url },
    {
      enabled: Boolean(url) && !known,
      retry: false,
      staleTime: 5 * 60_000,
      refetchOnWindowFocus: false,
    }
  );
  const page = known ? undefined : query.data;
  const view = viewFor(
    url,
    page,
    query.error && !query.isFetching
      ? {
          message: query.error.message,
          fromServer: Boolean(query.error.data?.code),
        }
      : null
  );
  const frame = known ?? page?.url ?? url;

  // Name the tab after the page once its title is known.
  const title = page?.title;
  useEffect(() => {
    if (!title) return;
    setSession(current => ({
      ...current,
      tabs: current.tabs.map(item =>
        item.id === tab.id ? { ...item, title: title.slice(0, 96) } : item
      ),
    }));
  }, [title, tab.id, url]);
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
          disabled={!url}
          onClick={() => {
            setReload(reload + 1);
            if (!known) void query.refetch();
          }}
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
      {view.kind === "loading" && (
        <div className="browser-progress" role="progressbar" />
      )}
      {view.kind === "frame" ? (
        <iframe
          key={`${tab.id}-${frame}-${reload}`}
          title={hostOf(url)}
          src={frame}
          sandbox="allow-scripts allow-same-origin allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox"
          allow="fullscreen; encrypted-media; picture-in-picture"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      ) : view.kind === "read" && page ? (
        <div className="page web-reader" key={page.url}>
          <p className="reader-note">
            {hostOf(page.url)} does not allow other sites to frame it, so this
            is a text version.{" "}
            <a href={page.url} target="_blank" rel="noreferrer">
              Open the original
            </a>
          </p>
          <article>
            <h1>{page.title}</h1>
            {page.content.length ? (
              <Content nodes={page.content} onLink={navigate} />
            ) : (
              <p>This page has no text without its scripts.</p>
            )}
          </article>
        </div>
      ) : view.kind === "loading" ? (
        <div className="page handoff">
          <p role="status">Opening {hostOf(url)}</p>
        </div>
      ) : view.kind === "own" || view.kind === "failed" ? (
        <div className="page handoff">
          <Globe size={34} aria-hidden="true" />
          <h2>
            {view.kind === "own" ? "You are already here" : "Unable to connect"}
          </h2>
          <p>
            {view.kind === "own"
              ? "This address is the desktop you are using now."
              : view.kind === "failed" && view.reason}
          </p>
          <a
            className="button primary"
            href={url}
            target="_blank"
            rel="noreferrer"
          >
            <ExternalLink size={14} /> Open {hostOf(url)} in a new tab
          </a>
        </div>
      ) : (
        <div className="page">
          <form
            className="web-search"
            onSubmit={event => {
              event.preventDefault();
              navigate(home);
              setHome("");
            }}
          >
            <input
              aria-label="Search the web"
              placeholder="Search the web"
              value={home}
              onChange={event => setHome(event.target.value)}
            />
            <button className="button primary" type="submit">
              Search
            </button>
          </form>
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
