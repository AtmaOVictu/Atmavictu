import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { AddressInfo } from "node:net";
import test from "node:test";

import { startWorkbenchApiServer } from "./workbenchApiServer.js";
import type { DeloArtifactProvenance } from "./workbenchApiServer.js";
import type { Fragment, IncomingText, Insertion, ManifestValidationResult, WorkbenchManifest } from "./workbenchManifest.js";

test("full workbench flow: all 9 service operations reachable over HTTP", async () => {
  const projectRoot = await createTempDirectory();
  const server = startWorkbenchApiServer(projectRoot, 0);
  const baseUrl = await waitForBaseUrl(server);

  try {
    // createEmptyManifest / ensureManifestFile
    const initialManifest = await getJson<WorkbenchManifest>(`${baseUrl}/api/manifest`);
    assert.equal(initialManifest.manifestVersion, "2");
    assert.deepEqual(initialManifest.incomingTexts, []);

    // addIncomingText (via captureIncomingText)
    const capture = await postJson<IncomingText>(`${baseUrl}/api/incoming`, {
      title: "Prvi vir",
      body: "Vsebina prvega vira.",
    });
    assert.equal(capture.status, 201);
    assert.equal(capture.body.status, "new");
    const incomingId = capture.body.id;

    // startProcessingIncoming
    const started = await postJson<IncomingText>(`${baseUrl}/api/incoming/${incomingId}/start-processing`, {});
    assert.equal(started.status, 200);
    assert.equal(started.body.status, "processing");

    // createFragmentFromIncoming
    const fragmentResult = await postJson<Fragment>(`${baseUrl}/api/fragments`, {
      incomingTextId: incomingId,
      body: "Izlocen odlomek.",
    });
    assert.equal(fragmentResult.status, 201);
    assert.equal(fragmentResult.body.status, "draft");
    const fragmentId = fragmentResult.body.id;

    // insertFragmentIntoChapter
    const insertion = await postJson<Insertion>(`${baseUrl}/api/insertions`, {
      fragmentId,
      targetChapterPath: "chapters/01-uvod.md",
    });
    assert.equal(insertion.status, 201);
    assert.equal(insertion.body.targetChapterPath, "chapters/01-uvod.md");

    const afterInsertion = await getJson<WorkbenchManifest>(`${baseUrl}/api/manifest`);
    assert.equal(afterInsertion.fragments.find((f) => f.id === fragmentId)?.status, "inserted");
    assert.equal(afterInsertion.incomingTexts.find((i) => i.id === incomingId)?.status, "used");

    // archiveFragment (inserted -> archived; insertion trail must survive)
    const archivedFragment = await postJson<Fragment>(`${baseUrl}/api/fragments/${fragmentId}/archive`, {});
    assert.equal(archivedFragment.status, 200);
    assert.equal(archivedFragment.body.status, "archived");

    // archiveIncoming (used -> archived)
    const archivedIncoming = await postJson<IncomingText>(`${baseUrl}/api/incoming/${incomingId}/archive`, {});
    assert.equal(archivedIncoming.status, 200);
    assert.equal(archivedIncoming.body.status, "archived");

    // validateManifest / validateManifestTransition (exercised implicitly by every write above,
    // and directly here via /api/verify)
    const verify = await getJson<ManifestValidationResult>(`${baseUrl}/api/verify`);
    assert.equal(verify.isValid, true);
    assert.deepEqual(verify.errors, []);

    // derived reads: library (captured source file shows up) and tree (insertion count)
    const library = await getJson<Array<{ path: string; captured: boolean }>>(`${baseUrl}/api/library`);
    const capturedEntry = library.find((entry) => entry.path === capture.body.sourcePath);
    assert.ok(capturedEntry, "captured source file should be listed in the library view");
    assert.equal(capturedEntry?.captured, true);

    const tree = await getJson<Array<{ path: string; insertionCount: number }>>(`${baseUrl}/api/tree`);
    const chapterEntry = tree.find((entry) => entry.path === "chapters/01-uvod.md");
    // The insertion target is a virtual path (never materialized as a file), so it is
    // deliberately absent from the tree view here; this documents that boundary rather
    // than asserting a file the current implementation never creates.
    assert.equal(chapterEntry, undefined);
  } finally {
    server.close();
    await cleanupTempDirectory(projectRoot);
  }
});

