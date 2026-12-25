# Developer OS

The portfolio of [Bharani Kumar S (`vincenzo-afk`)](https://github.com/vincenzo-afk), built as a Kali-style Linux desktop that runs in the browser. Every public repository is a folder you can open, and the terminal works.

[![CI](https://github.com/vincenzo-afk/Developer-OS/actions/workflows/ci.yml/badge.svg)](https://github.com/vincenzo-afk/Developer-OS/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

![The default desktop with a terminal open](docs/desktop.png)

This is a web page, not an operating system. Commands are written in TypeScript and nothing you type is evaluated as code. `curl`, `wget`, `ping`, `dig` and the browser do send the address you enter over the network; the first two and the browser go through this site's server. It is not affiliated with Kali Linux or OffSec, and the shield logo is original artwork.

## What you can do

- **Terminal**: 89 commands with pipes, redirects, variables, scripts, `&&` and `||`, tab completion and history. Suggestions from history and syntax colours work like Kali's zsh, and `sudo su` gives a root prompt. Edit files with `nano`, watch windows with `top` and close them with `kill`.
- **Files, Projects and Text Editor**: browse, search and pin all public repositories. Create, rename and edit files in the home folder, and restore deleted ones from the Trash. Changes stay in your browser, and `reset-home` undoes them.
- **Task Manager and power menu**: every open window is a process. Lock, log out, restart to a boot menu, or shut down. The panel has network, volume, battery, notification and calendar menus.
- **Mission Control, Toolchain, Achievements, Profile**: current builds, research, skills and hackathon entries, taken from the GitHub profile.
- **Browser**: search the web and open any public site. Sites that refuse to be framed are shown as readable text.
- **GitHub Monitor**: live figures, with a dated snapshot when GitHub is unreachable or rate-limited.
- **Assistant and Contact**: ask questions with cited sources, or send a message.
- **Weather and Calculator**: weather asks for your location only when you request it.

Windows drag, resize, snap to edges and move between workspaces. On phones, each app fills the screen.

### Shortcuts

| Keys                                                         | Action                                  |
| ------------------------------------------------------------ | --------------------------------------- |
| <kbd>Ctrl</kbd>/<kbd>Cmd</kbd> + <kbd>K</kbd>                | Open the applications menu and search   |
| <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>T</kbd>              | New terminal                            |
| <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>←</kbd>/<kbd>→</kbd> | Switch workspace                        |
| <kbd>Alt</kbd> + <kbd>`</kbd>                                | Cycle windows                           |
| <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>L</kbd>              | Lock the screen                         |
| <kbd>Ctrl</kbd> + <kbd>P</kbd> in a terminal                 | Switch between one and two-line prompts |

Link straight to an app with `?app=`, for example `/?app=projects`.

## Customise it

![The Settings app showing the nine presets](docs/settings.png)

There are 43 settings, saved in your browser:

- **9 themes**: Kali Dark, Kali Light, Kali Purple, BackTrack, Phosphor, Nord, Dracula, Gruvbox and Undercover, each with any accent colour.
- **8 generated wallpapers**, or your own image or video.
- **Panel**: position, height, opacity, auto-hide, launchers, workspace switcher and clock.
- **Windows**: button style and side, title alignment, menu bars, corner radius, opacity, blur, shadow and snapping.
- **Terminal**: colour scheme, font, size, opacity, prompt and cursor.
- **Effects**: animation speed, scanlines, boot sequence and sounds.

Presets change everything at once. The terminal can do the same, and Settings can export or import the result as JSON:

```console
$ preset phosphor
$ config set panelPosition bottom
$ config set accent #ff5577
$ config list
```

![The Phosphor preset with digital rain](docs/phosphor.png)

## Run it locally

You need Node.js 22 or newer and pnpm 10.

```bash
git clone https://github.com/vincenzo-afk/Developer-OS.git
cd Developer-OS
pnpm install
pnpm dev
```

| Command                        | What it does                            |
| ------------------------------ | --------------------------------------- |
| `pnpm dev`                     | Start the app and API with hot reload   |
| `pnpm check`                   | Type-check                              |
| `pnpm test`                    | Run the unit tests                      |
| `pnpm build` then `pnpm start` | Build and serve the production version  |
| `pnpm smoke`                   | Drive a running build in a real browser |
| `pnpm sync:profile`            | Refresh the portfolio data from GitHub  |

The desktop works without any configuration. Optional features need the environment variables listed in [VERCEL_DEPLOYMENT.md](VERCEL_DEPLOYMENT.md).

## Where the content comes from

`pnpm sync:profile` reads the public repositories and the JSON files in the [`vincenzo-afk` profile repository](https://github.com/vincenzo-afk/vincenzo-afk), checks each demo link, and writes `client/src/data/snapshot.generated.ts`. Demos that answer with a client error are dropped.

Facts GitHub does not hold, such as categories, social links and education, are in `client/src/data/portfolio.ts`. The interface, the terminal's files and the assistant all read this one record.

## Code map

```text
client/src/
  apps/       One file per application
  desktop/    Window frames, panel, menu, wallpaper, app registry
  data/       Portfolio record and generated GitHub snapshot
  lib/        Config schema, window manager, shell, filesystem
  styles/     Plain CSS driven by theme variables
server/       Express and tRPC API: assistant, contact, page reader
api/          Vercel function entry points
scripts/      Profile sync and browser smoke test
```

Built with React 19, TypeScript, Vite, Express, tRPC and Vitest.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for how to add an app, theme, setting or command. Report vulnerabilities privately, as described in [SECURITY.md](SECURITY.md).

[MIT](LICENSE) © 2026 Bharani Kumar S
