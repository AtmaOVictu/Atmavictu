import { useCallback, useEffect, useState } from "react";

import { setTauriProjectRoot, tauriApi } from "./api";
import type { DatotekaVsebina, DrevoPregled, DrevoVozlisce } from "./types";

const box: React.CSSProperties = {
  border: "1px solid #ccc",
  borderRadius: 6,
  padding: "10px 12px",
  margin: "8px 0",
  background: "#fafafa",
};
const h: React.CSSProperties = { margin: "2px 0 8px 0", fontSize: 15 };

function fmtVelikost(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function Vozlisce({
  vozlisce,
  globina,
  onIzberiDatoteko,
  izbrana,
}: {
  vozlisce: DrevoVozlisce;
  globina: number;
  onIzberiDatoteko: (pot: string) => void;
  izbrana: string | null;
}) {
  if (vozlisce.vrsta === "datoteka") {
    return (
      <div
        style={{
          paddingLeft: globina * 14,
          cursor: "pointer",
          fontFamily: "monospace",
          fontSize: 12,
          background: izbrana === vozlisce.pot ? "#d0e4ff" : undefined,
        }}
        onClick={() => onIzberiDatoteko(vozlisce.pot)}
        title={vozlisce.pot}
      >
        {vozlisce.ime} <span style={{ color: "#888" }}>({fmtVelikost(vozlisce.velikost ?? 0)})</span>
      </div>
    );
  }
  return (
    <details open={globina < 2} style={{ paddingLeft: globina * 14 }}>
      <summary style={{ cursor: "pointer", fontSize: 12, fontWeight: 600 }}>
        {vozlisce.ime}/ {vozlisce.globinaPresecena ? <span style={{ color: "#a00" }}>(globina presežena)</span> : null}
      </summary>
      {(vozlisce.otroci ?? []).map((o) => (
        <Vozlisce key={o.pot} vozlisce={o} globina={globina + 1} onIzberiDatoteko={onIzberiDatoteko} izbrana={izbrana} />
      ))}
    </details>
  );
}

/**
 * Drevo projekta (kot na GitHubu) + branje dokumentov: klik na datoteko odpre
 * njeno vsebino v stranskem panoju. Vse lokalno, brez strežnika.
 */
export function DrevoView() {
  const [root, setRoot] = useState<string | null>(null);
  const [drevo, setDrevo] = useState<DrevoPregled | null>(null);
  const [izbrana, setIzbrana] = useState<string | null>(null);
  const [vsebina, setVsebina] = useState<DatotekaVsebina | null>(null);
  const [napaka, setNapaka] = useState<string | null>(null);

  const osvezi = useCallback(async () => {
    const r = await tauriApi.defaultProjectRoot();
    setRoot(r);
    setTauriProjectRoot(r);
    setDrevo(await tauriApi.drevoProjekta(r));
  }, []);

  useEffect(() => {
    void osvezi();
  }, [osvezi]);

  const izberiDatoteko = useCallback(
    async (pot: string) => {
      if (!root) return;
      setIzbrana(pot);
      setNapaka(null);
      try {
        setVsebina(await tauriApi.beriDatoteko(root, pot));
      } catch (e) {
        setVsebina(null);
        setNapaka(String(e));
      }
    },
    [root],
  );

  return (
    <div style={{ padding: 16, fontFamily: "sans-serif", maxWidth: 1200 }}>
      <h1 style={{ fontSize: 19, margin: "0 0 4px 0" }}>Drevo projekta — branje dokumentov</h1>
      <div style={{ color: "#555", marginBottom: 8 }}>
        projekt: {root ?? "…"} · klik na datoteko odpre vsebino (lokalno, brez strežnika)
      </div>

      <div style={box}>
        <h2 style={h}>
          Drevo {drevo ? `(${drevo.steviloVozlisc} vozlišč${drevo.presekano ? ", deloma presekano" : ""})` : "…"}
        </h2>
        <div style={{ display: "flex", gap: 16, alignItems: "flex-start" }}>
          <div style={{ flex: 1, minWidth: 280, maxHeight: 640, overflow: "auto", border: "1px solid #ddd", padding: 6 }}>
            {drevo ? <Vozlisce vozlisce={drevo.drevo} globina={0} onIzberiDatoteko={izberiDatoteko} izbrana={izbrana} /> : "nalagam…"}
          </div>
          <div style={{ flex: 2, minWidth: 320 }}>
            {napaka && <div style={{ color: "#a00" }}>Napaka: {napaka}</div>}
            {vsebina ? (
              <div>
                <div style={{ fontFamily: "monospace", fontSize: 12, color: "#555", marginBottom: 4 }}>
                  {vsebina.pot} · {fmtVelikost(vsebina.velikost)}
                  {vsebina.binarna ? " · binarna datoteka (vsebina ni prikazana)" : ""}
                  {vsebina.presekano && vsebina.sporocilo ? ` · ${vsebina.sporocilo}` : ""}
                </div>
                {!vsebina.binarna && (
                  <pre
                    style={{
                      margin: 0,
                      padding: 10,
                      background: "#fff",
                      border: "1px solid #ddd",
                      maxHeight: 620,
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
              <div style={{ color: "#888" }}>Izberi datoteko v drevesu, da prebereš vsebino.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