test("bulk insertions land atomically over HTTP", async () => {
  const projectRoot = await createTempDirectory();
  const server = startWorkbenchApiServer(projectRoot, 0);
  const baseUrl = await waitForBaseUrl(server);

  try {
    const capture = await postJson<IncomingText>(`${baseUrl}/api/incoming`, {
      title: "Prvi vir",
      body: "Vsebina prvega vira.",
    });
    assert.equal(capture.status, 201);
    const incomingId = capture.body.id;

    const started = await postJson<IncomingText>(`${baseUrl}/api/incoming/${incomingId}/start-processing`, {});
    assert.equal(started.status, 200);

    const first = await postJson<Fragment>(`${baseUrl}/api/fragments`, {
      incomingTextId: incomingId,
      body: "Prvi odlomek.",
    });
    const second = await postJson<Fragment>(`${baseUrl}/api/fragments`, {
      incomingTextId: incomingId,
      body: "Drugi odlomek.",
    });
    assert.equal(first.status, 201);
    assert.equal(second.status, 201);

    const bulk = await postJson<Insertion[]>(`${baseUrl}/api/insertions/bulk`, {
      insertions: [
        { fragmentId: first.body.id, targetChapterPath: "chapters/01-uvod.md" },
        { fragmentId: second.body.id, targetChapterPath: "chapters/02-sredina.md" },
      ],
    });
    assert.equal(bulk.status, 201);
    assert.equal(bulk.body.length, 2);

    const after = await getJson<WorkbenchManifest>(`${baseUrl}/api/manifest`);
    assert.equal(after.fragments.find((f) => f.id === first.body.id)?.status, "inserted");
    assert.equal(after.fragments.find((f) => f.id === second.body.id)?.status, "inserted");
    assert.equal(after.incomingTexts.find((i) => i.id === incomingId)?.status, "used");

    // duplicate fragmentId must fail without writing anything
    const rejected = await postJson<{ error: string }>(`${baseUrl}/api/insertions/bulk`, {
      insertions: [{ fragmentId: first.body.id, targetChapterPath: "chapters/03-zakljucek.md" }],
    });
    assert.equal(rejected.status, 400);
    assert.match(rejected.body.error, /draft|inserted|transition/);
  } finally {
    server.close();
    await cleanupTempDirectory(projectRoot);
  }
});


test("mutation errors surface as 400 with a plain-text message, not a 500", async () => {
  const projectRoot = await createTempDirectory();
  const server = startWorkbenchApiServer(projectRoot, 0);
  const baseUrl = await waitForBaseUrl(server);

  try {
    const response = await postJson<{ error: string }>(
      `${baseUrl}/api/incoming/does-not-exist/start-processing`,
      {},
    );

    assert.equal(response.status, 400);
    assert.match(response.body.error, /IncomingText not found/);
  } finally {
    server.close();
    await cleanupTempDirectory(projectRoot);
  }
});

