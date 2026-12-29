// Fails when the engine has grown something the docs never heard of.
// It cannot judge whether a description is still true - only that the name exists.
import fs from "fs";
import path from "path";

const DOCS = ["docs/ENGINE_GUIDE.md", "docs/ARCHITECTURE.md"];
const ENGINE_ROOT = "src/core";
const EVENT_MAP_FILE = "src/core/events.ts";

const prose = DOCS.map((file) => fs.readFileSync(file, "utf8")).join("\n");

function engineFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      return engineFiles(full);
    }
    return entry.name.endsWith(".ts") ? [full] : [];
  });
}

function eventKeys() {
  const source = fs.readFileSync(EVENT_MAP_FILE, "utf8");
  const map = source.match(/EngineEvents\s*=\s*\{([\s\S]*?)\n\};/);
  if (!map) {
    return [];
  }
  return [...map[1].matchAll(/^\s*(\w+)\s*:/gm)].map((match) => match[1]);
}

const missingFiles = engineFiles(ENGINE_ROOT)
  .map((file) => path.basename(file, ".ts"))
  .filter((name) => !prose.includes(name));

const missingEvents = eventKeys().filter(
  (key) => !new RegExp(`\`${key}\`|"${key}"`).test(prose)
);

const problems = [
  ...missingFiles.map((name) => `${ENGINE_ROOT}/…/${name}.ts is not mentioned in the docs`),
  ...missingEvents.map((key) => `the "${key}" event is not mentioned in the docs`),
];

if (problems.length === 0) {
  console.log(`docs:check — ${DOCS.join(", ")} cover the engine`);
  process.exit(0);
}

console.error("docs:check failed\n");
problems.forEach((problem) => console.error(`  - ${problem}`));
console.error(`\nDescribe it in ${DOCS[0]}, or in ${DOCS[1]} if it is a design decision.`);
process.exit(1);
