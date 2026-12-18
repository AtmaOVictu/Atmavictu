import { Fragment, useEffect, useState } from "react";

import { setTauriProjectRoot, tauriApi } from "./api";
import type { BesedePregled, CelicaPregled, IgraPreveri, IgraStanje, ManifestValidationResult, RegisterSummary, WreathDriftResult, WreathVerification, WorkbenchManifest } from "./types";

const box: React.CSSProperties = {
  border: "1px solid #ccc",
  borderRadius: 6,
  padding: "10px 12px",
  margin: "8px 0",
  background: "#fafafa",
};

const cell: React.CSSProperties = { textAlign: "left", padding: "3px 14px 3px 0", verticalAlign: "top" };
const h: React.CSSProperties = { margin: "4px 0 8px 0", fontSize: 15 };

/**
 * Lastno okno aplikacije: struktura (mreža), s katero operiramo.
 * Vse podatke prebere lokalno (native ukazi / kratkoživi CLI klic), brez zunanjega omrežja.
 */
export function StrukturaView() {
  const [root, setRoot] = useState<string | null>(null);
  const [wreath, setWreath] = useState<WreathVerification | null>(null);
  const [drift, setDrift] = useState<WreathDriftResult | null>(null);
  const [reg, setReg] = useState<RegisterSummary | null>(null);
  const [manifest, setManifest] = useState<WorkbenchManifest | null>(null);
  const [verify, setVerify] = useState<ManifestValidationResult | null>(null);
  const [igra, setIgra] = useState<IgraStanje | null>(null);
  const [igraPrev, setIgraPrev] = useState<IgraPreveri | null>(null);
  const [celice, setCelice] = useState<CelicaPregled | null>(null);
  const [besede, setBesede] = useState<BesedePregled | null>(null);
  const [besedaQuery, setBesedaQuery] = useState("");
  const [razsirjena, setRazsirjena] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const r = await tauriApi.defaultProjectRoot();
        setRoot(r);
        setTauriProjectRoot(r);
        const [wv, dr, rg, mf, vr, ig, ip, ce, be] = await Promise.all([
          tauriApi.verifyWreath(r),
          tauriApi.detectDrift(r),
          tauriApi.registerSummary(r),
          tauriApi.readManifest(r),
          tauriApi.verifyManifest(r),
          tauriApi.igraStanje(r).catch(() => null),
          tauriApi.igraPreveri(r).catch(() => null),
          tauriApi.celicePregled(r).catch(() => null),
          tauriApi.besedePregled(r).catch(() => null),
        ]);
        setWreath(wv);
        setDrift(dr);
        setReg(rg);
        setManifest(mf);
        setVerify(vr);
        setIgra(ig);
        setIgraPrev(ip);
        setCelice(ce);
        setBesede(be);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    })();
  }, []);

  const poisciBesede = async () => {
    if (!root) return;
    setBesede(await tauriApi.besedePregled(root, besedaQuery.trim() || undefined));
  };

  const insertions = manifest?.insertions ?? [];
  const fragmentsById = new Map((manifest?.fragments ?? []).map((f) => [f.id, f]));
  const incomingById = new Map((manifest?.incomingTexts ?? []).map((i) => [i.id, i]));

  return (
    <div style={{ padding: 16, fontFamily: "sans-serif", maxWidth: 960 }}>
      <h1 style={{ fontSize: 19, margin: "0 0 4px 0" }}>Struktura — mreža, s katero operira aplikacija</h1>
      <div style={{ color: "#555", marginBottom: 8 }}>projekt: {root ?? "…"}</div>
      {error && <div style={{ ...box, borderColor: "#c00", color: "#c00" }}>napaka: {error}</div>}

      <div style={box}>
        <h2 style={h}>Venec pečatov (wreath — LICENSE-MANIFEST)</h2>
        {wreath ? (
          <div>
            status: <strong>{wreath.status}</strong> · zadetkov {wreath.matched}/{wreath.total} ·
            drift: <strong>{drift?.drift ? "DA" : "NE"}</strong> · veriga manifestov:{" "}
            <strong>{verify?.isValid ? "VELJAVNA" : "NEVELJAVNA"}</strong>
          </div>
        ) : (
          "nalagam…"
        )}
      </div>

      <div style={box}>
        <h2 style={h}>Veriga dogodkov (REGISTER-PREVERJANJ.jsonl, hash-vezana)</h2>
        {reg ? (
          <div>
            dogodkov: <strong>{reg.vrstic}</strong> · zadnji hash:{" "}
            <code>{reg.zadnjiHash ? reg.zadnjiHash.slice(0, 16) + "…" : "ni dogodka"}</code>
            <div style={{ marginTop: 4 }}>
              {reg.poVrsti.map(([k, v]) => (
                <span key={k} style={{ marginRight: 12 }}>
                  {k} ×{v}
                </span>
              ))}
            </div>
          </div>
        ) : (
          "nalagam…"
        )}
      </div>

      <div style={box}>
        <h2 style={h}>Besede — zbiranje in luščenje besed iz datotek (canon)</h2>
        {besede ? (
          <div>
            skupaj besed: <strong>{besede.skupajBesed}</strong> · unikatnih: <strong>{besede.unikatnih}</strong> · datotek prebranih: <strong>{besede.datotekPrebranih}</strong>
            {besede.datotekPresekanih > 0 && <span style={{ color: "#a00" }}> · presekanih datotek: {besede.datotekPresekanih}</span>}
            {besede.presekano && <span style={{ color: "#a00" }}> · seznam je bil skrajšan na limit</span>}
            <div style={{ margin: "6px 0", display: "flex", gap: 6 }}>
              <input
                type="text"
                value={besedaQuery}
                onChange={(e) => setBesedaQuery(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") void poisciBesede(); }}
                placeholder="išči besedo (npr. energija)…"
                style={{ padding: "3px 8px", minWidth: 220 }}
              />
              <button type="button" onClick={() => void poisciBesede()}>Išči besedo</button>
            </div>
            {besede.zadetki.length > 0 && (
              <div style={{ marginBottom: 6 }}>
                zadetki besed ({besede.prikazanihZadetkov} od {besede.vsehZadetkov}):{" "}
                {besede.zadetki.map(([w, n]) => (
                  <code key={w} style={{ marginRight: 8 }}>{w} ×{n}</code>
                ))}
              </div>
            )}
            {besede.vrstice.length > 0 && (
              <div style={{ marginBottom: 6, fontSize: 13, maxHeight: 320, overflow: "auto" }}>
                vrstice ({besede.prikazanihVrstic} od {besede.vsehVrstic}):
                {besede.vrstice.map((v, i) => (
                  <div key={i}>
                    <code>{v.datoteka}:{v.vrstica}</code> — {v.predogled}
                  </div>
                ))}
              </div>
            )}
            <div style={{ fontSize: 13, color: "#555" }}>
              vse besede po pogostosti ({besede.top.length}):{" "}
              {besede.top.map(([w, n]) => (
                <code key={w} style={{ marginRight: 8 }}>{w} ×{n}</code>
              ))}
            </div>
          </div>
        ) : (
          "nalagam…"
        )}
      </div>

      <div style={box}>
        <h2 style={h}>Celice znanja (canon) — vsaka celica nosi naslov, opis in formulo, kolikor je zapisano</h2>
        {celice ? (
          <div>
            celic: <strong>{celice.stevilo}</strong>
            <table style={{ marginTop: 6, borderCollapse: "collapse", width: "100%" }}>
              <thead>
                <tr>
                  <th style={{ textAlign: "left", padding: "2px 10px 2px 0" }}>celica (datoteka)</th>
                  <th style={{ textAlign: "left", padding: "2px 10px 2px 0" }}>naslov</th>
                  <th style={{ textAlign: "left", padding: "2px 10px 2px 0" }}>opis (slovarski)</th>
                  <th style={{ textAlign: "left", padding: "2px 10px 2px 0" }}>formula</th>
                  <th style={{ textAlign: "left", padding: "2px 10px 2px 0" }}>ključne besede</th>
                </tr>
              </thead>
              <tbody>
                {celice.celice.map((c) => (
                  <Fragment key={c.datoteka}>
                    <tr
                      style={{ cursor: "pointer" }}
                      onClick={() => setRazsirjena(razsirjena === c.datoteka ? null : c.datoteka)}
                      title="klik za razširitev"
                    >
                      <td style={{ padding: "2px 10px 2px 0", fontFamily: "monospace", fontSize: 12 }}>{c.datoteka}</td>
                      <td style={{ padding: "2px 10px 2px 0" }}><strong>{c.naslov || "(brez naslova)"}</strong></td>
                      <td style={{ padding: "2px 10px 2px 0", color: "#555" }}>{c.opis || "—"}</td>
                      <td style={{ padding: "2px 10px 2px 0", fontFamily: "monospace", fontSize: 12 }}>
                        {c.formula ? c.formula : <span style={{ color: "#999" }}>brez formule</span>}
                      </td>
                      <td style={{ padding: "2px 10px 2px 0", fontSize: 12 }}>
                        {c.kljucneBesede.map(([w, n]) => (
                          <code key={w} style={{ marginRight: 6 }}>{w} ×{n}</code>
                        ))}
                        <button
                          type="button"
                          style={{ marginLeft: 8, fontSize: 11 }}
                          onClick={(e) => {
                            e.stopPropagation();
                            void tauriApi.openCelicaWindow(`canon/${c.datoteka}`);
                          }}
                        >
                          Odpri v oknu
                        </button>
                      </td>
                    </tr>
                    {razsirjena === c.datoteka && (
                      <tr>
                        <td colSpan={5} style={{ padding: "4px 10px 8px 0" }}>
                          <pre style={{ margin: 0, padding: 8, background: "#f0f0f0", maxHeight: 260, overflow: "auto", fontSize: 12 }}>
                            {c.opis ? `${c.naslov}

${c.opis}` : c.naslov}
                            {c.formula ? `

formula: ${c.formula}` : ""}
                            {`

(datoteka: ${c.datoteka}, ${c.vrstic} vrstic — polno vsebino preberi z ukazom canon / read_canon_file)`}
                          </pre>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          "nalagam…"
        )}
      </div>

      <div style={box}>
        <h2 style={h}>Igra — gojišče (veriga potez igra.jsonl + pečat LICENSE-OSNOVA.md)</h2>
        {igra && igraPrev ? (
          <div>
            veriga potez: <strong style={{ color: igra.veriga === "PASS" ? "green" : "red" }}>{igra.veriga}</strong> ·
            potez: <strong>{igra.steviloPotez}</strong> · zadnji hash:{" "}
            <code>{igra.zadnjiHash ? igra.zadnjiHash.slice(0, 16) + "…" : "ni potez"}</code> · pečat OSNOVE:{" "}
            <strong>{igraPrev.osnovaPecat}</strong>
            {igra.poteze.length > 0 && (
              <table style={{ marginTop: 6, borderCollapse: "collapse" }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: "left", padding: "2px 10px 2px 0" }}>#</th>
                    <th style={{ textAlign: "left", padding: "2px 10px 2px 0" }}>pravilo</th>
                    <th style={{ textAlign: "left", padding: "2px 10px 2px 0" }}>celice</th>
                    <th style={{ textAlign: "left", padding: "2px 10px 2px 0" }}>dokaz</th>
                    <th style={{ textAlign: "left", padding: "2px 10px 2px 0" }}>hash</th>
                  </tr>
                </thead>
                <tbody>
                  {igra.poteze.slice(-10).map((p) => (
                    <tr key={p.seq}>
                      <td style={{ padding: "2px 10px 2px 0" }}>{p.seq}</td>
                      <td style={{ padding: "2px 10px 2px 0" }}>{p.pravilo}</td>
                      <td style={{ padding: "2px 10px 2px 0" }}>{p.celice.join(", ")}</td>
                      <td style={{ padding: "2px 10px 2px 0", fontFamily: "monospace", fontSize: 12 }}>
                        {(p.dokaz ?? []).map((d) => d.slice(0, 8) + "…").join(", ")}
                      </td>
                      <td style={{ padding: "2px 10px 2px 0", fontFamily: "monospace", fontSize: 12 }}>{p.hash.slice(0, 16)}…</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        ) : (
          "igra ni na voljo (ni LICENSE-OSNOVA.md)"
        )}
      </div>

      <div style={box}>
        <h2 style={h}>Mreža projekta (vir → odlomek → vstavitev → poglavje)</h2>
        {manifest ? (
          <div>
            vhodni teksti: <strong>{manifest.incomingTexts.length}</strong> · odlomki:{" "}
            <strong>{manifest.fragments.length}</strong> · vstavitve: <strong>{insertions.length}</strong> ·
            poglavja: <strong>{(manifest.chapters ?? []).length}</strong>
            {insertions.length > 0 && (
              <table style={{ marginTop: 6, borderCollapse: "collapse" }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: "left", padding: "2px 10px 2px 0" }}>vstavitev</th>
                    <th style={{ textAlign: "left", padding: "2px 10px 2px 0" }}>odlomek</th>
                    <th style={{ textAlign: "left", padding: "2px 10px 2px 0" }}>vir</th>
                    <th style={{ textAlign: "left", padding: "2px 10px 2px 0" }}>ciljno poglavje</th>
                  </tr>
                </thead>
                <tbody>
                  {insertions.map((ins) => {
                    const frag = fragmentsById.get(ins.fragmentId);
                    const inc = frag ? incomingById.get(frag.incomingTextId) : undefined;
                    return (
                      <tr key={ins.id}>
                        <td style={{ padding: "2px 10px 2px 0" }}>{ins.id}</td>
                        <td style={{ padding: "2px 10px 2px 0" }}>{ins.fragmentId}</td>
                        <td style={{ padding: "2px 10px 2px 0" }}>{inc?.id ?? "?"}</td>
                        <td style={{ padding: "2px 10px 2px 0" }}>{ins.targetChapterPath}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        ) : (
          "nalagam…"
        )}
      </div>


      <div style={box}>
        <h2 style={h}>Zadnji vnosi (klik → Vnos kode za revizijo)</h2>
        {manifest && manifest.incomingTexts.length > 0 ? (
          <table>
            <thead>
              <tr>
                <th style={cell}>vnos</th>
                <th style={cell}>naslov</th>
                <th style={cell}>status</th>
                <th style={cell}>odlomki</th>
                <th style={cell}>vstavitve</th>
              </tr>
            </thead>
            <tbody>
              {[...manifest.incomingTexts].reverse().slice(0, 10).map((inc) => {
                const frags = manifest.fragments.filter((f) => f.incomingTextId === inc.id);
                const ins = manifest.insertions.filter((i) => frags.some((f) => f.id === i.fragmentId));
                return (
                  <tr
                    key={inc.id}
                    style={{ cursor: "pointer" }}
                    onClick={() => void tauriApi.openVnosWindow(inc.id)}
                    title="Odpre Vnos kode s predizbranim vnosom"
                  >
                    <td style={cell}><code>{inc.id}</code></td>
                    <td style={cell}>{inc.title ?? "?"}</td>
                    <td style={cell}>{inc.status}</td>
                    <td style={cell}>{frags.length}</td>
                    <td style={cell}>{ins.length}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          "še ni vnosov — ustvari jih v oknu Vnos kode"
        )}
      </div>

      <div style={box}>
        <h2 style={h}>Omrežje in strošek</h2>
        <div>
          promet aplikacije: <strong>samo 127.0.0.1</strong> (kratkoživa povratna zanka znotraj istega procesa pri
          vsakem klicu delovnega toka) · zunanje povezave: <strong>0</strong> (izmerjeno: grep čez web/src,
          src-tauri/src, atma-gui.py, atma-app.cmd — noben zunanji URL) · neobvezne lokalne storitve (Ollama
          localhost:11434, Qdrant localhost:6333) so privzeto lokalne in če niso dosegljive, funkcije mirno
          preskočijo · <strong>strošek: 0 — aplikacija ne kliče nobenega zunanjega ali plačljivega API-ja</strong>
        </div>
      </div>
    </div>
  );
}
