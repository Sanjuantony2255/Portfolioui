# Sanju Antony — Portfolio

Static portfolio site (HTML, CSS, JavaScript) in five looks: light, dark, 3D, Drive and World. No build step is needed to deploy it.

- `index.html` — light theme (home page)
- `night-mode/index.html` — dark theme
- `3d/index.html` — 3D mode, built with [Three.js](https://threejs.org/)
- `drive/index.html` — Drive mode: a Three.js 2025 Defender OCTA drives along a night road and stops at every part of the profile
- `world/index.html` — World mode: drive an auto-rickshaw freely around an island, with physics
- `support.html`, `night-mode/support.html`, `3d/support.html` — Buy Me a Coffee support page with a "Back to Portfolio" button

## Deploy on GitHub Pages

1. Push this folder to a GitHub repository (the files must sit at the repository root).
2. In the repository: **Settings → Pages → Build and deployment**, choose **Deploy from a branch**, branch `main`, folder `/ (root)`.
3. The site appears at `https://<username>.github.io/<repository>/`.

All links are relative, so the site works from any repository name or custom domain. The empty `.nojekyll` file tells GitHub Pages to serve the files as they are.

GitHub Pages runs on Linux, where file names are case-sensitive: `Logo.PNG` and `logo.png` are different files there, even though Windows and macOS treat them as one. Two workflows run on every push to `main`:

- **Check site** (`.github/workflows/check-site.yml`) rebuilds the 3D, Drive and World bundles and fails if a committed bundle is older than its source. It also fails if any page or stylesheet links to a local file that does not exist with the exact same letter case.
- **Build Android APK (Flutter)** (`.github/workflows/build-apk.yml`) builds the Android app and attaches `sanju-antony-portfolio.apk` to the run (Actions → the run → Artifacts).

## Android app (Flutter)

`flutter_app/` is a small Flutter app that shows the website full-screen in a WebView, laid out exactly like the phone view of the site:

- The site is bundled inside the APK and served from the app's own `127.0.0.1` server, so all five modes (light, dark, 3D, Drive, World) work, including WebGL. Fonts and icons still load from their CDNs, so the app needs internet for those.
- Other websites, email and phone links open in the phone's own apps. The resume PDFs open in the phone's PDF viewer.
- The Android back button goes back through the site's pages, then closes the app. The page stays clear of the status bar, notch and gesture bar.

Only `flutter_app/lib`, `pubspec.yaml` and `analysis_options.yaml` are in the repository. The workflow runs `flutter create` to make the Android project, then `node tools/prepare-flutter-app.mjs`. That script copies the site into the app, leaving out images and PDFs no page uses (about 12 MB instead of 77 MB), and sets the app name, permissions and a dark launch screen. The script's header shows how to build on your own computer.

The APK is a release build signed with a debug key made fresh on each run. Android therefore will not install a newer APK over an older one: uninstall the old app first.

Run the same link check locally before pushing:

```
node tools/check-site.mjs
```

## Build tools (only for editing the 3D, Drive or World source)

The pages load committed bundles, so nothing has to be built to deploy. After editing `3d/src/scene.js`, `drive/src/drive.js` or `world/src/world.js`, rebuild from the repository root and commit the updated `.min.js` file:

```
npm install
npm run build
```

`npm run build:3d`, `npm run build:drive` and `npm run build:world` rebuild one bundle; `npm run check` runs the link check. `package.json` pins the exact Three.js, cannon-es and esbuild versions, so a local build matches the one the workflow makes. `.gitattributes` keeps LF line endings on every system for the same reason.

## Run locally

Open `index.html` in a browser, or serve the folder with any static server, for example `npx serve .`.

## Images

Photos and certificates are served as WebP (`*.webp`, with `-800.webp` versions for phones). The original PNG/JPG files are kept next to them as backups.

## 3D mode

The 3D page draws a shape-shifting crystal, a star field that drifts as you scroll, and a skills globe you can drag. It uses only the shared images in `assets/images`.

- `3d/src/scene.js` — the Three.js source
- `3d/assets/js/scene.min.js` — the bundled copy the page loads
- `3d/assets/js/main.js` — menu, filters, typing effect, certificate viewer

After editing `3d/src/scene.js`, rebuild the bundle with `npm run build:3d` (see [Build tools](#build-tools-only-for-editing-the-3d-drive-or-world-source)).

Visitors who prefer reduced motion get a still scene, and browsers without WebGL get a CSS version of the page.

## Drive mode

The Drive page turns the profile into a road trip. Scrolling is the throttle: a 2025 Defender OCTA (pale sage metallic paint, white contrast roof, chopped-carbon accents, wide graphite arches, 33-inch tires, quad satin-black exhausts, Matrix LED headlights, OCTA diamond badges, rear spare cover, working turn indicators) drives along a winding night road and parks at a billboard for each stop (Start, About, Experience, Skills, Education, Projects, Certificates, Contact) while that stop's card shows the details. Scroll back and it reverses.

- **Arrow controls** (keyboard Arrow keys or the on-screen arrow pad) accelerate forward, reverse, and steer left/right between lanes alongside scrolling.
- **Indicators** ON/OFF button (I key) blinks all amber corner/mirror/rear indicators; steering left/right also blinks that side automatically.
- **Auto tour** drives to every stop on its own; **Next stop**, the trip-meter markers and in-page links drive to one stop.
- **Horn** (H key, or tap the car) and **headlights** (L key) are on the dashboard; N drives to the next stop.
- **Drive inside car** (V key, or the gauge button) switches to the driver's seat of the right-hand-drive cockpit: steering wheel, digital cluster, leather dash, door cards and a clear windscreen view. The camera moves with the body as the suspension pitches and rolls.
- **Mirrors show what is really behind the car.** Inside the car only the rear mirror is shown: a ClearSight camera mirror, as on the real Defender, because the spare wheel blocks the rear glass. On screens too narrow to show it in the windscreen, the same live view appears at the top centre of the screen. The two wing mirrors, with real reflections, are visible from outside.
- Roadside trees, billboards and buildings that would stand between the camera and the car are hidden until the camera has passed them, so the car stays in view on any screen shape.
- On phones the car stays in the top half of the screen and the cards rise from below; the trip meter and dashboard become bars.
- Everything (road, car, trees, billboards, sky) is drawn in code, so there are no model files to load.

Files:

- `drive/src/drive.js` — the Three.js source (scene, car, scroll-to-drive logic, dashboard)
- `drive/assets/js/drive.min.js` — the bundled copy the page loads
- `drive/assets/css/style.css` — layout for desktop, tablet and phone

After editing `drive/src/drive.js`, rebuild the bundle with `npm run build:drive` (see [Build tools](#build-tools-only-for-editing-the-3d-drive-or-world-source)).

Browsers without WebGL still get every card as a normal scrolling page.

## World mode

The World page is a free-roam island. An auto-rickshaw with real physics ([cannon-es](https://github.com/pmndrs/cannon-es)) drives anywhere on it, and stopping on a dashed circle opens that part of the profile.

- **Drive** with WASD or the arrow keys, Shift to boost, Space to brake, Enter to open, or hold the on-screen arrows. On phones the left and right arrows sit under one thumb, up and down (plus boost and brake) under the other.
- **Places** jumps straight to any area, so nobody has to drive to reach the content. `world/index.html#projects` (or `#about`, `#experience`, `#education`, `#skills`, `#certificates`, `#playground`, `#contact`) starts there.
- **Things to do:** crash into the name, knock down the skill crates, bowl, jump the ramp, score a goal, and find all 20 bugs.
- **Rickshaw buttons:** Lights on/off (L; they also come on with night), Indicator on/off (I; steering blinks that side by itself), Horn (H) and Inside (V), the camera in the driver's seat with a working meter.
- **Other keys:** N night, C follow camera, M sound, R back on the wheels. Drag to turn the camera (or to look around inside), scroll or pinch to zoom.

Files:

- `world/index.html` — the page, and the only copy of its text. Signs, crates and panels are built from the `#profile` part, so editing a project there updates the island too (up to 20 projects and 15 certificates fit the layout).
- `world/src/world.js` — the source (scene, physics, controls)
- `world/assets/js/world.min.js` — the bundled copy the page loads; rebuild with `npm run build:world`
- `world/assets/fonts` — Baloo Chettan 2, under the SIL Open Font License

Browsers without WebGL get the profile as a normal page. Opened straight from disk (`file://`), the island works but signs show titles without pictures, because browsers block reading local images; use a local server to see them.

# sanjuantony