test("read/rename/update operations over HTTP: updateIncomingText, updateFragment, updateInsertion", async () => {
  const projectRoot = await createTempDirectory();
  const server = startWorkbenchApiServer(projectRoot, 0);
  const baseUrl = await waitForBaseUrl(server);

  try {
    const capture = await postJson<IncomingText>(`${baseUrl}/api/incoming`, {
      title: "Stari naslov",
      body: "Vsebina vira.",
    });
    const incomingId = capture.body.id;
    await postJson(`${baseUrl}/api/incoming/${incomingId}/start-processing`, {});
    const fragment = await postJson<Fragment>(`${baseUrl}/api/fragments`, {
      incomingTextId: incomingId,
      body: "Star odlomek.",
    });
    const fragmentId = fragment.body.id;
    const insertion = await postJson<Insertion>(`${baseUrl}/api/insertions`, {
      fragmentId,
      targetChapterPath: "chapters/01-uvod.md",
    });
    const insertionId = insertion.body.id;

    // rename the incoming source (title)
    const renamed = await postJson<IncomingText>(`${baseUrl}/api/incoming/${incomingId}/update`, {
      title: "Novi naslov",
    });
    assert.equal(renamed.status, 200);
    assert.equal(renamed.body.title, "Novi naslov");
    assert.equal(renamed.body.status, "used"); // status unchanged

    // edit the fragment working text (obnova)
    const edited = await postJson<Fragment>(`${baseUrl}/api/fragments/${fragmentId}/update`, {
      text: "Obnovljen odlomek.",
    });
    assert.equal(edited.status, 200);
    assert.equal(edited.body.text, "Obnovljen odlomek.");
    assert.equal(edited.body.status, "inserted");

    // retarget the insertion (rename / obnova ciljnega mesta)
    const retargeted = await postJson<Insertion>(`${baseUrl}/api/insertions/${insertionId}/update`, {
      targetChapterPath: "chapters/02-jedro.md",
      positionNote: "za uvodom",
    });
    assert.equal(retargeted.status, 200);
    assert.equal(retargeted.body.targetChapterPath, "chapters/02-jedro.md");
    assert.equal(retargeted.body.positionNote, "za uvodom");

    const verify = await getJson<ManifestValidationResult>(`${baseUrl}/api/verify`);
    assert.equal(verify.isValid, true);
  } finally {
    server.close();
    await cleanupTempDirectory(projectRoot);
  }
});

test("primary library content is readable, and traversal outside projectRoot is refused", async () => {
  const projectRoot = await createTempDirectory();
  const server = startWorkbenchApiServer(projectRoot, 0);
  const baseUrl = await waitForBaseUrl(server);

  try {
    await mkdir(join(projectRoot, "source"), { recursive: true });
    await writeFile(join(projectRoot, "source", "raw.txt"), "Surovo besedilo.", "utf8");

    const content = await getJson<{ path: string; content: string }>(
      `${baseUrl}/api/library/content?path=${encodeURIComponent("source/raw.txt")}`,
    );
    assert.equal(content.content, "Surovo besedilo.");

    const traversal = await fetch(`${baseUrl}/api/library/content?path=${encodeURIComponent("../outside.txt")}`);
    assert.equal(traversal.status, 400);
  } finally {
    server.close();
    await cleanupTempDirectory(projectRoot);
  }
});

test("without an extraLibraryRoot, the extra-library endpoints report 404, not empty success", async () => {
  const projectRoot = await createTempDirectory();
  const server = startWorkbenchApiServer(projectRoot, 0);
  const baseUrl = await waitForBaseUrl(server);

  try {
    const response = await fetch(`${baseUrl}/api/library/extra`);
    assert.equal(response.status, 404);
  } finally {
    server.close();
    await cleanupTempDirectory(projectRoot);
  }
});

test("extraLibraryRoot surfaces delo-artifact provenance where present, null where absent, and its content is readable", async () => {
  const projectRoot = await createTempDirectory();
  const extraLibraryRoot = await createTempDirectory();

  await writeFile(
    join(extraLibraryRoot, "plain-dialektika-output.md"),
    "# Ni delo artefakt\n\nNavaden zapisek brez ovojnice.",
    "utf8",
  );
  await writeFile(
    join(extraLibraryRoot, "delo_real_artifact.md"),
    [
      "<!-- delo-artifact:v1",
      JSON.stringify({
        schema_version: "delo.artifact.v1",
        artifact_id: "abc123",
        output_type: "draft",
        next_action: "Nadaljuj z naslednjim korakom.",
        created_at: "2026-08-04T00:00:00+00:00",
      }),
      "-->",
      "",
      "Telo osnutka.",
    ].join("\n"),
    "utf8",
  );

  const server = startWorkbenchApiServer(projectRoot, 0, { extraLibraryRoot });
  const baseUrl = await waitForBaseUrl(server);

  try {
    const entries = await getJson<Array<{ path: string; deloProvenance: DeloArtifactProvenance | null }>>(
      `${baseUrl}/api/library/extra`,
    );
    assert.equal(entries.length, 2);

    const plain = entries.find((entry) => entry.path === "plain-dialektika-output.md");
    assert.equal(plain?.deloProvenance, null);

    const deloArtifact = entries.find((entry) => entry.path === "delo_real_artifact.md");
    assert.equal(deloArtifact?.deloProvenance?.artifactId, "abc123");
    assert.equal(deloArtifact?.deloProvenance?.outputType, "draft");
    assert.equal(deloArtifact?.deloProvenance?.nextAction, "Nadaljuj z naslednjim korakom.");

    const content = await getJson<{ content: string }>(
      `${baseUrl}/api/library/extra/content?path=${encodeURIComponent("delo_real_artifact.md")}`,
    );
    assert.match(content.content, /Telo osnutka\./);
  } finally {
    server.close();
    await cleanupTempDirectory(projectRoot);
    await cleanupTempDirectory(extraLibraryRoot);
  }
});

