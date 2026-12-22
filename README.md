# ProTimer: stage timer and speaker countdown for live events, OBS and Stream Deck

<p align="center">
  <img src="docs/icon.png" width="112" alt="ProTimer stage timer icon">
</p>

**ProTimer is a stage timer app for Windows and Mac. Run up to three countdown timers, stopwatches or clocks and send them to a speaker confidence monitor, a projector, a venue screen or a transparent OBS overlay. Control the show from one window, a Stream Deck XL, Bitfocus Companion, OSC or your phone. It runs locally on your network, with no account and no subscription.**

[Anleitung auf Deutsch – Bühnentimer und OBS-Countdown einrichten](https://srdjankotarlic.github.io/protimer/de/)

By **[Srdjan Kotarlic](https://github.com/srdjankotarlic)**, independent developer of live-production tools.

Built for conference operators, church media teams, theatre and event crews, webinar hosts and livestream producers who need speakers to finish on time.

Windows 10/11 x64 · Apple Silicon Mac · Stream Deck XL integration included · No subscription · No watermark · Source code under the MIT License

## Free download

**[Windows · Setup](https://github.com/srdjankotarlic/protimer/releases/download/v2.8.2/ProTimer-Setup-2.8.2.exe)** · **[Mac · DMG](https://github.com/srdjankotarlic/protimer/releases/download/v2.8.2/ProTimer-2.8.2-arm64.dmg)** · [Windows portable](https://github.com/srdjankotarlic/protimer/releases/download/v2.8.2/ProTimer-2.8.2-portable.exe)

No payment or account needed. Also on [itch.io](https://srdjankotarlic.itch.io/protimer?utm_source=github&utm_medium=referral&utm_campaign=protimer&utm_content=readme) and [Gumroad](https://kotagimna.gumroad.com/l/protimer).

<p align="center"><a href="https://srdjankotarlic.github.io/protimer/watch/"><img src="docs/live-panel.jpg" width="620" alt="Watch the 54-second ProTimer walkthrough · Run a panel, add time and send a speaker cue"><br><strong>▶ Watch the 54-second ProTimer walkthrough · Run a panel, add time and send a speaker cue</strong></a></p>

<p align="center">
  <a href="https://github.com/srdjankotarlic/protimer/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/srdjankotarlic/protimer/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://srdjankotarlic.github.io/protimer/#download"><img alt="Latest release" src="https://img.shields.io/badge/stable-2.8.2-228b3c"></a>
  <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/license-MIT-2f81f7"></a>
  <img alt="macOS Apple Silicon" src="https://img.shields.io/badge/macOS-Apple%20Silicon-111827">
  <img alt="Windows x64" src="https://img.shields.io/badge/Windows-x64-2563eb">
</p>

<p align="center">
  <a href="README.sr.md"><strong>Srpski</strong></a>
  ·
  <a href="https://srdjankotarlic.github.io/protimer/"><strong>Product page</strong></a>
  ·
  <a href="#download-and-install"><strong>Download</strong></a>
  ·
  <a href="#quick-start-60-seconds"><strong>Quick start</strong></a>
  ·
  <a href="#frequently-asked-questions"><strong>FAQ</strong></a>
  ·
  <a href="SUPPORT.md"><strong>Support</strong></a>
  ·
  <a href="https://github.com/srdjankotarlic/protimer/discussions"><strong>Community</strong></a>
  ·
  <a href="https://srdjankotarlic.github.io/protimer/press/"><strong>Press kit</strong></a>
  ·
  <a href="CHANGELOG.md"><strong>Changelog</strong></a>
</p>

![ProTimer Control for live events, OBS, phones and rundowns](docs/screenshot-control.png)

## Built for the person running the show

- **Give each screen the right timer.** Run up to three countdowns, stopwatches or clocks. Send a single timer or any combination to each connected display.
- **Handle schedule changes while you're live.** Follow the rundown, add time when a speaker needs it and prepare the next countdown while the current one runs.
- **Work with your production setup.** Add an OBS browser overlay, put a countdown on a confidence monitor, or control the show with the included Stream Deck XL profile.

## A stage timer for every kind of live event

- **Conference speaker timer:** show each presenter a large countdown on a confidence monitor, add or remove minutes while they talk, and send a "Wrap up" message without leaving the control window.
- **Church service countdown:** run a pre-service countdown on the projector, time each part of the service from a rundown, and key the timer over video on your ATEM or Roland switcher.
- **OBS countdown overlay:** add the timer to OBS as a transparent Browser Source for livestreams, webinars and recordings. The controls stay off-canvas.
- **Theatre, awards and corporate shows:** follow the run of show with NOW and NEXT, auto-advance between cues and see whether you will finish early or late.
- **Stream Deck stage timer:** start, pause and correct timers from a Stream Deck XL with the included native Elgato plugin and profile, or from Bitfocus Companion.

## A note from Srdjan

I started ProTimer as an open-source side project and offered the installers as free downloads. As more people started using it, keeping it running well took more of my own time. There's testing on Windows and Mac, investigating bug reports, and working out how new features fit into real shows.

**The Windows and Mac installers are free again.** I want more crews to try ProTimer at their own shows and tell me what to improve. Thanks to everyone who bought it, tried the early versions, reported bugs or sent ideas. If ProTimer helps you, please [share your feedback](https://github.com/srdjankotarlic/protimer/discussions) or star this repository. The source remains available under the [MIT License](LICENSE).

## Download and install

1. **GitHub:** [Windows Setup](https://github.com/srdjankotarlic/protimer/releases/download/v2.8.2/ProTimer-Setup-2.8.2.exe) or [Mac DMG](https://github.com/srdjankotarlic/protimer/releases/download/v2.8.2/ProTimer-2.8.2-arm64.dmg). All files are on the [latest release](https://github.com/srdjankotarlic/protimer/releases/latest).
2. **[itch.io](https://srdjankotarlic.itch.io/protimer?utm_source=github&utm_medium=referral&utm_campaign=protimer&utm_content=install)**
3. [Gumroad](https://kotagimna.gumroad.com/l/protimer)

Choose the Windows Setup `.exe` or the Apple Silicon Mac `.dmg`.

**Already paid?** Your earlier purchase links still work, and you can use the free downloads above. For GitHub Sponsors, sign in with the personal GitHub account you used to pay. Accept the original invitation, then open [ProTimer downloads](https://github.com/protimer-downloads/protimer-installers) or [downloads for earlier purchases](https://github.com/protimer-downloads/installers). If you get a 404, check the [access instructions](https://srdjankotarlic.github.io/protimer/#previous-purchase).

**Already running ProTimer?** In version 2.7 or newer, choose **Check for updates** in Control. With an older version, run the new Windows Setup in the existing installation folder or replace the Mac app from the DMG.

> **Download one recommended installer for your computer.** GitHub's automatic `Source code` ZIP and TAR.GZ files are for developers and will not install ProTimer.

| Your computer | Official installer options | Install |
|---|---|---|
| Apple Silicon Mac (M1 or newer) | **[macOS DMG](https://github.com/srdjankotarlic/protimer/releases/download/v2.8.2/ProTimer-2.8.2-arm64.dmg)** | Open the DMG and drag **ProTimer** to Applications. |
| Windows 10/11 x64 | **[Windows Setup](https://github.com/srdjankotarlic/protimer/releases/download/v2.8.2/ProTimer-Setup-2.8.2.exe)** | Run Setup and follow the installer. |

Both installers include the native Elgato plugin and an editable **XL Full 32 profile**. Install from **Control → Stream Deck** with Elgato Stream Deck 7.6 or newer. [Stream Deck setup](docs/STREAM-DECK.md).

Compare the checksum for the installer you downloaded with the matching entry in [SHA256SUMS.txt](https://github.com/srdjankotarlic/protimer/releases/download/v2.8.2/ProTimer-2.8.2-SHA256SUMS.txt). [ProTimer 2.8.2 installation and verification](https://srdjankotarlic.github.io/protimer/#verify).

<details>
<summary><strong>First-launch security warning</strong></summary>

The current downloads are not Apple-notarized or Windows Authenticode-signed.

Download ProTimer only from the links above. Check the file and its checksum before running it. If you are unsure about a warning, [contact support](SUPPORT.md).

</details>

## Showing slides too?

- **[StageDeck](https://srdjankotarlic.github.io/stagedeck/?utm_source=protimer&utm_medium=referral&utm_campaign=stagedeck&utm_content=readme)** cues PowerPoint and PDF presentations and gives the speaker a separate view. Free for up to three presentations per event.
- **[PPTBridge SK](https://srdjankotarlic.github.io/pptbridge-sk-obs/?utm_source=protimer&utm_medium=referral&utm_campaign=pptbridge&utm_content=readme)** puts PowerPoint and PDF slides in OBS while speaker notes stay on another screen.

## New in ProTimer 2.8.2

- **Synchronized seconds.** Countdown, stopwatch and clock digits change on the same second across audience displays, even when started at different times.
- **BLACKOUT preview.** Control now shows the selected blackout mode, preserving your background color or transparency in “Hide content · keep background.”
- **Three independent timers.** Enable Timer 3 in Control. Each timer can show a countdown, stopwatch or clock. Choose any single timer, pair or all three per display.
- **Check for updates.** Open the check at the bottom of Control, download the verified package, then choose when to open it. Upgrading from an older version? Run the new Windows Setup in the same folder, replace the Mac app from the DMG, or replace the portable EXE. [Upgrade steps](docs/RELEASE-NOTES-2.8.2.md)

- **Cleaner Control window.** Expand output, appearance and sharing settings when needed. Press **M** to open the message field.
- **Rundown fixes.** Auto-advance follows the edited order, and the planned schedule remains anchored across midnight.

- **Independent display routing.** Choose any enabled timer or combination for each connected display. Open one output or send all assignments from Control.
- **Digits over your video.** Choose a luma or chroma background on your switcher output. [Multi-display and Roland / ATEM guide](docs/MULTI-DISPLAY-KEYING.md).
- **Easier Stream Deck XL setup.** Install the bundled plugin from Control, confirm in Elgato and wait for automatic connection before activating your profile.
- **Ten digit fonts.** Change the live display from **Appearance and warnings → Digit font**. Includes the classic default, Pixel and Cyber.

<details>
<summary><strong>Earlier releases and retained features</strong></summary>

### Stream Deck and timer features retained

- **Native Stream Deck control:** install the bundled plugin from **Control → Stream Deck**, pair and manually activate the XL profile. Each executable key has one function and one tap. No automatic profile takeover.
- **LIVE speaker corrections:** the second row is dedicated to Timer 1: **−10m / +10m / −5m / +5m / −1m / +1m**. The countdown keeps running; SET and Timer 2 are unchanged. Customize any key in Control or Elgato.
- **Separate ACTIVE and SET:** prepare a preset or enter HH:MM:SS without interrupting the speaker. **LOAD READY** loads without playing; **START SET** loads and starts. PAUSE and PLAY ACTIVE control the already loaded time.
- **Real output commands:** LIVE T1, LIVE T1 + T2 and LIVE T2 use the displays and presentation mode chosen in Control. Separate BLACK ON/OFF keys hide and restore the picture without stopping the timer.
- **Independent zero alerts:** choose flashing red, a natural synthesized bell and negative overtime separately for each timer. Turn any of these off; red overtime can remain steady.
- **Output-quality diagnostics:** check output dimensions and digit clipping, with per-screen pixel-density handling. The app check cannot certify a downstream switcher or TV signal.

### Stream Deck setup on another computer

Install the same recommended ProTimer download, then **Control → Stream Deck → Install plugin & connect**. Confirm Elgato's installation, wait for connection, select XL and **Activate ProTimer profile**. The plugin/profile comes with ProTimer; no development tools are needed. A separate [Stream Deck plugin file](https://github.com/srdjankotarlic/protimer/releases/download/v2.8.2/com.srdjankotarlic.protimer.streamDeckPlugin) is also available. [English guide](docs/STREAM-DECK.md) · [Srpski](docs/STREAM-DECK.sr.md).

Customized layouts and existing settings are preserved. Only untouched starter layouts receive the new T1 LIVE row automatically. To opt in on a customized board, use **Edit layout → Restore defaults → Apply**, or configure individual keys deliberately.

### From ProTimer 2.4

- **Two timers, two screens:** send Timer 1 to one connected display and Timer 2 to another, from the same Control window.
- **Independent outputs:** open, close, resize and fullscreen each window separately without restarting either countdown.
- **Keep your current setup:** the combined left/right or top/bottom view, rundown, phone control, OBS, QR and all existing settings remain available. No output opens automatically at startup.

[Two-display setup guide →](docs/SEPARATE-OUTPUTS.md)

### From ProTimer 2.3

- **A calmer, clearer Control:** refined typography, dark native controls and higher-contrast buttons, with the familiar two-column layout and all existing settings retained.
- **Safer rundown operation:** select without interrupting the live timer; load, run, edit, duplicate, reorder and undo deletion. Start/Pause/Resume, Previous/Next and schedule controls stay together.
- **Clearer connection roles:** private phone control, view-only Timer/OBS and Backstage links have separate sections, labeled QR codes and explicit copy/error feedback.

[Rundown and connection controls →](docs/CONTROL-PANELS.md)

### Still included

- **2.2.1 · Control-only startup:** launching ProTimer opens only Control. Choose a monitor and click **Send to screen** when you are ready; no audience window opens automatically.
- **Exact output size:** type the window width and height, or choose HD / Full HD. The frameless screen still moves and resizes with the mouse.
- **Precise digits:** scale and position the timer independently of its window, while the operator preview stays large and centred.
- **Two timers on one screen:** independent durations and transport controls, split left/right or top/bottom, with separate digit layouts.
- **Clearer phone control:** choose the right network address, check the local server, reconnect automatically and see invalid-link or command errors.
- **Safer online startup:** wait for a new tunnel hostname to become ready before its first lookup. Online sharing remains experimental; keep a local control path for shows.

The scrollable rundown, duration picker, Colors/Text, Grid, Thresholds, Message, audience QR and Backstage controls remain available.

See the complete [2.8.2 release notes](docs/RELEASE-NOTES-2.8.2.md).

[How to size the output, position digits, use two timers and connect a phone →](docs/OUTPUT-AND-PHONE-CONTROL.md)

</details>

## Quick start (60 seconds)

1. Install and open ProTimer — only **Control** opens, so you can prepare before showing anything on a desktop monitor.
2. Open **Duration**, set hours/minutes/seconds (or choose a quick preset), then press **START** or `Space`.
3. Select a monitor and click **Send to screen** when ready. Then drag/resize the frameless Screen window or use fullscreen from Control.
4. To let people follow on phones, open the network panel, select the view-only Timer or Backstage **QR**, then choose **Show QR to audience**.

![ProTimer stage screen counting down with warning colors and NOW / NEXT](docs/demo.gif)

## What ProTimer does

- **Countdown, stopwatch and clock** with warning colors, overtime and an exact end-time mode.
- **Dedicated stage output** for a projector, second display or confidence monitor.
- **Transparent OBS browser-source timer** for livestream and recording overlays.
- **Phone remote and QR access** over the local production network, including an audience QR on the stage output.
- **Simple event rundown** with NOW, NEXT, planned times and over/under status.
- **Backstage view** for crew, green room, stage manager or lobby display.
- **Native Stream Deck plugin and editable XL profile**, with Companion, HTTP and OSC still available.
- **Excel/Sheets rundown paste**, speaker messages, grid placement and a compact output option.
- **English and Serbian interface**, no account, no subscription and no watermark.

ProTimer is designed for small and medium live events that need reliable speaker timing without a complex show-control system.

The **control window** keeps timer transport, display output, rundown and network links in one place:

![ProTimer control window](docs/screenshot-control.png)

The **Backstage view** shows NOW, NEXT, the schedule and over/under status on any browser:

![ProTimer backstage view](docs/screenshot-backstage.png)

## Setup guides and templates

- [Stage timer for Mac and Windows](https://srdjankotarlic.github.io/protimer/free-stage-timer/)
- [OBS stage timer and transparent countdown overlay](https://srdjankotarlic.github.io/protimer/obs-stage-timer/)
- [Hide the countdown in OBS without covering the camera](https://srdjankotarlic.github.io/protimer/guides/hide-obs-timer-without-black-screen.html)
- [Bitfocus Companion stage timer for Stream Deck](https://srdjankotarlic.github.io/protimer/companion-stage-timer/)
- [Add an OBS countdown timer with a phone remote](https://srdjankotarlic.github.io/protimer/guides/obs-countdown-timer-phone-remote.html)
- [Set up a stage timer for conference speakers](https://srdjankotarlic.github.io/protimer/guides/conference-stage-timer-setup.html)
- Print a one-minute rehearsal for the operator and speaker. [Stage check (English, US Letter)](https://srdjankotarlic.github.io/protimer/crew/stage-check-en.pdf) · [Bühnencheck (Deutsch, A4)](https://srdjankotarlic.github.io/protimer/crew/buehnencheck-de.pdf)
- [Control ProTimer with Bitfocus Companion and Stream Deck](https://srdjankotarlic.github.io/protimer/guides/bitfocus-companion-stage-timer.html)
- [Configure warning colors, overtime, and speaker messages](https://srdjankotarlic.github.io/protimer/guides/warning-colors-overtime-speaker-messages.html)
- [Sample conference rundown CSV](templates/conference-rundown.csv) and [OBS Browser Source checklist](templates/OBS-BROWSER-SOURCE-CHECKLIST.md)

<details>
<summary><strong>📖 Open the full operator guide</strong> — display, OBS, phones, rundown, automation and shortcuts</summary>

<a id="how-to-use"></a>

## How to use

### Timer modes
- **Countdown** — the main mode. Open **Duration** and set `HH:MM:SS`, use the `+`/`−` controls, or choose a minute preset.
- **Stopwatch** — counts up from zero.
- **Clock** — shows the current time of day.
- **"End at"** — enter a time (e.g. 20:30) and it counts down to that moment.

### Send to any screen
The desktop output is always a clean frameless window: drag anywhere on it to move it and drag its edges or corners to resize it. At the top of **Control**, pick a monitor and click **Send to screen**, or use the fullscreen button / `F`. Fullscreen is deliberately controlled only from **Control**, so accidental clicks on the audience screen cannot change it.

### 📺 OBS / NDI / streaming
In **Connect & share → Timer · audience / OBS**, choose **Copy link** for the view-only output. Keep the private phone control link off the stream.
1. In OBS, add a **Browser Source** and paste that URL.
2. Move the Browser Source above your camera. In ProTimer, open **Appearance and warnings** and enable **Transparent background (OBS)**.
3. For **NDI**: run that browser source through OBS and enable OBS NDI output (DistroAV plugin).

Open the same URL on any computer/TV on the network as a confidence monitor.

### 📱 Phone remote
The same panel has a **Remote** URL (`…:7878/remote`). Open it in your phone's browser (same Wi-Fi). You get big buttons: Start/Pause, Reset, ±time, GO next, blackout, quick durations, and messages to the speaker. *(The main ProTimer must stay open on the computer.)*

Choose the correct network adapter and use **Check local address** before scanning the Remote QR. Allow local-network access in macOS privacy settings / the Windows firewall. Guest Wi-Fi can isolate devices even when they share the same network name. Scan a fresh QR after restarting ProTimer; never give the private control link to the audience. [Connection and dual-timer guide](docs/OUTPUT-AND-PHONE-CONTROL.md#phone-control-before-a-show).

### 🎛️ Stream Deck / Companion / HTTP API
Every command is a simple **HTTP GET** — the network panel shows a ready-made **API** URL (with your session token) to copy:

```
http://<ip>:7878/cmd?type=start&t=<token>
```

Available `type` values: `start` (toggles start/pause), `reset`, `go` (next cue), `blackout`, `adjust&value=<seconds>` (e.g. `-60`), `setDuration&value=<ms>`, `mode&value=countdown|countup|clock`, `message&value=<text>`, `clearMessage`, `text&value=<text>`, `clearText`.

**Stream Deck via [Bitfocus Companion](https://bitfocus.io/companion):** two options:
1. **Dedicated module** — [download the packaged ProTimer module](https://github.com/srdjankotarlic/companion-module-protimer/releases/download/v1.1.0/protimer-1.1.0.tgz), then in Companion 4 open **Modules → Import module package** and select the `.tgz` file. It adds named actions, starter presets, live feedbacks (running = green, blackout = red), and a `$(protimer:time)` variable for the button face. The [official repository has been requested](https://github.com/bitfocus/companion-module-requests/issues/2110); catalogue submission remains pending.
2. **Zero-install** — add a **Generic HTTP** connection, create a button with an *HTTP GET* action, and paste the API URL (change `type` per button).

Works from `curl`, Keyboard Maestro, or any automation too. The token changes on every app launch (security), so re-copy the URL after restarting ProTimer.

### 🎚️ OSC (QLab / TouchOSC / Companion OSC)
ProTimer listens for OSC on **UDP port 7879**. Addresses mirror the HTTP API:

```
/protimer/start          /protimer/reset         /protimer/go
/protimer/blackout       /protimer/adjust 60     /protimer/setDuration 600000
/protimer/message "WRAP UP"                      /protimer/clearMessage
```

Arguments: int/float/string (first argument = `value`). OSC has no token — it's LAN-trusted like QLab/Ontime, so keep the machine on a network you control.

### 🎨 Colors & text
- **Colors**: pick the background and digit color. "Warning colors" turn yellow/red near the end (you can turn them off).
- **Transparent background**: removes the black fill for a clean OBS or desktop overlay. The desktop output remains frameless, movable and resizable with or without transparency.
- **On-screen text**: type a message (e.g. `BREAK`) — it sits above the time, or enable **"Text only"** to replace the time entirely.
- **Message to speaker**: a short line at the bottom of the screen, with an optional flash.

### 🗒️ Rundown
Build your run on the right: each item has a **name, duration, an optional note and a color**. The duration uses the same clear `HH:MM:SS` picker as the main timer. Set a planned show start and ProTimer fills in the clock times for every item. **START RUNDOWN** always starts the first item; **GO** (`N`) jumps to and starts the next one. Long rundowns keep every row at full readable height inside their own scrollable list. Optional auto-advance. The **Over / Under** badge shows whether you'll finish ahead or behind your planned end.

Turn on **"NOW / NEXT on screen"** to show the current and next item under the timer on the stage screen.

### 🔗 Share with others
Next to every link in the network panel there's a **QR** button. For the view-only Timer and Backstage links, choose **Show QR to audience** to place a large scannable code on the stage output; **Hide QR from screen** restores the timer. The control-only Remote URL can never be sent to the audience output. Need someone **off your network** (a remote client, another venue)? Click **Share online** and ProTimer creates a public, view-only `https://` link through a [Cloudflare Quick Tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/trycloudflare/). The public link is beta and has no uptime guarantee; for a live show, LAN + QR remains the dependable path.

The public viewer receives the timer and rundown state, including cue names and notes, and can open the `/backstage` path. Do not include sensitive notes when sharing online. The command token is not included in the public viewer link. Click **Stop sharing** when the remote viewer is finished.

### 🎭 Backstage view (crew & guests)
The network panel has a **Backstage** URL. Open it on any screen, laptop or phone and everyone sees the same picture: the **current item** with its live timer, **what's next**, the **full schedule** with clock times, and the **planned vs projected finish** with the over/under indicator. Ideal for a green room, a stage manager, or a lobby screen.

### 🌍 Language
Switch between **SR / EN** with the toggle next to the logo, top-left. The choice is remembered and also applies to the phone remote.

### ⌨️ Shortcuts
| Key | Action |
|---|---|
| `Space` | Start / pause |
| `R` | Reset |
| `N` | Next cue |
| `↑` / `↓` | ± 1 minute |
| `←` / `→` | ± 10 seconds |
| `B` | Blackout |
| `F` | Toggle fullscreen from Control |
| `M` | Message (Enter sends) |
| `C` | Clear message |

</details>

## Frequently asked questions

### How do I add a countdown timer to OBS?
In ProTimer, open **Connect & share → Timer · audience / OBS** and copy the view-only link. Add it to OBS as a **Browser Source** above the camera. Turn on **Transparent background (OBS)** in ProTimer. [OBS stage timer guide](https://srdjankotarlic.github.io/protimer/obs-stage-timer/).

### Can I show the timer on a confidence monitor or projector?
Yes. Choose a connected display in Control and click **Send to screen**. You can route a different timer to each display, for example Timer 1 to the speaker monitor and Timer 2 to the venue screen.

### Does ProTimer work offline?
Yes. The timer, outputs, phone remote and OBS overlay run on your local network. Internet is only needed for the optional public share link.

### Can I control the stage timer from a Stream Deck?
Yes. The installers include a native Elgato Stream Deck plugin and an editable Stream Deck XL profile. Bitfocus Companion, HTTP and OSC control are also available. [Stream Deck setup](docs/STREAM-DECK.md).

### Can speakers see a message from the operator?
Yes. Type a message such as "5 minutes left" or "Wrap up" in Control or on the phone remote, and it appears under the timer, with an optional flash.

### Which computers does it run on?
Windows 10/11 x64 and Apple Silicon Macs (M1 or newer). Any phone, tablet or computer on the same network can open the view-only timer, backstage schedule or remote control in a browser.

### Is ProTimer free?
Yes. The Windows and Mac installers are free, with no account, subscription or watermark. The source code is open under the MIT License.

---

## 🛠️ For developers (run from source)

You need [Node.js](https://nodejs.org) 24 LTS or newer.

```bash
git clone https://github.com/srdjankotarlic/protimer.git
cd protimer
npm install
npm start            # run the app

npm run smoke        # automated test (windows + network + remote)
npm run dist:mac     # build the macOS .dmg
npm run dist:win     # build the Windows installer + portable
```

Clean stack, almost no dependencies: **Electron** + plain HTML/CSS/JS + a Node `http` server. LAN viewers use SSE; public HTTPS viewers use reliable versioned long-polling because Cloudflare Quick Tunnels do not support SSE. Browser clocks synchronise to the ProTimer host, preventing phone-clock drift. `qrcode`, a bundled and verified official `cloudflared` binary and a `localtunnel` fallback provide the share features. All the logic lives in `controller.html` (control), `output.html` (screen/OBS), `backstage.html` (crew schedule), `remote.html` (phone), and `main.js` (windows + server).

### Native Stream Deck integration — included

**ProTimer 2.8.2 includes** the optional native Elgato SDK plugin, separate ACTIVE/SET preparations for both timers, an 8×4 editor inside Control and colorful live LCD buttons. The starter's second row provides T1 LIVE −/+10, −/+5 and −/+1 minute corrections. The timer remains independent of Stream Deck and Companion.

1. Install the recommended ProTimer app for your computer. The plugin is included.
2. Open **Control → Stream Deck → Install plugin & connect** and confirm in Elgato Stream Deck 7.6+.
3. When the device connects, choose your XL, select **ProTimer XL · Full 32** and click **Activate profile**. Confirm Elgato's first profile-install prompt. No need to place 32 actions manually. Configure individual ProTimer keys directly in Elgato or use the Control layout editor.

Daily use: select T1/T2 → choose a preset or enter SET → **START SET**. The second row corrects T1 LIVE by −/+10, −/+5 and −/+1 minute. Separate PAUSE, PLAY ACTIVE, LOAD READY and BLACK ON/OFF keys remove guesswork. LIVE T1 / T1+T2 / T2 use the output choices in Control. **Every native command is one tap**, including reset and replacing running time; use deliberately. ACTIVE and SET are read-only LCDs.

The plugin builds and packages with Elgato's official CLI. The native Full 32 profile is an unchanged real Elgato export. Standard 28 + 4 free remains a logical template: duplicate Full 32 in Elgato and remove its last-column actions to make those four keys genuinely free. Physical XL/Windows acceptance and clean-machine setup still need hardware testing. Installation, app focus and reconnect never automatically select a profile.

Guides: [English](docs/STREAM-DECK.md) · [Srpski](docs/STREAM-DECK.sr.md) · [SDK constraints](docs/STREAM-DECK-SDK.md) · [Stream Deck verification results](docs/STREAM-DECK-VERIFICATION-2.5.0.md) · [Historical editor screenshot](docs/STREAM-DECK-VERIFICATION.md).

```sh
npm run deck:build
npm run deck:test
npm run deck:package
npm run deck:validate
npm run smoke:deck
```

Use `--publish never` for local Electron builds. The desktop packaging includes the resulting `.streamDeckPlugin`; end users do not install Node or launch a server.

---

## 🗺️ Roadmap

Ideas on the list (feedback very welcome — open an issue to vote or suggest):

- [ ] Signed / notarized builds (no “unidentified developer” warning)
- [x] ~~Paste a rundown from Excel / Google Sheets~~ — done (tab-separated rows paste directly into the rundown card)
- [ ] Groups/blocks in the rundown (e.g. *Morning Sessions*, *Lunch*)
- [x] ~~HTTP control API~~ — done (works with Companion's Generic HTTP module + Stream Deck)
- [x] ~~Native OSC + dedicated Bitfocus Companion module~~ — done ([module repo](https://github.com/srdjankotarlic/companion-module-protimer); [official repository request #2110](https://github.com/bitfocus/companion-module-requests/issues/2110) open, catalogue submission pending)
- [ ] More languages
- [ ] Multiple independent timers

## ⚠️ Known limitations

Being honest about where it's at:

- **Unsigned builds.** macOS shows “unidentified developer” (right-click → Open) and Windows shows SmartScreen (More info → Run anyway) on first launch. Code signing is on the roadmap.
- **Network sharing needs the same Wi-Fi** — unless you use the optional **Share online** link, which is **beta**. It uses a Cloudflare Quick Tunnel (or a labelled fallback), passes viewer traffic through that provider and has no uptime guarantee. The public viewer can see timer/rundown data, including cue names and notes. For shows, LAN + QR is the dependable and private path.
- **Remote control is link-based.** Anyone with the exact `…/remote?t=…` link can control the timer — share it deliberately.
- **OSC has no authentication** (UDP, LAN-trusted — same model as QLab/Ontime). Anyone on your network can send OSC commands; use it on networks you control.
- **Single operator** — no real-time multi-user collaboration (see Ontime/StageTimer if you need that).
- **Builds:** macOS (Apple Silicon) and Windows (x64). No Intel-mac or Linux builds yet.

## 🤝 Contributing

Issues and pull requests are welcome — bug reports, feature ideas, translations, docs.

1. Open an [issue](https://github.com/srdjankotarlic/protimer/issues/new/choose) (there are templates for bugs and features).
2. For code: fork, `npm install`, make your change, run `npm run smoke`, open a PR.
3. Keep it simple — the whole point of ProTimer is that it stays small and obvious.

If you use ProTimer on a show, a ⭐ or a quick note about what worked (or didn't) genuinely helps.

[PPTBridge SK](https://github.com/srdjankotarlic/pptbridge-sk-obs) displays PDFs and PowerPoint decks in OBS with a separate presenter view.

[StageDeck](https://github.com/srdjankotarlic/stagedeck) switches presentations on a projector with optional Stream Deck XL control. Free supports three files per event and Pro supports 32.

---

## 👤 Author

**ProTimer** is created and maintained by **Srdjan Kotarlic** — built from real live-production needs.

- GitHub: [@srdjankotarlic](https://github.com/srdjankotarlic)
- LinkedIn: [Srdjan Kotarlic](https://www.linkedin.com/in/srdjan-kotarlic-82904012b/)

If it helps your show, a ⭐ on the repo means a lot. Issues and ideas are welcome.

## 📄 License

© 2026 Srdjan Kotarlic. Released under the [MIT License](LICENSE) — free to use, modify and share, with attribution. Bundled third-party components retain their own licenses; see [Third-party notices](licenses/THIRD_PARTY_NOTICES.md).
