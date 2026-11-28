import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const output = path.join(root, "docs", "api");
const typedoc = path.join(root, "node_modules", "typedoc", "bin", "typedoc");
const dataModelGuide = path.join(root, "docs", "DATA_MODEL.md");
export function isFatalTypeDocWarning(message) {
  return /The glob .+ did not match any files(?: after applying exclude patterns)?|.+ links to .+, but the anchor does not exist\.|The relative path .+ is not a file and will not be copied to the output directory|media file .+ not found/i.test(message);
}
export function collectTaggedSchemas(repoRoot, currentVersion, runGit = spawnSync) {
  const tagsResult = runGit("git", ["tag", "--list", "v*"], { cwd: repoRoot, encoding: "utf8" });
  if (tagsResult.error || tagsResult.status !== 0) throw tagsResult.error ?? new Error(tagsResult.stderr || "git tag --list failed");
  const tags = (tagsResult.stdout ?? "").split(/\r?\n/).filter(Boolean);
  const releases = [];
  for (const tag of tags) {
    if (tag === `v${currentVersion}`) continue;
    const tree = runGit("git", ["ls-tree", "-r", "--name-only", tag, "--", "schemas/"], { cwd: repoRoot, encoding: "utf8" });
    if (tree.error || tree.status !== 0) throw tree.error ?? new Error(tree.stderr || `git ls-tree failed for ${tag}`);
    const files = (tree.stdout ?? "").split(/\r?\n/).filter((file) => file.startsWith("schemas/") && file.endsWith(".schema.json"));
    if (!files.length) continue;
    releases.push({ tag, files: files.map((file) => {
      const shown = runGit("git", ["show", `${tag}:${file}`], { cwd: repoRoot });
      if (shown.error || shown.status !== 0) throw shown.error ?? new Error(shown.stderr || `git show failed for ${tag}:${file}`);
      return { name: path.basename(file), content: shown.stdout };
    }) });
  }
  return releases;
}
function buildSite() {
const typedocConfig = JSON.parse(fs.readFileSync(path.join(root, "typedoc.json"), "utf8"));
const missingDocuments = typedocConfig.projectDocuments.filter((document) => !fs.existsSync(path.join(root, document)));
if (missingDocuments.length) {
  process.stderr.write(`Missing TypeDoc project documents:\n${missingDocuments.join("\n")}\n`);
  process.exit(1);
}
if (!fs.existsSync(dataModelGuide)) {
  const exporter = path.join(root, "node_modules", "tsx", "dist", "cli.mjs");
  const generated = spawnSync(process.execPath, [exporter, "scripts/export-data-model.mts"], { cwd: root, encoding: "utf8" });
  process.stdout.write(generated.stdout ?? "");
  process.stderr.write(generated.stderr ?? "");
  if (generated.error || generated.status !== 0) process.exit(generated.status ?? 1);
}
const result = spawnSync(process.execPath, [typedoc], { cwd: root, encoding: "utf8" });
process.stdout.write(result.stdout ?? "");
process.stderr.write(result.stderr ?? "");
if (result.error || result.status !== 0) process.exit(result.status ?? 1);

const warnings = `${result.stdout ?? ""}\n${result.stderr ?? ""}`.split(/\r?\n/).filter(isFatalTypeDocWarning);
if (warnings.length) {
  process.stderr.write(`TypeDoc project-document warnings:\n${warnings.join("\n")}\n`);
  process.exit(1);
}

const copyTree = (source, destination) => {
  fs.rmSync(destination, { recursive: true, force: true });
  fs.cpSync(source, destination, { recursive: true });
};
copyTree(path.join(root, "docs", "figures"), path.join(output, "figures"));
copyTree(path.join(root, "schemas"), path.join(output, "schemas", `v${packageJson.version}`));
for (const release of collectTaggedSchemas(root, packageJson.version)) {
  const destination = path.join(output, "schemas", release.tag);
  fs.mkdirSync(destination, { recursive: true });
  for (const file of release.files) fs.writeFileSync(path.join(destination, file.name), file.content);
}
process.stdout.write(`Documentation site built at docs/api for EasyTableOne v${packageJson.version}.\n`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) buildSite();
