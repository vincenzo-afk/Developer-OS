// Drives the built desktop in a real browser and fails on any page error.
//   pnpm build && pnpm start      (in another terminal)
//   pnpm smoke [url] [screenshot-dir] [name-pattern]
// Set BROWSER_CHANNEL=chrome or msedge to test an installed browser.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const url = process.argv[2] ?? "http://localhost:3000";
const shots = process.argv[3];
const only = new RegExp(process.argv[4] ?? "");
if (shots) mkdirSync(shots, { recursive: true });

for (let attempt = 0; ; attempt += 1) {
  try {
    await fetch(url);
    break;
  } catch (error) {
    if (attempt === 20) throw error;
    await new Promise(resolve => setTimeout(resolve, 500));
  }
}
const channel = process.env.BROWSER_CHANNEL;
// Playwright's own headless browser is lighter. Chrome is the fallback.
const browser = await (channel
  ? chromium.launch({ channel })
  : chromium.launch().catch(() => chromium.launch({ channel: "chrome" })));
const problems = [];

async function open(query, options = {}) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    ...options,
  });
  // External services are blocked so that results do not depend on them.
  await context.route(
    target => target.origin !== new URL(url).origin,
    route => route.abort()
  );
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.on("pageerror", error => problems.push(`${query}: ${error.message}`));
  page.on("console", message => {
    // Failed network calls (offline CI, GitHub rate limits) are not UI bugs.
    if (
      message.type() === "error" &&
      !/Failed to load resource|ERR_/.test(message.text())
    )
      problems.push(`${query}: ${message.text()}`);
  });
  await page.goto(`${url}/${query}`, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => document.fonts.ready);
  return page;
}
const shoot = async (page, name) => {
  if (!shots) return;
  // Let one-off transitions finish. Looping ones, like the cursor, never do.
  await page.waitForTimeout(100);
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter(item => item.effect?.getTiming().iterations !== Infinity)
        .map(item => item.finished.catch(() => {}))
    )
  );
  await page.screenshot({ path: path.join(shots, `${name}.png`) });
};
const openWindow = page => page.locator(".window:visible");

