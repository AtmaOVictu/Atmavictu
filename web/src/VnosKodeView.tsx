import { useEffect, useState } from "react";

import { setTauriProjectRoot, tauriApi, workbenchApi, WorkbenchApiError } from "./api";
import type { SnippetResult } from "./types";

const box: React.CSSProperties = {
  border: "1px solid #ccc",
  borderRadius: 6,
  padding: "10px 12px",
  margin: "8px 0",
  background: "#fafafa",
};

/**
 * Posebno okno za vnos kode ali teksta: prilepiš, aplikacija izvede (lokalno, omejeno),
 * rezultat knjiži v manifest (vhodni tekst → odlomek → vstavitev) in sortira po pravilu:
 * koda gre pod koda/<jezik>, proza pod besedilo/vhod.
 */
export function VnosKodeView() {
  const [root, setRoot] = useState<string | null>(null);
  const [language, setLanguage] = useState<string>("python");
  const [chapter, setChapter] = useState<string>("koda/python");
  const [chapters, setChapters] = useState<string[]>([]);
  const [title, setTitle] = useState<string>("");
  const [code, setCode] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SnippetResult | null>(null);
  const [log, setLog] = useState<string[]>([]);

  useEffect(() => {
    (async () => {
      const r = await tauriApi.defaultProjectRoot();
      setRoot(r);
      setTauriProjectRoot(r);
    })();
  }, []);

  const say = (line: string) => setLog((prev) => [...prev, line]);

  // pravilo sortiranja (vidno in pregledno): koda → koda/<jezik>, besedilo → besedilo/vhod
  const ruleFor = (lang: string) => (lang === "txt" ? "besedilo/vhod" : `koda/${lang}`);
  const onLanguage = (lang: string) => {
    setLanguage(lang);
    setChapter(ruleFor(lang));
  };

  const onRun = async () => {
    if (!root || code.trim().length === 0) return;
    setBusy(true);
    setResult(null);
    try {
      // 1) KNJIŽI vhod (vir) v manifest
      const incoming = await workbenchApi.captureIncoming({
        title: title.trim() || `vnos ${new Date().toISOString()}`,
        body: code,
        note: `jezik: ${language}`,
      });
      say(`knjiženo: ${incoming.id} (${incoming.sourcePath})`);

      // 2) IZVEDE lokalno (če je koda; txt samo knjiži)
      let snippet: SnippetResult | null = null;
      if (language !== "txt") {
        snippet = await tauriApi.runSnippet(root, language, code);
        setResult(snippet);
        say(
          snippet.timedOut
            ? `ČASOVNA OMEJITEV (30 s) — proces ubit`
            : `izvedeno: exit ${snippet.exitCode} v ${snippet.durationMs} ms`,
        );
      } else {
        say("besedilo — samo knjiženo, ni izvedbe");
      }

      // 3) SORTIRA: odlomek iz rezultata + vstavitev po pravilu
      const chapter = language === "txt" ? "besedilo/vhod" : `koda/${language}`;
      const fragBody = snippet
        ? `# izvor: ${incoming.id}\n# jezik: ${snippet.language}\n# exit: ${snippet.exitCode ?? "?"} (${snippet.durationMs} ms)${snippet.timedOut ? " · ČASOVNA OMEJITEV" : ""}\n\n## stdout\n${snippet.stdout}\n\n## stderr\n${snippet.stderr}\n`
        : code;
      const fragment = await workbenchApi.createFragment({
        incomingTextId: incoming.id,
        title: title.trim() || incoming.id,
        body: fragBody,
      });
      const insertion = await workbenchApi.insertFragment({ fragmentId: fragment.id, targetChapterPath: chapter });
      say(`sortirano: odlomek ${fragment.id} → vstavitev ${insertion.id} → ${chapter}`);
    } catch (e) {
      say(`NAPAKA: ${e instanceof WorkbenchApiError || e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ padding: 16, fontFamily: "sans-serif", maxWidth: 920 }}>
      <h1 style={{ fontSize: 19, margin: "0 0 4px 0" }}>Vnos kode / teksta — izvedi, knjiži, sortira</h1>
      <div style={{ color: "#555", marginBottom: 8 }}>
        projekt: {root ?? "…"} · izvajanje: samo lokalno (python/node/bash), časovna omejitev 30 s, izhod do 100k
        znakov, koda do 1 MB · brez zunanjega omrežja, strošek 0
      </div>

      <div style={box}>
        <div style={{ marginBottom: 6 }}>
          <label>
            jezik:{" "}
            <select value={language} onChange={(e) => onLanguage(e.target.value)}>
              <option value="python">python</option>
              <option value="js">js (node)</option>
              <option value="bash">bash</option>
              <option value="txt">besedilo (samo knjiži)</option>
            </select>
          </label>
          <input
            style={{ marginLeft: 12, width: 320 }}
            placeholder="naslov (neobvezno)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <button style={{ marginLeft: 12 }} disabled={busy || code.trim().length === 0} onClick={() => void onRun()}>
            {busy ? "delam…" : "Izvedi in knjiži"}
          </button>
        </div>
        <textarea
          style={{ width: "100%", height: 260, fontFamily: "monospace" }}
          placeholder="prilepi kodo ali tekst…"
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
        <div style={{ color: "#555", fontSize: 12, marginTop: 4 }}>
          pravilo sortiranja: koda → <code>koda/&lt;jezik&gt;</code> · besedilo → <code>besedilo/vhod</code> ·
          ciljno poglavje lahko spremeniš:{" "}
          <input
            style={{ width: 220, fontFamily: "monospace" }}
            value={chapter}
            onChange={(e) => setChapter(e.target.value)}
            list="poglavja"
          />
          <datalist id="poglavja">
            {chapters.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>
      </div>

      {result && (
        <div style={box}>
          <strong>Rezultat izvedbe:</strong> exit {result.exitCode ?? "?"} · {result.durationMs} ms
          {result.timedOut && " · ČASOVNA OMEJITEV"}
          <pre style={{ maxHeight: 200, overflow: "auto", background: "#fff", padding: 8 }}>
            {result.stdout}
            {result.stderr ? `\n--- stderr ---\n${result.stderr}` : ""}
          </pre>
        </div>
      )}

      <div style={box}>
        <strong>Dnevnik:</strong>
        <pre style={{ maxHeight: 160, overflow: "auto", margin: 0 }}>
          {log.length > 0 ? log.join("\n") : "še nič — prilepi in pritisni »Izvedi in knjiži«"}
        </pre>
      </div>
    </div>
  );
}
