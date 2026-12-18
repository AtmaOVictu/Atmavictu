import { useCallback, useEffect, useState } from "react";

import { setTauriProjectRoot, tauriApi } from "./api";
import type { CelicePregled, DatotekaVsebina } from "./types";

const box: React.CSSProperties = {
  border: "1px solid #ccc",
  borderRadius: 6,
  padding: "10px 12px",
  margin: "8px 0",
  background: "#fafafa",
};
const h: React.CSSProperties = { margin: "2px 0 8px 0", fontSize: 15 };

function datotekaIzHash(): string | null {
  if (typeof window === "undefined") return null;
  const m = window.location.hash.match(/[?&]datoteka=([^&]*)/);
  return m ? decodeURIComponent(m[1]) : null;
}

/**
 * Okno ene celice znanja: prebere celotno datoteko celice (varno, znotraj projekta)
 * in prikaže naslov, opis, formulo, ključne besede in celotno vsebino.
 */
export function CelicaView() {
  const [root, setRoot] = useState<string | null>(null);
  const [datoteka, setDatoteka] = useState<string | null>(datotekaIzHash());
  const [vsebina, setVsebina] = useState<DatotekaVsebina | null>(null);
  const [celica, setCelica] = useState<CelicePregled["celice"][number] | null>(null);
  const [napaka, setNapaka] = useState<string | null>(null);

  const osvezi = useCallback(async () => {
    const r = await tauriApi.defaultProjectRoot();
    setRoot(r);
    setTauriProjectRoot(r);
    const d = datotekaIzHash();
    setDatoteka(d);
    if (!d) return;
    const rel = d.startsWith("canon/") ? d : `canon/${d}`;
    try {
      const [v, c] = await Promise.all([
        tauriApi.beriDatoteko(r, rel),
        tauriApi.celicePregled(r).catch(() => null),
      ]);
      setVsebina(v);
      setNapaka(null);
      if (c) {
        const ime = rel.replace(/^canon\//, "");
        setCelica(c.celice.find((x) => x.datoteka === ime) ?? null);
      }
    } catch (e) {
      setVsebina(null);
      setNapaka(String(e));
    }
  }, []);

  useEffect(() => {
    void osvezi();
    const onHash = () => void osvezi();
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [osvezi]);

  return (
    <div style={{ padding: 16, fontFamily: "sans-serif", maxWidth: 960 }}>
      <h1 style={{ fontSize: 19, margin: "0 0 4px 0" }}>Celica znanja{datoteka ? ` — ${datoteka}` : ""}</h1>
      <div style={{ color: "#555", marginBottom: 8 }}>projekt: {root ?? "…"} · branje celotne datoteke celice, lokalno</div>

      {napaka && (
        <div style={box}>
          <div style={{ color: "#a00" }}>Napaka: {napaka}</div>
        </div>
      )}

      {celica && (
        <div style={box}>
          <h2 style={h}>{celica.naslov || "(brez naslova)"}</h2>
          {celica.opis && <p style={{ margin: "4px 0", color: "#444" }}>{celica.opis}</p>}
          {celica.formula ? (
            <pre style={{ margin: "6px 0", padding: 8, background: "#f0f0f0", fontSize: 13 }}>{celica.formula}</pre>
          ) : (
            <div style={{ color: "#999", fontSize: 13 }}>brez formule (v datoteki ni zapisana)</div>
          )}
          {celica.kljucneBesede.length > 0 && (
            <div style={{ fontSize: 13, marginTop: 6 }}>
              ključne besede:{" "}
              {celica.kljucneBesede.map(([w, n]) => (
                <code key={w} style={{ marginRight: 8 }}>
                  {w} ×{n}
                </code>
              ))}
            </div>
          )}
        </div>
      )}

      <div style={box}>
        <h2 style={h}>Celotna vsebina datoteke</h2>
        {vsebina ? (
          <div>
            <div style={{ fontFamily: "monospace", fontSize: 12, color: "#555", marginBottom: 4 }}>
              {vsebina.pot} · {vsebina.velikost} B
              {vsebina.binarna ? " · binarna" : ""}
              {vsebina.presekano && vsebina.sporocilo ? ` · ${vsebina.sporocilo}` : ""}
            </div>
            {!vsebina.binarna && (
              <pre
                style={{
                  margin: 0,
                  padding: 10,
                  background: "#fff",
                  border: "1px solid #ddd",
                  maxHeight: 560,
                  overflow: "auto",
                  fontSize: 12,
                  whiteSpace: "pre-wrap",
                }}
              >
                {vsebina.vsebina || "(prazna datoteka)"}
              </pre>
            )}
          </div>
        ) : (
          !napaka && "nalagam…"
        )}
      </div>
    </div>
  );
}
