// Creates the Android project and copies HerCare's native code into it.
// Run from the mobile folder: npm install && npm run setup
const { execSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const run = cmd => { console.log("> " + cmd); execSync(cmd, { stdio: "inherit" }); };
const copyDir = (src, dest) => {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name), d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(s, d); else fs.copyFileSync(s, d);
  }
};

// The app loads the hosted site (capacitor.config.json server.url); www is an offline fallback.
copyDir(path.join(__dirname, "..", "web"), path.join(__dirname, "www"));

if (!fs.existsSync(path.join(__dirname, "android"))) run("npx cap add android");

// Remove the template MainActivity so ours is the only one.
const javaRoot = path.join(__dirname, "android", "app", "src", "main", "java");
const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
walk(javaRoot).filter(f => /MainActivity\.(java|kt)$/.test(f)).forEach(f => fs.unlinkSync(f));

copyDir(path.join(__dirname, "android-src"), path.join(__dirname, "android"));
run("npx cap sync android");
console.log("\nDone. Add android/app/google-services.json from Firebase, then: npx cap open android");
