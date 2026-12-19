# Sanju Antony — Portfolio

Static portfolio site (HTML, CSS, JavaScript) in four looks: light, dark, 3D and Drive. No build step is needed to deploy it.

- `index.html` — light theme (home page)
- `night-mode/index.html` — dark theme
- `3d/index.html` — 3D mode, built with [Three.js](https://threejs.org/)
- `drive/index.html` — Drive mode: a Three.js Defender-style 4x4 drives along a night road and stops at every part of the profile
- `support.html`, `night-mode/support.html`, `3d/support.html` — Buy Me a Coffee support page with a "Back to Portfolio" button

## Deploy on GitHub Pages

1. Push this folder to a GitHub repository (the files must sit at the repository root).
2. In the repository: **Settings → Pages → Build and deployment**, choose **Deploy from a branch**, branch `main`, folder `/ (root)`.
3. The site appears at `https://<username>.github.io/<repository>/`.

All links are relative, so the site works from any repository name or custom domain. The empty `.nojekyll` file tells GitHub Pages to serve the files as they are.

## Run locally

Open `index.html` in a browser, or serve the folder with any static server, for example `npx serve .`.

## Images

Photos and certificates are served as WebP (`*.webp`, with `-800.webp` versions for phones). The original PNG/JPG files are kept next to them as backups.
## 3D mode

The 3D page draws a shape-shifting crystal, a star field that drifts as you scroll, and a skills globe you can drag. It uses only the shared images in `assets/images`.

- `3d/src/scene.js` — the Three.js source
- `3d/assets/js/scene.min.js` — the bundled copy the page loads
- `3d/assets/js/main.js` — menu, filters, typing effect, certificate viewer

After editing `3d/src/scene.js`, rebuild the bundle from the repository root:

```
npm install three esbuild
npx esbuild 3d/src/scene.js --bundle --minify --format=iife --target=es2020 --outfile=3d/assets/js/scene.min.js
```

Visitors who prefer reduced motion get a still scene, and browsers without WebGL get a CSS version of the page.

## Drive mode

The Drive page turns the profile into a road trip. Scrolling is the throttle: a Defender-style 4x4 (boxy body, roof rack, snorkel, rear spare wheel, round headlights) drives along a winding night road and parks at a billboard for each stop (Start, About, Experience, Skills, Education, Projects, Certificates, Contact) while that stop's card shows the details. Scroll back and it reverses.

- **Auto tour** drives to every stop on its own; **Next stop**, the trip-meter markers and in-page links drive to one stop.
- **Horn** (H key, or tap the car) and **headlights** (L key) are on the dashboard; N drives to the next stop.
- On phones the car stays in the top half of the screen and the cards rise from below; the trip meter and dashboard become bars.
- Everything (road, car, trees, billboards, sky) is drawn in code, so there are no model files to load.

Files:

- `drive/src/drive.js` — the Three.js source (scene, car, scroll-to-drive logic, dashboard)
- `drive/assets/js/drive.min.js` — the bundled copy the page loads
- `drive/assets/css/style.css` — layout for desktop, tablet and phone

After editing `drive/src/drive.js`, rebuild the bundle from the repository root:

```
npm install three esbuild
npx esbuild drive/src/drive.js --bundle --minify --format=iife --target=es2020 --outfile=drive/assets/js/drive.min.js
```

Browsers without WebGL still get every card as a normal scrolling page.

# sanjuantony
