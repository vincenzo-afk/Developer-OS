# Contributing to Developer OS

Developer OS is the portfolio of [Bharani Kumar S (`vincenzo-afk`)](https://github.com/vincenzo-afk), built as a Kali-style desktop. Bug fixes, themes, wallpapers, terminal commands and accessibility improvements are all welcome.

For a large change, open an issue first. Report security problems privately, as described in [SECURITY.md](SECURITY.md).

## Set up

You need Node.js 22 or newer and pnpm 10.

```bash
git clone https://github.com/vincenzo-afk/Developer-OS.git
cd Developer-OS
pnpm install
pnpm dev
```

No environment variables are needed to work on the desktop.

## Common changes

### Add a theme

Add an entry to `client/src/lib/themes.ts`. It then appears in Settings, the terminal's colour schemes and the `theme` command. A test checks that its text is readable: 7:1 for body text, 4.5:1 for dim text and text on the accent colour.

### Add a wallpaper

Add a drawing function to `client/src/lib/wallpapers.ts`. Wallpapers are generated as SVG from the theme's colours, so there are no image files to host.

### Add a setting

1. Declare it in `schema` in `client/src/lib/config.ts`.
2. List its key under a section in the same file.
3. Use it, usually through a CSS variable or data attribute set in `client/src/desktop/Desktop.tsx`.

Validation, the Settings control, the `config` command and import/export follow from the schema. To add a preset, extend `presets` in the same file.

### Add a terminal command

Add portfolio and desktop commands to `commands` in `client/src/lib/shell.ts`, and file, process or network commands to `client/src/lib/shellSystem.ts`. A command takes its arguments and returns lines of text, plus effects such as opening an app. A slow command can be async: print with `emit` and stop when `signal` aborts. It must not touch the DOM or evaluate what the visitor typed.

### Add an app

1. Create `client/src/apps/YourApp.tsx` with a default export.
2. Register it in `client/src/desktop/registry.ts`.
3. Add its id to `appIds` in `scripts/smoke.mjs`.

### Update portfolio content

| Content                                                 | Where to change it                                                                                                    |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Repositories, stars, descriptions, demo links           | On GitHub, then run `pnpm sync:profile`                                                                               |
| Missions, research, quests, timeline, milestones        | `data/*.json` in the [profile repository](https://github.com/vincenzo-afk/vincenzo-afk), then run `pnpm sync:profile` |
| Categories, skills, social links, hackathons, education | `client/src/data/portfolio.ts`                                                                                        |

Do not edit `snapshot.generated.ts` by hand; the next sync overwrites it. New facts need a public source. Please don't add invented metrics, testimonials, clients or awards.

## Rules that are easy to miss

- **Server imports need `.js`.** Files in `api/`, `server/`, `shared/` and `client/src/data/` run on Vercel as native ES modules. Use relative paths ending in `.js`, not `@shared/...`. A mistake works locally and crashes the deployed API, so a test guards it.
- **Colours come from theme variables.** A hard-coded colour will look wrong in some of the nine themes.
- **Everything works by keyboard**, and motion respects both the Animation setting and the system's reduced-motion preference.
- **Never commit secrets**, including `.env` files and API keys.

## Before you open a pull request

```bash
pnpm check
pnpm test
pnpm build
```

If you changed anything visible, also run the browser test. It opens every app at desktop and phone sizes, and can save screenshots:

```bash
pnpm start                                    # in one terminal
pnpm smoke http://localhost:3000 screenshots  # in another
```

Format the files you touched with `pnpm exec prettier --write <files>`. Name branches like `feat/solarized-theme` or `fix/panel-overflow`, and write commit subjects in the imperative, such as `fix: keep the title bar on screen`.

In the pull request, say what changes for visitors and how you tested it. Add screenshots for visual changes.
