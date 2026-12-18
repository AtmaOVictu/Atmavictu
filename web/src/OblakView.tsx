import { useCallback, useEffect, useMemo, useState } from "react";

import { setTauriProjectRoot, tauriApi } from "./api";
import type { BesedePregled, CelicePregled } from "./types";

const box: React.CSSProperties = {
  border: "1px solid #ccc",
  borderRadius: 6,
  padding: "10px 12px",
  margin: "8px 0",
  background: "#fafafa",
};
const h: React.CSSProperties = { margin: "2px 0 8px 0", fontSize: 15 };

/**
 * Oblak ključnih besed iz celic znanja (canon): velikost črke je sorazmerna s
 * pogostostjo besede. Klik na besedo filtrira celice, ki jo vsebujejo;
 * klik na celico odpre njeno okno (branje celotne datoteke).
 */
export function OblakView() {
  const [root, setRoot] = useState<string | null>(null);
  const [besede, setBesede] = useState<BesedePregled | null>(null);
  const [celice, setCelice] = useState<CelicePregled | null>(null);
  const [izbranaBeseda, setIzbranaBeseda] = useState<string | null>(null);

  const osvezi = useCallback(async () => {
    const r = await tauriApi.defaultProjectRoot();
    setRoot(r);
    setTauriProjectRoot(r);
    const [b, c] = await Promise.all([tauriApi.besedePregled(r), tauriApi.celicePregled(r)]);
    setBesede(b);
    setCelice(c);
  }, []);

  useEffect(() => {
    void osvezi();
  }, [osvezi]);

  const maxCount = useMemo(() => (besede && besede.top.length > 0 ? besede.top[0][1] : 1), [besede]);

  const filtriraneCelice = useMemo(() => {
    if (!celice || !izbranaBeseda) return [];
    return celice.celice.filter((c) => c.kljucneBesede.some(([w]) => w === izbranaBeseda));
  }, [celice, izbranaBeseda]);

  return (
    <div style={{ padding: 16, fontFamily: "sans-serif", maxWidth: 1100 }}>
      <h1 style={{ fontSize: 19, margin: "0 0 4px 0" }}>Oblak besed — celice znanja</h1>
      <div style={{ color: "#555", marginBottom: 8 }}>
        projekt: {root ?? "…"} · klik na besedo filtrira celice · klik na celico odpre njeno okno
      </div>

      <div style={box}>
        <h2 style={h}>
          Oblak besed {besede ? `(${besede.top.length} unikatnih besed, skupaj {besede.skupajBesed})` : "…"}
        </h2>
        {besede ? (
          <div style={{ lineHeight: 2.1, wordBreak: "break-word" }}>
            {besede.top.map(([w, n]) => (
              <span
                key={w}
                onClick={() => setIzbranaBeseda(izbranaBeseda === w ? null : w)}
                title={`${w} ×${n}`}
                style={{
                  cursor: "pointer",
                  margin: "0 7px",
                  fontSize: 11 + Math.round(26 * (n / maxCount)),
                  fontWeight: n >= maxCount * 0.5 ? 700 : 400,
                  color: izbranaBeseda === w ? "#06c" : "#333",
                  textDecoration: izbranaBeseda === w ? "underline" : "none",
                }}
              >
                {w}
              </span>
            ))}
          </div>
        ) : (
          "nalagam…"
        )}
      </div>

      {izbranaBeseda && (
        <div style={box}>
          <h2 style={h}>
            Celice, ki vsebujejo besedo „{izbranaBeseda}“ ({filtriraneCelice.length})
          </h2>
          {filtriraneCelice.length === 0 ? (
            <div style={{ color: "#888" }}>Ni celice s to ključno besedo.</div>
          ) : (
            <table style={{ borderCollapse: "collapse", width: "100%" }}>
              <thead>
                <tr>
                  <th style={{ textAlign: "left", padding: "2px 10px 2px 0" }}>celica</th>
                  <th style={{ textAlign: "left", padding: "2px 10px 2px 0" }}>naslov</th>
                  <th style={{ textAlign: "left", padding: "2px 10px 2px 0" }}>okno</th>
                </tr>
              </thead>
              <tbody>
                {filtriraneCelice.map((c) => (
                  <tr key={c.datoteka}>
                    <td style={{ padding: "2px 10px 2px 0", fontFamily: "monospace", fontSize: 12 }}>{c.datoteka}</td>
                    <td style={{ padding: "2px 10px 2px 0" }}>{c.naslov || "(brez naslova)"}</td>
                    <td style={{ padding: "2px 10px 2px 0" }}>
                      <button type="button" onClick={() => void tauriApi.openCelicaWindow(`canon/${c.datoteka}`)}>
                        Odpri celico (okno)
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
