import { useCallback, useEffect, useState } from "react";

import { setTauriProjectRoot, tauriApi } from "./api";
import type { IgraPreveri, IgraStanje } from "./types";

const box: React.CSSProperties = {
  border: "1px solid #ccc",
  borderRadius: 6,
  padding: "10px 12px",
  margin: "8px 0",
  background: "#fafafa",
};
const h: React.CSSProperties = { margin: "2px 0 8px 0", fontSize: 15 };

/**
 * Igra "gojišče" (ward: ai stem cells): celice logike so zapečatene v LICENSE-OSNOVA.md,
 * poteze se zapisujejo hash-vezano v igra.jsonl. Brez AI, brez strežnika.
 */
export function IgraView() {
  const [root, setRoot] = useState<string | null>(null);
  const [stanje, setStanje] = useState<IgraStanje | null>(null);
  const [izbrane, setIzbrane] = useState<string[]>([]);
  const [dokazi, setDokazi] = useState<string[]>([]);
  const [pravilo, setPravilo] = useState("");
  const [sporocilo, setSporocilo] = useState<string | null>(null);
  const [preveri, setPreveri] = useState<IgraPreveri | null>(null);
  const [simulacija, setSimulacija] = useState<{ veljavna: boolean; napaka: string | null; predvidenHash: string | null } | null>(null);
  const [izbranaPoteza, setIzbranaPoteza] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const osvezi = useCallback(async () => {
    const r = await tauriApi.defaultProjectRoot();
    setRoot(r);
    setTauriProjectRoot(r);
    setStanje(await tauriApi.igraStanje(r));
  }, []);

  useEffect(() => {
    void osvezi();
  }, [osvezi]);

  const preklopiCelico = (c: string) => {
    setIzbrane((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]));
  };

  const zazisiPotezo = async () => {
    if (!root || busy) return;
    setBusy(true);
    setSporocilo(null);
    try {
      const res = await tauriApi.igraPoteza(root, izbrane, pravilo.trim(), izbrane.includes("dokaz") ? dokazi : undefined);
      setSporocilo(`Poteza #${res.poteza.seq} zapisana v verigo: ${res.veriga}. hash: ${res.poteza.hash.slice(0, 16)}…`);
      setIzbrane([]);
      setDokazi([]);
      setPravilo("");
      await osvezi();
    } catch (e) {
      setSporocilo(`Poteza zavrnjena: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const simuliraj = async () => {
    if (!root || busy) return;
    setBusy(true);
    setSimulacija(null);
    try {
      setSimulacija(await tauriApi.igraSimuliraj(root, izbrane, pravilo.trim(), izbrane.includes("dokaz") ? dokazi : undefined));
    } catch (e) {
      setSimulacija({ veljavna: false, napaka: e instanceof Error ? e.message : String(e), predvidenHash: null });
    } finally {
      setBusy(false);
    }
  };

  const preveriVerigo = async () => {
    if (!root || busy) return;
    setBusy(true);
    try {
      setPreveri(await tauriApi.igraPreveri(root));
    } finally {
      setBusy(false);
    }
  };

  const celice = stanje?.celice ?? [];
  const rabiti = ["pogoj", "posledica"];
  const hoceDokaz = izbrane.includes("dokaz");
  const lahkoZapisem =
    izbrane.length > 0 &&
    rabiti.every((r) => izbrane.includes(r)) &&
    pravilo.trim().length > 0 &&
    (!hoceDokaz || dokazi.length > 0);

  return (
    <div style={{ padding: 16, fontFamily: "sans-serif", maxWidth: 960 }}>
      <h1 style={{ fontSize: 19, margin: "0 0 4px 0" }}>Igra — gojišče (ward: ai stem cells)</h1>
      <div style={{ color: "#555", marginBottom: 8 }}>
        projekt: {root ?? "…"} · osnova: LICENSE-OSNOVA.md (zapečatena v LICENSE-MANIFEST) · veriga potez: igra.jsonl
      </div>

      <div style={box}>
        <h2 style={h}>Celice (zapečatene v osnovi)</h2>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {celice.map((c) => {
            const izbrana = izbrane.includes(c);
            return (
              <button
                key={c}
                type="button"
                onClick={() => preklopiCelico(c)}
                style={{
                  padding: "4px 10px",
                  borderRadius: 12,
                  border: izbrana ? "2px solid #0645ad" : "1px solid #999",
                  background: izbrana ? "#dbe9ff" : "#fff",
                  cursor: "pointer",
                }}
              >
                {c}
              </button>
            );
          })}
        </div>
        <div style={{ marginTop: 6, fontSize: 13, color: "#555" }}>
          poteza mora vsebovati vsaj celici <code>pogoj</code> in <code>posledica</code> (pravilo OSNOVE)
        </div>
      </div>

      {hoceDokaz && (
        <div style={box}>
          <h2 style={h}>Dokaz — izberi hash prejšnjih potez</h2>
          {(stanje?.poteze ?? []).length === 0 ? (
            <div style={{ color: "#555" }}>ni še potez za dokaz — najprej zapiši potezo brez celice "dokaz".</div>
          ) : (
            (stanje?.poteze ?? []).map((p) => (
              <label key={p.seq} style={{ display: "block", fontFamily: "monospace", fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={dokazi.includes(p.hash)}
                  onChange={(e) =>
                    setDokazi((prev) => (e.target.checked ? [...prev, p.hash] : prev.filter((h) => h !== p.hash)))
                  }
                />{" "}
                #{p.seq} {p.hash.slice(0, 16)}… ({p.pravilo.slice(0, 40)})
              </label>
            ))
          )}
        </div>
      )}

      <div style={box}>
        <h2 style={h}>Sestavi potezo (pravilo)</h2>
        <textarea
          value={pravilo}
          onChange={(e) => setPravilo(e.target.value)}
          rows={3}
          maxLength={500}
          placeholder="npr. če velja pogoj, potem velja posledica"
          style={{ width: "100%", boxSizing: "border-box", fontFamily: "monospace" }}
        />
        <div style={{ marginTop: 6, display: "flex", gap: 8, alignItems: "center" }}>
          <button type="button" disabled={!lahkoZapisem || busy} onClick={() => void zazisiPotezo()}>
            Zapiši potezo v verigo
          </button>
          <button type="button" disabled={izbrane.length === 0 || pravilo.trim().length === 0 || busy} onClick={() => void simuliraj()}>
            Simuliraj (brez zapisa)
          </button>
          <button type="button" disabled={busy} onClick={() => void preveriVerigo()}>
            Preveri verigo
          </button>
          {stanje && (
            <span>
              veriga: <strong style={{ color: stanje.veriga === "PASS" ? "green" : "red" }}>{stanje.veriga}</strong> · potez:{" "}
              {stanje.steviloPotez}
            </span>
          )}
        </div>
        {simulacija && (
          <div style={{ marginTop: 6 }}>
            Simulacija:{" "}
            <strong style={{ color: simulacija.veljavna ? "green" : "red" }}>
              {simulacija.veljavna ? "poteza bi bila VELJAVNA" : "poteza bi bila zavrnjena"}
            </strong>
            {simulacija.napaka && <div>razlog: {simulacija.napaka}</div>}
            {simulacija.predvidenHash && (
              <div style={{ fontFamily: "monospace", fontSize: 12 }}>predviden hash: {simulacija.predvidenHash.slice(0, 24)}… (veriga se ne spremeni)</div>
            )}
          </div>
        )}
        {sporocilo && <div style={{ marginTop: 6 }}>{sporocilo}</div>}
        {preveri && (
          <div style={{ marginTop: 6 }}>
            <strong style={{ color: preveri.status === "PASS" ? "green" : "red" }}>
              {preveri.status === "PASS" ? "VERIFY: PASS" : "VERIFY: FAIL"}
            </strong>{" "}
            (veriga: {preveri.veriga}, pečat OSNOVE: {preveri.osnovaPecat}, potez: {preveri.steviloPotez})
            {preveri.napake.length > 0 && (
              <ul style={{ margin: "4px 0 0 18px" }}>
                {preveri.napake.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <div style={box}>
        <h2 style={h}>Rast verige skozi čas (kumulativno število potez po occurredAt)</h2>
        {(stanje?.poteze ?? []).length < 2 ? (
          <div style={{ color: "#555" }}>graf rasti potrebuje vsaj 2 potezi.</div>
        ) : (
          (() => {
            const pts = (stanje?.poteze ?? [])
              .map((p) => ({ t: new Date(p.occurredAt).getTime(), n: p.seq }))
              .sort((a, b) => a.t - b.t);
            const t0 = pts[0]!.t;
            const t1 = pts[pts.length - 1]!.t;
            const span = Math.max(1, t1 - t0);
            const w = 640;
            const h = 90;
            const x = (t: number) => 30 + ((t - t0) / span) * (w - 60);
            const y = (n: number) => h - 20 - ((n - 1) / Math.max(1, pts.length - 1)) * (h - 40);
            const line = pts.map((p, i) => `${i === 0 ? "M" : "L"}${x(p.t)},${y(p.n)}`).join(" ");
            return (
              <svg width={w} height={h} style={{ border: "1px solid #ddd", background: "#fff", maxWidth: "100%" }}>
                <line x1={30} y1={h - 20} x2={w - 30} y2={h - 20} stroke="#999" />
                <line x1={30} y1={10} x2={30} y2={h - 20} stroke="#999" />
                <path d={line} fill="none" stroke="#0645ad" strokeWidth={2} />
                {pts.map((p, i) => (
                  <circle key={i} cx={x(p.t)} cy={y(p.n)} r={3} fill="#0645ad" />
                ))}
                <text x={30} y={h - 6} fontSize={10} fill="#555">{new Date(t0).toLocaleString()}</text>
                <text x={w - 30} y={h - 6} fontSize={10} fill="#555" textAnchor="end">{new Date(t1).toLocaleString()}</text>
                <text x={34} y={20} fontSize={10} fill="#555">potez: {pts.length}</text>
              </svg>
            );
          })()
        )}
      </div>

      <div style={box}>
        <h2 style={h}>Graf verige potez (klik na vozlišče za podrobnosti; puščice = dokaz)</h2>
        {(stanje?.poteze ?? []).length === 0 ? (
          <div style={{ color: "#555" }}>graf je prazen — še ni potez.</div>
        ) : (
          <div>
            <svg
              width={Math.max(640, (stanje?.poteze.length ?? 0) * 110 + 60)}
              height={120}
              style={{ border: "1px solid #ddd", background: "#fff", maxWidth: "100%" }}
            >
              {(stanje?.poteze ?? []).map((p, i) => {
                const x = 60 + i * 110;
                const y = 60;
                const izbrana = izbranaPoteza === p.seq;
                return (
                  <g key={p.seq}>
                    {(p.dokaz ?? []).map((d) => {
                      const j = (stanje?.poteze ?? []).findIndex((q) => q.hash === d);
                      if (j < 0) return null;
                      return <line key={d} x1={60 + j * 110} y1={60} x2={x} y2={60} stroke="#0645ad" strokeWidth={1.5} markerEnd="url(#arrow)" />;
                    })}
                    <defs>
                      <marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                        <path d="M0,0 L8,4 L0,8 z" fill="#0645ad" />
                      </marker>
                    </defs>
                    <circle
                      cx={x}
                      cy={y}
                      r={izbrana ? 16 : 12}
                      fill={izbrana ? "#ffd24d" : stanje?.veriga === "PASS" ? "#c8e6c9" : "#f8cbcb"}
                      stroke="#333"
                      style={{ cursor: "pointer" }}
                      onClick={() => setIzbranaPoteza(izbrana ? null : p.seq)}
                    />
                    <text x={x} y={y + 4} textAnchor="middle" fontSize={11}>#{p.seq}</text>
                    <text x={x} y={y + 32} textAnchor="middle" fontSize={10} fill="#555">{p.hash.slice(0, 6)}…</text>
                  </g>
                );
              })}
            </svg>
            {izbranaPoteza !== null && stanje && (
              <div style={{ marginTop: 6, fontSize: 13 }}>
                {(() => {
                  const p = stanje.poteze.find((q) => q.seq === izbranaPoteza);
                  if (!p) return null;
                  return (
                    <div>
                      <strong>#{p.seq}</strong> · {p.occurredAt} · celice: {p.celice.join(", ")} · pravilo: {p.pravilo} ·
                      hash: <code>{p.hash}</code> · previousHash: <code>{p.previousHash.slice(0, 16)}…</code> · dokaz:{" "}
                      {(p.dokaz ?? []).map((d) => d.slice(0, 8) + "…").join(", ") || "ni"}
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        )}
      </div>

      <div style={box}>
        <h2 style={h}>Veriga potez (igra.jsonl, hash-vezana)</h2>
        {(stanje?.poteze ?? []).length === 0 ? (
          <div style={{ color: "#555" }}>še ni potez — sestavi prvo zgoraj.</div>
        ) : (
          <table style={{ borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th style={{ textAlign: "left", padding: "2px 12px 2px 0" }}>#</th>
                <th style={{ textAlign: "left", padding: "2px 12px 2px 0" }}>celice</th>
                <th style={{ textAlign: "left", padding: "2px 12px 2px 0" }}>pravilo</th>
                <th style={{ textAlign: "left", padding: "2px 12px 2px 0" }}>hash</th>
                <th style={{ textAlign: "left", padding: "2px 12px 2px 0" }}>dokaz</th>
              </tr>
            </thead>
            <tbody>
              {(stanje?.poteze ?? []).map((p) => (
                <tr key={p.seq}>
                  <td style={{ padding: "2px 12px 2px 0" }}>{p.seq}</td>
                  <td style={{ padding: "2px 12px 2px 0" }}>{p.celice.join(", ")}</td>
                  <td style={{ padding: "2px 12px 2px 0" }}>{p.pravilo}</td>
                  <td style={{ padding: "2px 12px 2px 0", fontFamily: "monospace", fontSize: 12 }}>{p.hash.slice(0, 16)}…</td>
                  <td style={{ padding: "2px 12px 2px 0", fontFamily: "monospace", fontSize: 12 }}>
                    {(p.dokaz ?? []).map((d) => d.slice(0, 8) + "…").join(", ")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
