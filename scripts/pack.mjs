#!/usr/bin/env node
// Saarthi pack tool (dev/ops only, not shipped): keygen | build | verify.
// Pack format: see packages/core/src/update-types.ts and docs/UPDATES.md.
import { Buffer } from "node:buffer";
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

const die = (msg) => { console.error(`error: ${msg}`); process.exit(1); };
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

function parseArgs(argv) {
  const pos = [];
  const opt = {};
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];
    if (arg.startsWith("--")) {
      const value = argv[index + 1];
      if (value === undefined || value.startsWith("--")) die(`missing value for ${arg}`);
      opt[arg.slice(2)] = value;
      index++;
    } else pos.push(arg);
  }
  return { pos, opt };
}

function keyIdOf(rawPub) { return sha256(rawPub).slice(0, 16); }
// Ed25519 SPKI DER = 12-byte prefix + 32-byte raw key.
function rawPublic(keyObj) { return (keyObj.type === "private" ? createPublicKey(keyObj) : keyObj).export({ format: "der", type: "spki" }).subarray(12); }

function keygen(opt) {
  if (!opt.out) die("--out <path-prefix> required");
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const raw = rawPublic(publicKey);
  mkdirSync(dirname(resolve(opt.out)), { recursive: true });
  writeFileSync(`${opt.out}.key`, privateKey.export({ format: "pem", type: "pkcs8" }), { mode: 0o600 });
  writeFileSync(`${opt.out}.pub`, raw.toString("base64") + "\n");
  console.log(`keyId: ${keyIdOf(raw)}`);
  console.log(`private: ${opt.out}.key  (keep offline, never commit)`);
  console.log(`public:  ${opt.out}.pub`);
}

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    const entryPath = join(dir, name);
    if (statSync(entryPath).isDirectory()) out.push(...walk(entryPath));
    else out.push(entryPath);
  }
  return out;
}

function build(opt) {
  for (const required of ["kind", "id", "version", "min-app", "in", "key", "out"]) if (!opt[required]) die(`--${required} required`);
  if (opt.kind !== "content" && opt.kind !== "app") die("--kind must be content or app");
  if (!/^[a-z0-9-]+$/.test(opt.id)) die("--id must match [a-z0-9-]+");
  if (!SEMVER.test(opt.version)) die("--version must be MAJOR.MINOR.PATCH");
  if (!SEMVER.test(opt["min-app"])) die("--min-app must be MAJOR.MINOR.PATCH");
  const inDir = resolve(opt.in);
  if (!existsSync(inDir) || !statSync(inDir).isDirectory()) die(`--in is not a directory: ${opt.in}`);

  // path (relative to --in, POSIX) -> absolute source path
  const picked = new Map();
  const addTree = (abs) => {
    const files = statSync(abs).isDirectory() ? walk(abs) : [abs];
    for (const file of files) picked.set(relative(inDir, file).split(sep).join("/"), file);
  };
  if (opt.include) {
    for (const part of opt.include.split(",").map((part) => part.trim()).filter(Boolean)) {
      const abs = resolve(inDir, part);
      if (!existsSync(abs)) die(`--include path not found: ${part}`);
      addTree(abs);
    }
  } else addTree(inDir);

  let installerRel;
  if (opt.kind === "app") {
    if (!opt.installer) die("--installer <file> required for --kind app");
    const inst = resolve(opt.installer);
    if (!existsSync(inst)) die(`installer not found: ${opt.installer}`);
    installerRel = `installer/${inst.split(sep).pop()}`;
    picked.set(installerRel, inst);
  }
  if (picked.size === 0) die("no files selected");
  for (const packedPath of picked.keys()) if (packedPath.startsWith("..") || packedPath.startsWith("/")) die(`file outside --in: ${packedPath}`);

  const priv = createPrivateKey(readFileSync(opt.key));
  const keyId = keyIdOf(rawPublic(priv));
  const files = [...picked.keys()].sort().map((path) => {
    const bytes = readFileSync(picked.get(path));
    return { path, sha256: sha256(bytes), size: bytes.length };
  });
  const manifest = { format: 1, kind: opt.kind, id: opt.id, version: opt.version, minAppVersion: opt["min-app"], keyId, createdAt: new Date().toISOString(), files };
  if (opt["notes-en"] || opt["notes-hi"]) manifest.notes = { en: opt["notes-en"] ?? "", hi: opt["notes-hi"] ?? opt["notes-en"] ?? "" };
  if (installerRel) manifest.installer = installerRel;

  const packDir = resolve(opt.out, `${opt.id}-${opt.version}`);
  rmSync(packDir, { recursive: true, force: true });
  for (const file of files) {
    const dest = join(packDir, "files", ...file.path.split("/"));
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, readFileSync(picked.get(file.path)));
  }
  const manifestBytes = Buffer.from(JSON.stringify(manifest, null, 2) + "\n", "utf8");
  writeFileSync(join(packDir, "manifest.json"), manifestBytes);
  writeFileSync(join(packDir, "manifest.sig"), sign(null, manifestBytes, priv).toString("base64") + "\n");
  console.log(`built ${packDir}`);
  console.log(`keyId: ${keyId}  files: ${files.length}`);
}

function verifyPack(packDir, opt) {
  if (!packDir) die("usage: verify <packDir> --pub <file>");
  if (!opt.pub) die("--pub required");
  const dir = resolve(packDir);
  const raw = Buffer.from(readFileSync(opt.pub, "utf8").trim(), "base64");
  if (raw.length !== 32) die("public key must be 32 raw bytes in base64");
  const manifestBytes = readFileSync(join(dir, "manifest.json"));
  const sig = Buffer.from(readFileSync(join(dir, "manifest.sig"), "utf8").trim(), "base64");
  const pubObj = createPublicKey({ key: Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), raw]), format: "der", type: "spki" });
  const errors = [];
  if (!verify(null, manifestBytes, pubObj, sig)) errors.push("signature INVALID");
  let manifest;
  try { manifest = JSON.parse(manifestBytes.toString("utf8")); } catch { errors.push("manifest is not JSON"); }
  if (manifest) {
    if (manifest.keyId !== keyIdOf(raw)) errors.push(`keyId ${manifest.keyId} does not match public key ${keyIdOf(raw)}`);
    for (const file of manifest.files ?? []) {
      const packedFile = join(dir, "files", ...String(file.path).split("/"));
      if (!existsSync(packedFile)) { errors.push(`missing: ${file.path}`); continue; }
      const bytes = readFileSync(packedFile);
      if (bytes.length !== file.size) errors.push(`size mismatch: ${file.path}`);
      else if (sha256(bytes) !== file.sha256) errors.push(`sha256 mismatch: ${file.path}`);
    }
  }
  if (errors.length) { console.error(`FAILED\n${errors.join("\n")}`); process.exit(1); }
  console.log(`OK ${manifest.id} ${manifest.version} (${manifest.files.length} files, key ${manifest.keyId})`);
}

const [cmd, ...rest] = process.argv.slice(2);
const { pos, opt } = parseArgs(rest);
if (cmd === "keygen") keygen(opt);
else if (cmd === "build") build(opt);
else if (cmd === "verify") verifyPack(pos[0], opt);
else die("usage: pack.mjs keygen|build|verify ...");
