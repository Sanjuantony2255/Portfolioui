# Sanju Antony — Portfolio

Static portfolio site (HTML, CSS, JavaScript) in three looks: light, dark and 3D. No build step is needed to deploy it.

- `index.html` — light theme (home page)
- `night-mode/index.html` — dark theme
- `3d/index.html` — 3D mode, built with [Three.js](https://threejs.org/)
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

# sanjuantony