const checks = {
  async login() {
    const page = await open("");
    // The boot screen may finish by itself first, so do not wait on it.
    await page.keyboard.press("Shift");
    await page.locator(".login").waitFor();
    await shoot(page, "login");
    await page.locator(".login button[type=submit]").click();
    await page.locator(".terminal").waitFor();
    await shoot(page, "desktop");
    return page;
  },

  async terminal() {
    const page = await open("?app=terminal");
    const input = page.locator(".terminal-input input");
    const type = async line => {
      await input.fill(line);
      await input.press("Enter");
    };
    await input.waitFor();
    await type("cd projects");
    await type("ls | wc -l");
    await type("config set theme dracula");
    await page.waitForFunction(
      () =>
        getComputedStyle(document.documentElement)
          .getPropertyValue("--desktop")
          .trim() !== ""
    );
    const saved = await page.evaluate(
      () => JSON.parse(localStorage.getItem("developer-os-config-v2")).theme
    );
    assert.equal(saved, "dracula");
    await input.fill("neof");
    await input.press("Tab");
    assert.match(await input.inputValue(), /^neofetch/);
    await input.press("Enter");
    await shoot(page, "terminal-dracula");
    const log = page.locator(".terminal [role=log]");
    await type("cd; echo hello > note.txt; cat note.txt | tr a-z A-Z");
    await log.getByText("HELLO", { exact: true }).waitFor();
    await type("nano note.txt");
    await page.locator(".program textarea").fill("edited");
    await shoot(page, "nano");
    await page.keyboard.press("Control+o");
    await page.keyboard.press("Control+x");
    await type("clear; cat note.txt");
    await log.getByText("edited", { exact: true }).waitFor();
    await input.fill("echo ac");
    await input.press("ArrowLeft");
    await input.pressSequentially("b");
    assert.equal(await input.inputValue(), "echo abc", "caret moves");
    await input.press("Enter");
    // A suggestion from history completes with the right arrow.
    await input.fill("echo a");
    await input.press("ArrowRight");
    assert.equal(await input.inputValue(), "echo abc", "suggestion");
    await input.fill("");
    await type("sudo su");
    await page.locator(".terminal-input", { hasText: "root㉿kali" }).waitFor();
    await input.fill("cat note.txt | grpe -i 'x'");
    await shoot(page, "terminal-root");
    await input.fill("");
    await type("exit");
    await type("notify-send Hello world");
    await page.locator(".toasts", { hasText: "Hello" }).waitFor();
    await shoot(page, "toast");
    await type("sleep 60");
    await page.keyboard.press("Control+c");
    await log.getByText("^C", { exact: true }).waitFor();
    await type("top");
    await page.locator(".program").getByText("xfwm4").waitFor();
    await shoot(page, "top");
    await page.keyboard.press("q");
    await input.waitFor();
    await page.reload();
    const theme = await page.evaluate(
      () => JSON.parse(localStorage.getItem("developer-os-config-v2")).theme
    );
    assert.equal(theme, "dracula", "settings survive a reload");
    await type("cat note.txt");
    await log.getByText("edited", { exact: true }).waitFor();
    return page;
  },

  async windows() {
    const page = await open("?app=about");
    const win = openWindow(page).first();
    await win.waitFor();
    await page.waitForTimeout(300);
    const before = await win.boundingBox();
    const bar = await win.locator(".titlebar h2").boundingBox();
    const grab = { x: bar.x + bar.width / 2, y: bar.y + 8 };
    const drag = async (x, y) => {
      await page.mouse.move(grab.x, grab.y);
      await page.mouse.down();
      await page.mouse.move(x, y, { steps: 8 });
      await page.mouse.up();
      await page.waitForTimeout(100);
    };
    await drag(grab.x + 120, grab.y + 60);
    const moved = await win.boundingBox();
    assert.ok(
      Math.abs(moved.x - before.x - 120) < 3,
      "window follows the pointer"
    );
    grab.x += 120;
    grab.y += 60;
    await drag(1, 450);
    const snapped = await win.boundingBox();
    assert.ok(
      snapped.x === 0 && Math.abs(snapped.width - 720) < 2,
      "edge snap"
    );
    await page.getByRole("button", { name: /^Maximise/ }).click();
    assert.equal((await win.boundingBox()).width, 1440);
    await page.getByRole("button", { name: /^Minimise/ }).click();
    assert.equal(await openWindow(page).count(), 0);
    await page.locator(".tasks button").click();
    assert.equal(await openWindow(page).count(), 1);
    await page.getByRole("button", { name: "Workspace 2" }).click();
    assert.equal(await openWindow(page).count(), 0);
    return page;
  },

  async menu() {
    const page = await open("?app=calculator");
    await openWindow(page).waitFor();
    await page.keyboard.press("Control+k");
    await shoot(page, "menu");
    await page.locator(".start-search input").fill("NOVA_FRAMEWORK");
    await page.keyboard.press("Enter");
    await page.locator(".files").waitFor();
    await shoot(page, "files");
    await page
      .locator(".desktop-icons button")
      .first()
      .click({ button: "right" });
    await page.mouse.click(720, 880, { button: "right" });
    await page.locator(".popup-menu").waitFor();
    await page.keyboard.press("Escape");
    assert.equal(await page.locator(".popup-menu").count(), 0);
    return page;
  },

  async files() {
    const page = await open("?app=files");
    await page.getByRole("button", { name: "New folder" }).click();
    await page.locator(".file-task input").fill("made here");
    await page.keyboard.press("Enter");
    const made = page.locator(".files-body li button", {
      hasText: "made here",
    });
    await made.click({ button: "right" });
    await shoot(page, "files-menu");
    await page.getByRole("menuitem", { name: "Move to Trash" }).click();
    await made.waitFor({ state: "detached" });
    await page.locator(".files > aside button", { hasText: "Trash" }).click();
    await made.click({ button: "right" });
    await page.getByRole("menuitem", { name: "Restore" }).click();
    await made.waitFor({ state: "detached" });
    await page.locator(".files > aside button", { hasText: "Home" }).click();
    await made.waitFor();
    return page;
  },

  async tray() {
    const page = await open("?app=files");
    for (const name of [
      /^Network/,
      "Volume",
      /^Notif/,
      /^Clock/,
      "Session menu",
    ]) {
      await page.locator(".tray").getByRole("button", { name }).first().click();
      const box = await page.locator(".popover").boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= 1440, `${name} fits`);
      await shoot(page, `tray-${String(name).replace(/\W/g, "")}`);
    }
    await page.keyboard.press("Escape");
    assert.equal(await page.locator(".popover").count(), 0);
    await page.getByRole("button", { name: "Go", exact: true }).click();
    await page.getByRole("menuitem", { name: "Trash" }).click();
    await page.getByText("Nothing here yet.").waitFor();
    return page;
  },

  async editor() {
    const page = await open("?app=editor");
    await page.locator(".editor textarea").fill("text");
    // Closing with unsaved text asks first.
    page.once("dialog", dialog => dialog.dismiss());
    await page.getByRole("button", { name: /^Close/ }).click();
    assert.equal(await openWindow(page).count(), 1);
    await page.getByLabel("File name").fill("smoke.txt");
    await page.keyboard.press("Control+s");
    await page.getByText("Saved in this browser.").waitFor();
    await page.getByRole("button", { name: /^Close/ }).click();
    assert.equal(await openWindow(page).count(), 0);
    return page;
  },

  async browser() {
    const page = await open("?app=browser");
    const answer = async (title, embeddable) => {
      await page.unroute("**/api/trpc/page.open**");
      await page.route("**/api/trpc/page.open**", route => {
        const { url: asked } = JSON.parse(
          new URL(route.request().url()).searchParams.get("input")
        )[0].json;
        const link = {
          tag: "a",
          href: "https://b.example/",
          children: ["next"],
        };
        const json = { url: asked, title, embeddable, content: [link] };
        return route.fulfill({ json: [{ result: { data: { json } } }] });
      });
    };
    const visit = async address => {
      await page.getByLabel("Address").fill(address);
      await page.keyboard.press("Enter");
    };
    await answer("Reader page", false);
    await visit("a.example");
    await page.getByRole("heading", { name: "Reader page" }).waitFor();
    await answer("Framed page", true);
    await page.locator(".web-reader article a").click();
    await page.locator('iframe[src="https://b.example/"]').waitFor();
    await page.getByRole("tab", { name: "Framed page" }).waitFor();
    await visit("kali linux");
    await page.locator('iframe[src^="https://www.bing.com/search"]').waitFor();
    return page;
  },

  async power() {
    const page = await open("?app=taskmanager");
    await page.getByRole("button", { name: /^End xfce4-taskmanager/ }).click();
    assert.equal(await openWindow(page).count(), 0);
    await page.keyboard.press("Control+k");
    await page.getByRole("button", { name: "Shut down" }).click();
    await page.getByRole("button", { name: "Power on" }).click();
    await page.locator(".grub").waitFor();
    await shoot(page, "grub");
    await page.keyboard.press("Enter");
    await page.locator(".boot").waitFor();
    await shoot(page, "boot");
    return page;
  },

  async settings() {
    const page = await open("?app=settings");
    await page.locator(".settings").waitFor();
    await shoot(page, "settings");
    const sections = page.locator(".settings > nav button");
    for (let index = 0; index < (await sections.count()); index += 1) {
      await sections.nth(index).click();
      await shoot(page, `settings-${index}`);
    }
    return page;
  },
};

