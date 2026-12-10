#!/usr/bin/env node
// Saarthi pack tool (dev/ops only, not shipped): keygen | build | verify.
// Pack format: see packages/core/src/update-types.ts and docs/UPDATES.md.
import { Buffer } from "node:buffer";
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

const die = (message) => { console.error(`error: ${message}`); process.exit(1); };
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

function parseArgs(argv) {
  const positional = [];
  const options = {};
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];
    if (arg.startsWith("--")) {
      const value = argv[index + 1];
      if (value === undefined || value.startsWith("--")) die(`missing value for ${arg}`);
      options[arg.slice(2)] = value;
      index++;
    } else positional.push(arg);
  }
  return { pos: positional, opt: options };
}

function keyIdOf(rawPub) { return sha256(rawPub).slice(0, 16); }
// Ed25519 SPKI DER = 12-byte prefix + 32-byte raw key.
function rawPublic(keyObj) { return (keyObj.type === "private" ? createPublicKey(keyObj) : keyObj).export({ format: "der", type: "spki" }).subarray(12); }

function keygen(options) {
  if (!options.out) die("--out <path-prefix> required");
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const rawKey = rawPublic(publicKey);
  mkdirSync(dirname(resolve(options.out)), { recursive: true });
  writeFileSync(`${options.out}.key`, privateKey.export({ format: "pem", type: "pkcs8" }), { mode: 0o600 });
  writeFileSync(`${options.out}.pub`, rawKey.toString("base64") + "\n");
  console.log(`keyId: ${keyIdOf(rawKey)}`);
  console.log(`private: ${options.out}.key  (keep offline, never commit)`);
  console.log(`public:  ${options.out}.pub`);
}

function walk(directory) {
  const out = [];
  for (const name of readdirSync(directory).sort()) {
    const entryPath = join(directory, name);
    if (statSync(entryPath).isDirectory()) out.push(...walk(entryPath));
    else out.push(entryPath);
  }
  return out;
}

function build(options) {
  for (const required of ["kind", "id", "version", "min-app", "in", "key", "out"]) if (!options[required]) die(`--${required} required`);
  if (options.kind !== "content" && options.kind !== "app") die("--kind must be content or app");
  if (!/^[a-z0-9-]+$/.test(options.id)) die("--id must match [a-z0-9-]+");
  if (!SEMVER.test(options.version)) die("--version must be MAJOR.MINOR.PATCH");
  if (!SEMVER.test(options["min-app"])) die("--min-app must be MAJOR.MINOR.PATCH");
  const inDir = resolve(options.in);
  if (!existsSync(inDir) || !statSync(inDir).isDirectory()) die(`--in is not a directory: ${options.in}`);

  // path (relative to --in, POSIX) -> absolute source path
  const picked = new Map();
  const addTree = (absolutePath) => {
    const files = statSync(absolutePath).isDirectory() ? walk(absolutePath) : [absolutePath];
    for (const file of files) picked.set(relative(inDir, file).split(sep).join("/"), file);
  };
  if (options.include) {
    for (const part of options.include.split(",").map((part) => part.trim()).filter(Boolean)) {
      const absolutePath = resolve(inDir, part);
      if (!existsSync(absolutePath)) die(`--include path not found: ${part}`);
      addTree(absolutePath);
    }
  } else addTree(inDir);

  let installerRel;
  if (options.kind === "app") {
    if (!options.installer) die("--installer <file> required for --kind app");
    const installerPath = resolve(options.installer);
    if (!existsSync(installerPath)) die(`installer not found: ${options.installer}`);
    installerRel = `installer/${installerPath.split(sep).pop()}`;
    picked.set(installerRel, installerPath);
  }
  if (picked.size === 0) die("no files selected");
  for (const packedPath of picked.keys()) if (packedPath.startsWith("..") || packedPath.startsWith("/")) die(`file outside --in: ${packedPath}`);

  const privateKey = createPrivateKey(readFileSync(options.key));
  const keyId = keyIdOf(rawPublic(privateKey));
  const files = [...picked.keys()].sort().map((path) => {
    const bytes = readFileSync(picked.get(path));
    return { path, sha256: sha256(bytes), size: bytes.length };
  });
  const manifest = { format: 1, kind: options.kind, id: options.id, version: options.version, minAppVersion: options["min-app"], keyId, createdAt: new Date().toISOString(), files };
  if (options["notes-en"] || options["notes-hi"]) manifest.notes = { en: options["notes-en"] ?? "", hi: options["notes-hi"] ?? options["notes-en"] ?? "" };
  if (installerRel) manifest.installer = installerRel;

  const packDir = resolve(options.out, `${options.id}-${options.version}`);
  rmSync(packDir, { recursive: true, force: true });
  for (const file of files) {
    const destination = join(packDir, "files", ...file.path.split("/"));
    mkdirSync(dirname(destination), { recursive: true });
    writeFileSync(destination, readFileSync(picked.get(file.path)));
  }
  const manifestBytes = Buffer.from(JSON.stringify(manifest, null, 2) + "\n", "utf8");
  writeFileSync(join(packDir, "manifest.json"), manifestBytes);
  writeFileSync(join(packDir, "manifest.sig"), sign(null, manifestBytes, privateKey).toString("base64") + "\n");
  console.log(`built ${packDir}`);
  console.log(`keyId: ${keyId}  files: ${files.length}`);
}

function verifyPack(packDir, options) {
  if (!packDir) die("usage: verify <packDir> --pub <file>");
  if (!options.pub) die("--pub required");
  const resolvedPackDir = resolve(packDir);
  const publicKeyBytes = Buffer.from(readFileSync(options.pub, "utf8").trim(), "base64");
  if (publicKeyBytes.length !== 32) die("public key must be 32 raw bytes in base64");
  const manifestBytes = readFileSync(join(resolvedPackDir, "manifest.json"));
  const signature = Buffer.from(readFileSync(join(resolvedPackDir, "manifest.sig"), "utf8").trim(), "base64");
  const pubObj = createPublicKey({ key: Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), publicKeyBytes]), format: "der", type: "spki" });
  const errors = [];
  if (!verify(null, manifestBytes, pubObj, signature)) errors.push("signature INVALID");
  let manifest;
  try { manifest = JSON.parse(manifestBytes.toString("utf8")); } catch { errors.push("manifest is not JSON"); }
  if (manifest) {
    if (manifest.keyId !== keyIdOf(publicKeyBytes)) errors.push(`keyId ${manifest.keyId} does not match public key ${keyIdOf(publicKeyBytes)}`);
    for (const file of manifest.files ?? []) {
      const packedFile = join(resolvedPackDir, "files", ...String(file.path).split("/"));
      if (!existsSync(packedFile)) { errors.push(`missing: ${file.path}`); continue; }
      const bytes = readFileSync(packedFile);
      if (bytes.length !== file.size) errors.push(`size mismatch: ${file.path}`);
      else if (sha256(bytes) !== file.sha256) errors.push(`sha256 mismatch: ${file.path}`);
    }
  }
  if (errors.length) { console.error(`FAILED\n${errors.join("\n")}`); process.exit(1); }
  console.log(`OK ${manifest.id} ${manifest.version} (${manifest.files.length} files, key ${manifest.keyId})`);
}

const [command, ...rest] = process.argv.slice(2);
const { pos: positional, opt: options } = parseArgs(rest);
if (command === "keygen") keygen(options);
else if (command === "build") build(options);
else if (command === "verify") verifyPack(positional[0], options);
else die("usage: pack.mjs keygen|build|verify ...");