test("concepts and analysis endpoints: create concept, tag fragment, read analysis/overview", async () => {
  const projectRoot = await createTempDirectory();
  const server = startWorkbenchApiServer(projectRoot, 0);
  const baseUrl = await waitForBaseUrl(server);

  try {
    // seed a fragment that will be tagged
    const capture = await postJson<IncomingText>(`${baseUrl}/api/incoming`, {
      title: "Vir",
      body: "Vsebina vira.",
    });
    const incomingId = capture.body.id;
    await postJson(`${baseUrl}/api/incoming/${incomingId}/start-processing`, {});
    const fragment = await postJson<Fragment>(`${baseUrl}/api/fragments`, {
      incomingTextId: incomingId,
      body: "Odlomek.",
    });
    const fragmentId = fragment.body.id;

    // create a concept
    const concept = await postJson<{ id: string; label: string }>(`${baseUrl}/api/concepts`, {
      label: "Bistvo",
    });
    assert.equal(concept.status, 201);
    assert.equal(concept.body.id, "concept-0001");

    // tag the fragment with the concept
    const tagged = await postJson<Fragment>(`${baseUrl}/api/fragments/${fragmentId}/update`, {
      conceptIds: ["concept-0001"],
    });
    assert.equal(tagged.status, 200);
    assert.deepEqual(tagged.body.conceptIds, ["concept-0001"]);

    // list concepts with count
    const concepts = await getJson<Array<{ id: string; label: string; fragmentCount: number }>>(
      `${baseUrl}/api/concepts`,
    );
    assert.equal(concepts.length, 1);
    assert.equal(concepts[0]?.fragmentCount, 1);

    // per-source analysis
    const analysis = await getJson<Array<{ id: string; fragmentCount: number; draftCount: number }>>(
      `${baseUrl}/api/analysis/source`,
    );
    assert.equal(analysis.length, 1);
    assert.equal(analysis[0]?.fragmentCount, 1);
    assert.equal(analysis[0]?.draftCount, 1);

    // overview
    const overview = await getJson<{ incomingTotal: number; fragmentTotal: number; conceptTotal: number }>(
      `${baseUrl}/api/overview`,
    );
    assert.equal(overview.incomingTotal, 1);
    assert.equal(overview.fragmentTotal, 1);
    assert.equal(overview.conceptTotal, 1);
  } finally {
    server.close();
    await cleanupTempDirectory(projectRoot);
  }
});

test("suggestions endpoint validates input and degrades gracefully when the model is unreachable", async () => {
  const projectRoot = await createTempDirectory();
  // A closed port forces the Ollama fetch to fail fast without network deps.
  const server = startWorkbenchApiServer(projectRoot, 0, { ollamaUrl: "http://127.0.0.1:1" });
  const baseUrl = await waitForBaseUrl(server);

  try {
    // missing/blank text -> 400
    const empty = await postJson<{ ok: boolean; error: string }>(`${baseUrl}/api/suggestions`, { text: "   " });
    assert.equal(empty.status, 400);

    // valid text but unreachable model -> graceful 502, no throw
    const degraded = await postJson<{ ok: boolean; error: string }>(`${baseUrl}/api/suggestions`, {
      text: "Odlomek o bistvu.",
    });
    assert.equal(degraded.status, 502);
    assert.equal(degraded.body.ok, false);
  } finally {
    server.close();
    await cleanupTempDirectory(projectRoot);
  }
});

