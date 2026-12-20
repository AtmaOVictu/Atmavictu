import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import test from "node:test";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

import { parseAtmaCliArgs } from "./atmaCli.js";
import type { WorkbenchManifest } from "./workbenchManifest.js";
import { MANIFEST_FILE_NAME } from "./workbenchManifestRepository.js";

const execFileAsync = promisify(execFile);

test("igra ukaz: poteza in preveri prek CLI", async () => {
  const root = await mkdtemp(join(tmpdir(), "igra-cli-"));
  const osnova = [
    "# LICENSE-OSNOVA",
    "```json",
    JSON.stringify({
      osnova: "ward",
      verzija: 2,
      celice: ["pogoj", "posledica", "dokaz"],
      pravila: { poteza_rabiti_celice: ["pogoj", "posledica"], poteza_najvec_celic: 6, pravilo_najvec_znakov: 500, veriga_datoteka: "igra.jsonl", dokaz_mora_biti_v_verigi: true, zacetni_hash: "0".repeat(64) },
    }),
    "```",
  ].join("\n");
  await writeFile(join(root, "LICENSE-OSNOVA.md"), osnova, "utf8");
  const osnovaBytes = Buffer.from(osnova.replace(/\r\n/g, "\n"), "utf8");
  await writeFile(
    join(root, "LICENSE-MANIFEST"),
    JSON.stringify({
      items: [
        {
          path: "LICENSE-OSNOVA.md",
          size_bytes: osnovaBytes.length,
          sha256: createHash("sha256").update(osnovaBytes).digest("hex"),
        },
      ],
    }),
    "utf8",
  );
  const cli = join(dirname(fileURLToPath(import.meta.url)), "atmaCli.js");
  try {
    const stanje = await execFileAsync(process.execPath, [cli, "igra", "stanje", root]);
    assert.match(stanje.stdout, /IGRA VERIGA: PASS/);
    const p1 = await execFileAsync(process.execPath, [cli, "igra", "poteza", root, "ce A potem B", "pogoj,posledica"]);
    assert.match(p1.stdout, /POTEZA ZAPISANA: seq=1/);
    const preveri = await execFileAsync(process.execPath, [cli, "igra", "preveri", root]);
    assert.match(preveri.stdout, /IGRA VERIFY: PASS/);
    await assert.rejects(execFileAsync(process.execPath, [cli, "igra", "poteza", root, "x", "trditev"]));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("parseAtmaCliArgs rejects unknown command", () => {
  assert.throws(
    () => parseAtmaCliArgs(["unknown", "C:/temp/project"]),
    /Unknown command: unknown/,
  );
});

test("parseAtmaCliArgs rejects missing projectRoot", () => {
  assert.throws(
    () => parseAtmaCliArgs(["show"]),
    /show requires <projectRoot>/,
  );
});

test("atma CLI capture @datoteka: body prebere iz datoteke (dolgi vnosi)", async () => {
  const projectRoot = await mkdtemp(join(tmpdir(), "atmavictu-cli-capture-file-"));
  try {
    const cliPath = fileURLToPath(new URL("./atmaCli.js", import.meta.url));
    const srcFile = join(projectRoot, "transkript.txt");
    const dolgVnos = "Chapter 1: Plasma discharge origins\n\n" + "x".repeat(9000);
    await writeFile(srcFile, dolgVnos, "utf8");
    const { stdout } = await execFileAsync(
      process.execPath,
      [cliPath, "capture", projectRoot, "Transkript", "@" + srcFile],
      { cwd: projectRoot },
    );
    assert.match(stdout, /TRENUTNO STANJE: CAPTURED/);
    const bodyContent = await readFile(join(projectRoot, "incoming", "incoming-0001.txt"), "utf8");
    assert.equal(bodyContent, dolgVnos);
  } finally {
    await rm(projectRoot, { force: true, recursive: true });
  }
});

test("atma CLI capture command prints consequence and persists files", async () => {
  const projectRoot = await mkdtemp(join(tmpdir(), "atmavictu-cli-capture-"));

  try {
    const cliPath = fileURLToPath(new URL("./atmaCli.js", import.meta.url));
    const title = "Seed text";
    const body = "Prvi vhodni tekst.";
    const { stdout } = await execFileAsync(
      process.execPath,
      [cliPath, "capture", projectRoot, title, body],
      { cwd: projectRoot },
    );

    const manifestPath = join(projectRoot, MANIFEST_FILE_NAME);
    const bodyFilePath = join(projectRoot, "incoming", "incoming-0001.txt");
    const rawManifest = await readFile(manifestPath, "utf8");
    const manifest = JSON.parse(rawManifest) as WorkbenchManifest;
    const bodyContent = await readFile(bodyFilePath, "utf8");

    assert.match(stdout, /^POSLEDICA/m);
    assert.match(stdout, /MANIFEST SLED: incoming\/incoming-0001\.txt/);
    assert.match(stdout, /TRENUTNO STANJE: CAPTURED/);
    assert.equal(bodyContent, body);
    assert.equal(manifest.incomingTexts[0]?.sourcePath, "incoming/incoming-0001.txt");
    assert.equal("body" in (manifest.incomingTexts[0] as unknown as Record<string, unknown>), false);
  } finally {
    await rm(projectRoot, { force: true, recursive: true });
  }
});

test("atma CLI show command prints manifest summary", async () => {
  const projectRoot = await mkdtemp(join(tmpdir(), "atmavictu-cli-show-"));

  try {
    const cliPath = fileURLToPath(new URL("./atmaCli.js", import.meta.url));
    await execFileAsync(
      process.execPath,
      [cliPath, "capture", projectRoot, "Seed text", "Prvi vhodni tekst."],
      { cwd: projectRoot },
    );

    const { stdout } = await execFileAsync(process.execPath, [cliPath, "show", projectRoot], {
      cwd: projectRoot,
    });

    assert.match(stdout, /^ATMAVICTU WORKBENCH/m);
    assert.match(stdout, /MANIFEST VERSION: 2/);
    assert.match(stdout, /INCOMING TEXTS: 1/);
    assert.match(stdout, /FRAGMENTS: 0/);
    assert.match(stdout, /INSERTIONS: 0/);
    assert.match(stdout, /LAST SOURCE: incoming\/incoming-0001\.txt/);
    assert.match(stdout, /LAST STATUS: new/);
  } finally {
    await rm(projectRoot, { force: true, recursive: true });
  }
});

test("atma CLI verify command prints pass for valid manifest", async () => {
  const projectRoot = await mkdtemp(join(tmpdir(), "atmavictu-cli-verify-pass-"));

  try {
    const cliPath = fileURLToPath(new URL("./atmaCli.js", import.meta.url));
    await execFileAsync(
      process.execPath,
      [cliPath, "capture", projectRoot, "Seed text", "Prvi vhodni tekst."],
      { cwd: projectRoot },
    );

    const { stdout } = await execFileAsync(process.execPath, [cliPath, "verify", projectRoot], {
      cwd: projectRoot,
    });

    assert.match(stdout, /^VERIFY: PASS/m);
    assert.match(stdout, /ERRORS: 0/);
  } finally {
    await rm(projectRoot, { force: true, recursive: true });
  }
});

test("atma CLI verify command prints fail and validation errors for invalid manifest", async () => {
  const projectRoot = await mkdtemp(join(tmpdir(), "atmavictu-cli-verify-fail-"));

  try {
    const cliPath = fileURLToPath(new URL("./atmaCli.js", import.meta.url));
    const manifestPath = join(projectRoot, MANIFEST_FILE_NAME);
    const invalidManifest = {
      manifestVersion: "2",
      incomingTexts: [
        {
          id: "incoming-0001",
          sourcePath: "C:/Users/Luka/secret.txt",
          status: "new",
        },
      ],
      fragments: [],
      insertions: [],
    } satisfies WorkbenchManifest;

    await writeFile(manifestPath, `${JSON.stringify(invalidManifest, null, 2)}\n`, "utf8");

    const { stdout } = await execFileAsync(process.execPath, [cliPath, "verify", projectRoot], {
      cwd: projectRoot,
    });

    assert.match(stdout, /^VERIFY: FAIL/m);
    assert.match(stdout, /ERRORS:/);
    assert.match(stdout, /sourcePath must be a relative path/);
  } finally {
    await rm(projectRoot, { force: true, recursive: true });
  }
});

test("parseAtmaCliArgs accepts wreath verify and report commands", () => {
  const verifyCmd = parseAtmaCliArgs(["wreath", "verify", "C:/temp/project"]);
  assert.equal(verifyCmd.name, "wreath");
  assert.equal(verifyCmd.subcommand, "verify");
  assert.equal(verifyCmd.projectRoot, "C:/temp/project");

  const reportCmd = parseAtmaCliArgs(["wreath", "report", "C:/temp/project"]);
  assert.equal(reportCmd.name, "wreath");
  assert.equal(reportCmd.subcommand, "report");
});

test("parseAtmaCliArgs rejects unknown wreath subcommand", () => {
  assert.throws(
    () => parseAtmaCliArgs(["wreath", "bogus", "C:/temp/project"]),
    /Unknown wreath subcommand/,
  );
});

test("atma CLI wreath verify runs against the repo root", async () => {
  const cliPath = fileURLToPath(new URL("./atmaCli.js", import.meta.url));
  const root = dirname(fileURLToPath(import.meta.url)) + "/../../";
  const { stdout } = await execFileAsync(process.execPath, [
    cliPath,
    "wreath",
    "verify",
    root,
  ]);
  assert.match(stdout, /WREATH VERIFY:/);
});

test("parseAtmaCliArgs accepts svc command and rejects bad method/path", () => {
  const ok = parseAtmaCliArgs(["svc", "C:/temp/project", "post", "/api/incoming", '{"body":"x"}']);
  assert.deepEqual(ok, { name: "svc", projectRoot: "C:/temp/project", method: "POST", path: "/api/incoming", body: '{"body":"x"}', extraLibraryRoot: undefined });
  assert.throws(() => parseAtmaCliArgs(["svc", "C:/temp/project", "BREW", "/api/incoming"]), /svc requires method/);
  assert.throws(() => parseAtmaCliArgs(["svc", "C:/temp/project", "GET", "/etc/passwd"]), /must start with \/api\//);
});

test("svc runs the workbench flow end to end in one short-lived process (no standing server)", async () => {
  const root = await mkdtemp(join(tmpdir(), "atma-svc-"));
  try {
    const { runAtmaCliCommand } = await import("./atmaCli.js");
    const captureOut = JSON.parse(await runAtmaCliCommand({ name: "svc", projectRoot: root, method: "POST", path: "/api/incoming", body: JSON.stringify({ title: "svc test", body: "vsebina" }), extraLibraryRoot: undefined }));
    assert.equal(captureOut.status, 201);
    const manifestOut = JSON.parse(await runAtmaCliCommand({ name: "svc", projectRoot: root, method: "GET", path: "/api/manifest", body: undefined, extraLibraryRoot: undefined }));
    assert.equal(manifestOut.status, 200);
    assert.equal(manifestOut.body.incomingTexts.length, 1);
    const verifyOut = JSON.parse(await runAtmaCliCommand({ name: "svc", projectRoot: root, method: "GET", path: "/api/verify", body: undefined, extraLibraryRoot: undefined }));
    assert.equal(verifyOut.status, 200);
    assert.equal(verifyOut.body.isValid, true);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
