const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("active page uses external CSS and JavaScript", () => {
  const html = read("index.html");
  assert.match(html, /href="styles\.css"/);
  assert.match(html, /src="app\.js"/);
  assert.doesNotMatch(html, /<style>/);
  assert.doesNotMatch(html, /<script>[\s\S]*?<\/script>/);
});

test("page contains SEO, privacy, backup, reset, PDF, and onboarding UI", () => {
  const html = read("index.html");
  ["meta name=\"description\"", "og:title", "twitter:card", "favicon.svg", "exportBtn", "importBtn", "resetDialog", "pdfDialog", "onboardingDialog", "privacy"].forEach((needle) => assert.ok(html.includes(needle), needle));
});

test("application supports v1 migration, JSON backup, validation, photo resize, drag ordering, and contact links", () => {
  const app = read("app.js");
  ["resume_cv_builder_state_v1", "exportBackup", "importBackup", "validate()", "resizePhoto", "bindDrag", "contactLink", "summaryTipBtn"].forEach((needle) => assert.ok(app.includes(needle), needle));
});

test("styles include reduced-motion and mobile preview behavior", () => {
  const css = read("styles.css");
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /body\.mobile-preview/);
});

test("application escapes user input and uses live status", () => {
  const app = read("app.js");
  const html = read("index.html");
  assert.match(app, /&amp;/);
  assert.match(app, /&lt;/);
  assert.match(html, /aria-live="polite"/);
  assert.match(html, /role="alert"/);
});
