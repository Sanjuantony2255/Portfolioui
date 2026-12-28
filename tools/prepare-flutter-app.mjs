#!/usr/bin/env node
/*
  Prepares the Flutter app in flutter_app/ for an Android build. The "Build Android APK"
  workflow runs it right after `flutter create`; to build on your own computer:

    cd flutter_app
    flutter create --platforms=android --org com.sanjuantony --project-name portfolio .
    cd ..
    node tools/prepare-flutter-app.mjs
    cd flutter_app
    flutter build apk --release

  What it does:
  1. Copies the website (index.html, support.html, assets, 3d, drive, world, water, night-mode; without
     the 3d/src, drive/src, world/src and water/src authoring sources) into flutter_app/assets/web. Images and PDFs that no
     page, stylesheet or script names are left out: they are originals and backups (such as the
     PNG/JPG copies of the .webp images) that the site never loads. The scripts name their images
     literally (only favicon-64.png and profile.webp), so a name search finds every file in use.
  2. Lists every copied folder in flutter_app/pubspec.yaml, because a Flutter asset folder entry
     does not include its subfolders.
  3. If flutter_app/android exists, sets the app name, the internet permission (the app serves
     the site from its own 127.0.0.1 server, and fonts and icons come from CDNs), plain HTTP for
     127.0.0.1 only, intents for opening links, email, phone and PDFs, and a dark launch screen.
*/
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(ROOT, 'flutter_app');
const WEB = path.join(APP, 'assets', 'web');
const SITE = ['index.html', 'support.html', 'assets', '3d', 'drive', 'world', 'water', 'night-mode'];
const SOURCE_DIRS = new Set(['src']);
const TEXT = /\.(html?|css|js|mjs|json|webmanifest|svg)$/i;
const MEDIA = /\.(png|jpe?g|gif|webp|avif|pdf)$/i;
const APP_NAME = 'Sanju Antony';
const BG = '#07060E';

const posix = (p) => p.split(path.sep).join('/');
const fail = (msg) => {
  console.error(`prepare-flutter-app: ${msg}`);
  process.exit(1);
};

/* ---- 1. Copy the site ---- */
const files = [];
function walk(rel) {
  const abs = path.join(ROOT, rel);
  if (!fs.existsSync(abs)) fail(`missing ${rel}`);
  const st = fs.statSync(abs);
  if (st.isDirectory()) {
    for (const name of fs.readdirSync(abs)) {
      if (name.startsWith('.')) continue;
      if (st.isDirectory() && SOURCE_DIRS.has(name)) continue;
      walk(path.join(rel, name));
    }
  } else {
    files.push(posix(rel));
  }
}
SITE.forEach(walk);

const allText = files
  .filter((f) => TEXT.test(f))
  .map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8'))
  .join('\n');
const named = (base) =>
  allText.includes(base) || allText.includes(encodeURI(base)) || allText.includes(base.replace(/ /g, '%20'));

const keep = [];
let skippedBytes = 0;
let skipped = 0;
for (const f of files) {
  const base = path.posix.basename(f);
  if (MEDIA.test(base) && !named(base)) {
    skipped++;
    skippedBytes += fs.statSync(path.join(ROOT, f)).size;
    continue;
  }
  keep.push(f);
}

fs.rmSync(WEB, { recursive: true, force: true });
let bytes = 0;
const dirs = new Set(['']);
for (const f of keep) {
  const to = path.join(WEB, f);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(path.join(ROOT, f), to);
  bytes += fs.statSync(to).size;
  dirs.add(path.posix.dirname(f) === '.' ? '' : path.posix.dirname(f));
}
const mb = (n) => (n / 1048576).toFixed(1);
console.log(`Bundled ${keep.length} site files (${mb(bytes)} MB) into flutter_app/assets/web`);
console.log(`Left out ${skipped} images and PDFs that no page uses (${mb(skippedBytes)} MB)`);