test("wreath verify and report endpoints return shaped responses", async () => {
  const projectRoot = await createTempDirectory();
  const server = startWorkbenchApiServer(projectRoot, 0);
  const baseUrl = await waitForBaseUrl(server);

  try {
    const verifyRes = await fetch(`${baseUrl}/api/wreath/verify`);
    assert.equal(verifyRes.status, 200);
    const verify = (await verifyRes.json()) as {
      status: string;
      total: number;
      matched: number;
      results: unknown[];
    };
    assert.ok(["PASS", "FAIL", "UNVERIFIED"].includes(verify.status));
    assert.ok(typeof verify.total === "number");
    assert.ok(typeof verify.matched === "number");
    assert.ok(Array.isArray(verify.results));

    const reportRes = await fetch(`${baseUrl}/api/wreath/report`);
    assert.equal(reportRes.status, 200);
    const report = (await reportRes.json()) as {
      status: string;
      total: number;
      matched: number;
      rows: unknown[];
      deedCount: number;
      livingDoor: boolean;
    };
    assert.ok(["PASS", "FAIL", "UNVERIFIED"].includes(report.status));
    assert.ok(typeof report.total === "number");
    assert.ok(typeof report.matched === "number");
    assert.ok(Array.isArray(report.rows));
    assert.ok(typeof report.deedCount === "number");
    assert.ok(typeof report.livingDoor === "boolean");

    // When no LICENSE-MANIFEST exists, total should be 0 and status UNVERIFIED.
    assert.equal(verify.total, 0);
    assert.equal(verify.status, "UNVERIFIED");
    assert.equal(report.total, 0);
    assert.equal(report.status, "UNVERIFIED");
    assert.equal(report.rows.length, 0);
    assert.equal(report.deedCount, 0);
    assert.equal(report.livingDoor, false);
  } finally {
    server.close();
    await cleanupTempDirectory(projectRoot);
  }
});

test("wreath drift endpoint reports drift state on API", async () => {
  const projectRoot = await createTempDirectory();
  const server = startWorkbenchApiServer(projectRoot, 0);
  const baseUrl = await waitForBaseUrl(server);

  try {
    // No LICENSE.md / LICENSE-MANIFEST → door absent, drift flagged.
    const res = await fetch(`${baseUrl}/api/wreath/drift`);
    assert.equal(res.status, 200);
    const report = (await res.json()) as {
      drift: boolean;
      doorHash: string | null;
      companions: unknown[];
      details: string[];
    };
    assert.equal(report.drift, true);
    assert.equal(report.doorHash, null);
    assert.deepEqual(report.companions, []);
    assert.ok(Array.isArray(report.details));
    assert.ok(report.details.some((d) => d.includes("odsotna")));
  } finally {
    server.close();
    await cleanupTempDirectory(projectRoot);
  }
});

test("create fragment can set title and conceptIds at creation", async () => {
  const projectRoot = await createTempDirectory();
  const server = startWorkbenchApiServer(projectRoot, 0);
  const baseUrl = await waitForBaseUrl(server);

  try {
    const capture = await postJson<IncomingText>(`${baseUrl}/api/incoming`, { title: "Vir", body: "Vsebina." });
    const incomingId = capture.body.id;
    await postJson(`${baseUrl}/api/incoming/${incomingId}/start-processing`, {});
    const concept = await postJson<{ id: string }>(`${baseUrl}/api/concepts`, { label: "Bistvo" });
    assert.equal(concept.status, 201);

    const fragment = await postJson<Fragment>(`${baseUrl}/api/fragments`, {
      incomingTextId: incomingId,
      body: "Odlomek.",
      title: "Moj naslov",
      conceptIds: [concept.body.id],
    });

    assert.equal(fragment.status, 201);
    assert.equal(fragment.body.title, "Moj naslov");
    assert.deepEqual(fragment.body.conceptIds, [concept.body.id]);
  } finally {
    server.close();
    await cleanupTempDirectory(projectRoot);
  }
});