const appIds = [
  "about",
  "projects",
  "missions",
  "toolchain",
  "github",
  "achievements",
  "socials",
  "assistant",
  "contact",
  "browser",
  "calculator",
  "weather",
  "editor",
  "taskmanager",
  "files",
];
for (const id of appIds) {
  checks[`app ${id}`] = async () => {
    const page = await open(`?app=${id}`);
    await openWindow(page).waitFor();
    await page
      .locator(".window .empty", { hasText: /^Starting/ })
      .waitFor({ state: "detached" });
    await shoot(page, `app-${id}`);
    return page;
  };
  checks[`mobile ${id}`] = async () => {
    const page = await open(`?app=${id}`, {
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    await openWindow(page).waitFor();
    await page
      .locator(".window .empty", { hasText: /^Starting/ })
      .waitFor({ state: "detached" });
    const overflow = await page.evaluate(() =>
      [
        ...document.querySelectorAll(
          ".window-body, .page, .settings > *, .project-list"
        ),
      ]
        .filter(
          node =>
            node.scrollWidth > node.clientWidth + 1 &&
            !node.matches("nav, aside")
        )
        .map(node => node.className)
    );
    assert.deepEqual(overflow, [], "no sideways scrolling");
    await shoot(page, `mobile-${id}`);
    return page;
  };
}
for (const preset of [
  "light",
  "purple",
  "backtrack",
  "phosphor",
  "nord",
  "gruvbox",
  "undercover",
]) {
  checks[`preset ${preset}`] = async () => {
    const page = await open("?app=terminal");
    const input = page.locator(".terminal-input input");
    await input.waitFor();
    await input.fill(`preset ${preset}`);
    await input.press("Enter");
    await page.locator(".desktop-icons button").nth(1).dblclick();
    await page.waitForTimeout(300);
    await shoot(page, `preset-${preset}`);
    return page;
  };
}

let failed = 0;
const queue = Object.entries(checks).filter(([name]) => only.test(name));
await Promise.all(
  Array.from({ length: 2 }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [name, check] = next;
      let page;
      try {
        page = await check();
        console.log(`ok    ${name}`);
      } catch (error) {
        failed += 1;
        console.log(
          `FAIL  ${name}: ${error.message.split("\n").slice(0, 6).join("\n      ")}`
        );
      }
      await page?.context().close();
    }
  })
);
await browser.close();
for (const problem of new Set(problems)) console.log(`ERROR ${problem}`);
process.exitCode = failed || problems.length ? 1 : 0;