/* ---- 2. List every folder in pubspec.yaml ---- */
const pubspecPath = path.join(APP, 'pubspec.yaml');
const pubspec = fs.readFileSync(pubspecPath, 'utf8');
const BEGIN = '    # BEGIN web assets';
const END = '    # END web assets';
const a = pubspec.indexOf(BEGIN);
const b = pubspec.indexOf(END);
if (a < 0 || b < a) fail('pubspec.yaml has no "# BEGIN web assets" / "# END web assets" block');
const entries = [...dirs]
  .sort()
  .map((d) => (d ? `    - "assets/web/${d}/"` : '    - assets/web/'))
  .join('\n');
fs.writeFileSync(pubspecPath, `${pubspec.slice(0, a)}${BEGIN}\n${entries}\n${pubspec.slice(b)}`);
console.log(`Listed ${dirs.size} asset folders in flutter_app/pubspec.yaml`);

/* ---- 3. Configure the Android project ---- */
const androidMain = path.join(APP, 'android', 'app', 'src', 'main');
if (!fs.existsSync(androidMain)) {
  console.log('No flutter_app/android yet (run `flutter create` first); skipped the Android settings');
  process.exit(0);
}

const manifestPath = path.join(androidMain, 'AndroidManifest.xml');
let xml = fs.readFileSync(manifestPath, 'utf8');
if (!/<application\b/.test(xml)) fail('AndroidManifest.xml has no <application> element');
if (!xml.includes('android.permission.INTERNET')) {
  xml = xml.replace(/<application\b/, '<uses-permission android:name="android.permission.INTERNET" />\n    <application');
}
xml = /android:label="[^"]*"/.test(xml)
  ? xml.replace(/android:label="[^"]*"/, `android:label="${APP_NAME}"`)
  : xml.replace(/<application\b/, `<application\n        android:label="${APP_NAME}"`);
if (!xml.includes('android:networkSecurityConfig')) {
  xml = xml.replace(/<application\b/, '<application\n        android:networkSecurityConfig="@xml/network_security_config"');
}
const intents = [
  ['android.intent.action.VIEW', 'android:scheme="https"'],
  ['android.intent.action.VIEW', 'android:scheme="http"'],
  ['android.intent.action.VIEW', 'android:scheme="mailto"'],
  ['android.intent.action.VIEW', 'android:scheme="tel"'],
  ['android.intent.action.VIEW', 'android:mimeType="application/pdf"'],
]
  .map(([action, data]) => `\n        <intent>\n            <action android:name="${action}" />\n            <data ${data} />\n        </intent>`)
  .join('');
if (!xml.includes('android:scheme="mailto"')) {
  xml = xml.includes('<queries>')
    ? xml.replace('<queries>', `<queries>${intents}`)
    : xml.replace('</manifest>', `    <queries>${intents}\n    </queries>\n</manifest>`);
}
fs.writeFileSync(manifestPath, xml);

const res = path.join(androidMain, 'res');
fs.mkdirSync(path.join(res, 'xml'), { recursive: true });
fs.writeFileSync(
  path.join(res, 'xml', 'network_security_config.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<!-- Plain HTTP only for the app's own server, which serves the bundled site on 127.0.0.1 -->
<network-security-config>
    <base-config cleartextTrafficPermitted="false" />
    <domain-config cleartextTrafficPermitted="true">
        <domain includeSubdomains="false">127.0.0.1</domain>
        <domain includeSubdomains="false">localhost</domain>
    </domain-config>
</network-security-config>
`
);

// Dark launch screen and window background (no white flash before the first page)
const launch = `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item>
        <color android:color="${BG}" />
    </item>
</layer-list>
`;
for (const dir of ['drawable', 'drawable-v21']) {
  const p = path.join(res, dir, 'launch_background.xml');
  if (fs.existsSync(p)) fs.writeFileSync(p, launch);
}
for (const dir of ['values', 'values-night']) {
  const p = path.join(res, dir, 'styles.xml');
  if (!fs.existsSync(p)) continue;
  const styles = fs.readFileSync(p, 'utf8').replace(/\?android:colorBackground/g, '@drawable/launch_background');
  fs.writeFileSync(p, styles);
}
console.log(`Configured the Android project: name "${APP_NAME}", internet, local HTTP, link intents, dark launch screen`);