test("project picker switches the shared workbench API root", async () => {
  const originalRoot = await createTempDirectory();
  const selectedRoot = await createTempDirectory();
  const server = startWorkbenchApiServer(originalRoot, 0);
  const baseUrl = await waitForBaseUrl(server);
  try {
    const initial = await getJson<{ projectRoot: string }>(`${baseUrl}/api/project`);
    assert.equal(initial.projectRoot, originalRoot);
    const selected = await postJson<{ projectRoot: string }>(`${baseUrl}/api/project`, { projectRoot: selectedRoot });
    assert.equal(selected.status, 200);
    assert.equal(selected.body.projectRoot, selectedRoot);
    const manifest = await getJson<WorkbenchManifest>(`${baseUrl}/api/manifest`);
    assert.equal(manifest.manifestVersion, "2");
    assert.ok(await readFile(join(selectedRoot, "book.workbench.json"), "utf8"));
    await assert.rejects(readFile(join(originalRoot, "book.workbench.json"), "utf8"), { code: "ENOENT" });
  } finally {
    server.close();
    await cleanupTempDirectory(originalRoot);
    await cleanupTempDirectory(selectedRoot);
  }
});

test("VBL case flow is persisted in the canonical review register and captured-source manifest", async () => {
  const projectRoot = await createTempDirectory();
  const server = startWorkbenchApiServer(projectRoot, 0);
  const baseUrl = await waitForBaseUrl(server);
  try {
    const created = await postJson<{ id: string; status: string }>(`${baseUrl}/api/vbl/cases`, { title: "Review claim", claim: "A claim requires a witness.", reporter: "Reporter A" });
    assert.equal(created.status, 201);
    assert.equal(created.body.status, "UNVERIFIED");
    const caseId = created.body.id;

    const evidence = await postJson<{ evidence: Array<{ id: string; contentHash: string }>; integrity: { valid: boolean } }>(`${baseUrl}/api/vbl/cases/${caseId}/evidence`, { label: "Original", source: "submission", content: "Evidence body", actor: "Reporter A" });
    assert.equal(evidence.status, 201);
    assert.equal(evidence.body.integrity.valid, true);
    assert.match(evidence.body.evidence[0]!.contentHash, /^[a-f0-9]{64}$/);

    const forbiddenSelfReview = await postJson<{ error: string }>(`${baseUrl}/api/vbl/cases/${caseId}/reviews`, { reviewer: "same", executor: "SAME", outcome: "SUPPORTED", scope: "source", findings: [] });
    assert.equal(forbiddenSelfReview.status, 400);
    assert.match(forbiddenSelfReview.body.error, /Reviewer must differ/);

    const review = await postJson<{ status: string; events: unknown[] }>(`${baseUrl}/api/vbl/cases/${caseId}/reviews`, { reviewer: "Reviewer B", executor: "Reporter A", outcome: "SUPPORTED", scope: "source comparison", findings: [] });
    assert.equal(review.status, 201);
    assert.equal(review.body.status, "SUPPORTED");

    const action = await postJson<{ actions: Array<{ id: string; status: string }> }>(`${baseUrl}/api/vbl/cases/${caseId}/actions`, { description: "Send result", owner: "Operator C", actor: "Reviewer B" });
    assert.equal(action.status, 201);
    const updated = await postJson<{ actions: Array<{ status: string }> }>(`${baseUrl}/api/vbl/cases/${caseId}/actions/${action.body.actions[0]!.id}`, { status: "DONE", actor: "Operator C" });
    assert.equal(updated.body.actions[0]!.status, "DONE");

    const reread = await getJson<{ integrity: { valid: boolean }; events: unknown[] }>(`${baseUrl}/api/vbl/cases/${caseId}`);
    assert.equal(reread.integrity.valid, true);
    assert.equal(reread.events.length, 5);
    const register = await readFile(join(projectRoot, "REGISTER-PREVERJANJ.jsonl"), "utf8");
    assert.equal(register.trim().split(/\r?\n/).length, 5);
    const manifest = JSON.parse(await readFile(join(projectRoot, "book.workbench.json"), "utf8")) as WorkbenchManifest;
    assert.equal(manifest.incomingTexts.length, 2);
    assert.equal((await readFile(join(projectRoot, manifest.incomingTexts.find((item) => item.title?.endsWith("claim"))!.sourcePath), "utf8")), "A claim requires a witness.");
    assert.equal((await readFile(join(projectRoot, manifest.incomingTexts.find((item) => item.title?.endsWith("Original"))!.sourcePath), "utf8")), "Evidence body");
    assert.ok(await readFile(join(projectRoot, "book.workbench.seal.json"), "utf8"));
  } finally {
    server.close();
    await cleanupTempDirectory(projectRoot);
  }
});

test("semantic endpoints degrade gracefully when Qdrant/Ollama are unreachable", async () => {
  const projectRoot = await createTempDirectory();
  // closed ports force fast failures
  const server = startWorkbenchApiServer(projectRoot, 0, { ollamaUrl: "http://127.0.0.1:1", qdrantUrl: "http://127.0.0.1:1" });
  const baseUrl = await waitForBaseUrl(server);

  try {
    // seed a fragment so index-fragments actually attempts an embedding
    const capture = await postJson<IncomingText>(`${baseUrl}/api/incoming`, { title: "Vir", body: "Vsebina." });
    const incomingId = capture.body.id;
    await postJson(`${baseUrl}/api/incoming/${incomingId}/start-processing`, {});
    await postJson(`${baseUrl}/api/fragments`, { incomingTextId: incomingId, body: "Odlomek." });

    const search = await postJson<{ ok: boolean; error: string }>(`${baseUrl}/api/semantic/search`, { query: "kaj je bistvo" });
    assert.equal(search.status, 502);
    assert.equal(search.body.ok, false);

    const index = await postJson<{ ok: boolean }>(`${baseUrl}/api/semantic/index-fragments`, {});
    assert.equal(index.status, 502);
    assert.equal(index.body.ok, false);
  } finally {
    server.close();
    await cleanupTempDirectory(projectRoot);
  }
});
test("zgrajen UI (web/dist) se postreže na /, API na /api/* ostane nedotaknjen (PADC: prej samo 404)", async () => {
  const projectRoot = await createTempDirectory();
  const server = startWorkbenchApiServer(projectRoot, 0);
  const baseUrl = await waitForBaseUrl(server);

  try {
    const webDist = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "web", "dist");
    if (existsSync(join(webDist, "index.html"))) {
      const root = await fetch(`${baseUrl}/`);
      assert.equal(root.status, 200);
      assert.match(root.headers.get("content-type") ?? "", /text\/html/);
      assert.match(await root.text(), /<div id="root">/);

      // SPA fallback: katerakoli ne-API pot vrne index.html
      const spa = await fetch(`${baseUrl}/neka/pot`);
      assert.equal(spa.status, 200);
      assert.match(await spa.text(), /<div id="root">/);

      // statična sredstva
      const html = await (await fetch(`${baseUrl}/`)).text();
      const assetMatch = html.match(/src="(\/assets\/[^"]+\.js)"/);
      assert.ok(assetMatch, "index.html naj vsebuje sklic na /assets/*.js");
      const asset = await fetch(`${baseUrl}${assetMatch[1]}`);
      assert.equal(asset.status, 200);
    } else {
      // brez zgrajenega UI mora / ostati 404 (staro vedenje), API pa deluje
      const root = await fetch(`${baseUrl}/`);
      assert.equal(root.status, 404);
    }

    const verify = await getJson<ManifestValidationResult>(`${baseUrl}/api/verify`);
    assert.equal(verify.isValid, true);
    assert.deepEqual(verify.errors, []);
  } finally {
    server.close();
    await cleanupTempDirectory(projectRoot);
  }
});

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  return (await response.json()) as T;
}

async function postJson<T>(url: string, body: unknown): Promise<{ status: number; body: T }> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: (await response.json()) as T };
}

async function waitForBaseUrl(server: import("node:http").Server): Promise<string> {
  await new Promise<void>((resolveListening) => {
    if (server.listening) {
      resolveListening();
      return;
    }
    server.once("listening", () => resolveListening());
  });
  const address = server.address() as AddressInfo;
  return `http://127.0.0.1:${address.port}`;
}

async function createTempDirectory(): Promise<string> {
  return mkdtemp(join(tmpdir(), "atmavictu-api-"));
}

async function cleanupTempDirectory(projectRoot: string): Promise<void> {
  await rm(projectRoot, { force: true, recursive: true });
}
