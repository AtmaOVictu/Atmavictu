import { useEffect, useState } from "react";

import { setTauriProjectRoot, tauriApi, workbenchApi } from "./api";
import type { RegisterSummary, WreathVerification, WorkbenchManifest } from "./types";

const box: React.CSSProperties = {
  border: "1px solid #ccc",
  borderRadius: 6,
  padding: "10px 12px",
  margin: "8px 0",
  background: "#fafafa",
};
const h: React.CSSProperties = { margin: "2px 0 8px 0", fontSize: 15 };
const cell: React.CSSProperties = { textAlign: "left", padding: "3px 14px 3px 0", verticalAlign: "top" };
const linkCell: React.CSSProperties = { ...cell, cursor: "pointer", color: "#0645ad" };
const onClick = (fn: () => void) => ({ onClick: () => void fn(), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter") fn(); }, role: "button", tabIndex: 0 });

/**
 * Mapa aplikacije: vse, kar Atmavictu počne, očitno mapirano in razloženo na enem mestu.
 * Živi podatki se preberejo lokalno (native ukazi / kratkoživi CLI klic).
 */
export function MapaView() {
  const [root, setRoot] = useState<string | null>(null);
  const [wreath, setWreath] = useState<WreathVerification | null>(null);
  const [reg, setReg] = useState<RegisterSummary | null>(null);
  const [manifest, setManifest] = useState<WorkbenchManifest | null>(null);

  useEffect(() => {
    (async () => {
      const r = await tauriApi.defaultProjectRoot();
      setRoot(r);
      setTauriProjectRoot(r);
      const [wv, rg, mf] = await Promise.all([
        tauriApi.verifyWreath(r),
        tauriApi.registerSummary(r),
        workbenchApi.getManifest(),
      ]);
      setWreath(wv);
      setReg(rg);
      setManifest(mf);
    })();
  }, []);

  return (
    <div style={{ padding: 16, fontFamily: "sans-serif", maxWidth: 960 }}>
      <h1 style={{ fontSize: 19, margin: "0 0 4px 0" }}>Mapa aplikacije — kaj počne Atmavictu in kako</h1>
      <div style={{ color: "#555", marginBottom: 8 }}>projekt: {root ?? "…"}</div>

      <div style={box}>
        <h2 style={h}>Zagon (edina datoteka za dvoklik)</h2>
        <table>
          <tbody>
            <tr><td style={cell}><code>atma-app.cmd</code></td><td style={cell}>odpre python kontrolno okno (brez njega ni zagona)</td></tr>
            <tr><td style={cell}><code>atma-gui.py</code></td><td style={cell}>kontrolno okno: preverjanje verige, gumbi za okna aplikacije, pregled bistva projekta</td></tr>
            <tr><td style={cell}><code>src-tauri/target/release/atmavictu.exe</code></td><td style={cell}>lokalna namizna aplikacija (vgrajen UI, brez strežnika, brez brskalnika)</td></tr>
          </tbody>
        </table>
      </div>

      <div style={box}>
        <h2 style={h}>Okna aplikacije</h2>
        <table>
          <tbody>
            <tr><td style={linkCell} {...onClick(() => void tauriApi.focusMainWindow())}>Glavno okno (delovna miza) — klik za ospredje</td><td style={cell}>knjižnica (viri), aktivna knjiga (drevo poglavij), vhodni teksti (zajem, odlomki, vstavitve), VBL primeri, lokalni terminal</td></tr>
            <tr><td style={linkCell} {...onClick(() => void tauriApi.openStructureWindow())}>Struktura — klik za okno</td><td style={cell}>mreža, s katero operiramo: venec pečatov, veriga dogodkov, mreža projekta, omrežje/strošek</td></tr>
            <tr><td style={linkCell} {...onClick(() => void tauriApi.openVnosWindow())}>Vnos kode — klik za okno</td><td style={cell}>prilepiš kodo/tekst → aplikacija izvede lokalno → knjiži v manifest → sortira v poglavje</td></tr>
            <tr><td style={linkCell} {...onClick(() => void tauriApi.openMapaWindow())}>Mapa (to okno)</td><td style={cell}>ta razlaga: kaj je kaj, kam gre kaj, katera pravila veljajo</td></tr>
          </tbody>
        </table>
      </div>

      <div style={box}>
        <h2 style={h}>Tok podatkov (vsak korak je zapisan in preverljiv)</h2>
        <div>
          <code style={{ cursor: "pointer", color: "#0645ad" }} {...onClick(() => void tauriApi.openVnosWindow())} title="Odpre okno Vnos kode">vir (incoming/*.txt)</code> → <code>vhodni tekst (book.workbench.json)</code> →{" "}
          <code>odlomek</code> → <code style={{ cursor: "pointer", color: "#0645ad" }} {...onClick(() => void tauriApi.openStructureWindow())} title="Odpre okno Struktura">vstavitev</code> → <code style={{ cursor: "pointer", color: "#0645ad" }} {...onClick(() => void tauriApi.openStructureWindow())} title="Odpre okno Struktura">poglavje (targetChapterPath)</code>
          <div style={{ marginTop: 4 }}>
            trenutno: vhodni teksti <strong>{manifest?.incomingTexts.length ?? "…"}</strong> · odlomki{" "}
            <strong>{manifest?.fragments.length ?? "…"}</strong> · vstavitve{" "}
            <strong>{manifest?.insertions.length ?? "…"}</strong> · poglavja{" "}
            <strong>{manifest?.chapters?.length ?? "…"}</strong>
          </div>
          <div style={{ marginTop: 4 }}>
            <span style={{ cursor: "pointer", color: "#0645ad" }} {...onClick(() => void tauriApi.openStructureWindow())} title="Odpre okno Struktura">veriga dogodkov (hash-vezana):</span> <strong>{reg?.vrstic ?? "…"} dogodkov</strong>, zadnji hash{" "}
            <code>{reg?.zadnjiHash ? reg.zadnjiHash.slice(0, 16) + "…" : "—"}</code> · <span style={{ cursor: "pointer", color: "#0645ad" }} {...onClick(() => void tauriApi.openStructureWindow())} title="Odpre okno Struktura">venec pečatov:</span>{" "}
            <strong>{wreath ? `${wreath.status} ${wreath.matched}/${wreath.total}` : "…"}</strong>
          </div>
        </div>
      </div>

      <div style={box}>
        <h2 style={h}>Pravila, kako je kaj določeno</h2>
        <table>
          <tbody>
            <tr><td style={cell}>sortiranje vnosa</td><td style={cell}>koda → <code>koda/&lt;jezik&gt;</code>, besedilo → <code>besedilo/vhod</code>; poglavje lahko izbereš sami (predlogi iz obstoječih)</td></tr>
            <tr><td style={cell}>izvajanje kode</td><td style={cell}>samo lokalno (python / node / bash), 30 s omejitev, koda do 1 MB, izhod do 100k znakov; besedilo se ne izvaja</td></tr>
            <tr><td style={cell}>omrežje in strošek</td><td style={cell}>promet samo 127.0.0.1 (kratkoživa zanka znotraj procesa), zunanje povezave 0, strošek 0 — ničesar ne gre na internet</td></tr>
            <tr><td style={cell}>veriga in pečati</td><td style={cell}>manifestni zapis <code>book.workbench.json</code> + hash-veriga <code>REGISTER-PREVERJANJ.jsonl</code> + venec pečatov <code>LICENSE-MANIFEST</code> (preverjanje ob zagonu in na zahtevo)</td></tr>
          </tbody>
        </table>
      </div>

      <div style={box}>
        <h2 style={h}>Kam kaj shranjuje aplikacija (v projektni mapi)</h2>
        <table>
          <tbody>
            <tr><td style={cell}><code>book.workbench.json</code></td><td style={cell}>manifest projekta: vhodni teksti, odlomki, vstavitve, poglavja, pojmi</td></tr>
            <tr><td style={cell}><code>incoming/*.txt</code></td><td style={cell}>zajeti viri (tudi tisto, kar prilepiš v oknu Vnos kode)</td></tr>
            <tr><td style={cell}><code>.atma/izvedbe/</code></td><td style={cell}>začasne datoteke ob izvajanju kode (po izvedbi počiščene)</td></tr>
            <tr><td style={cell}><code>REGISTER-PREVERJANJ.jsonl</code></td><td style={cell}>hash-vezana veriga dogodkov (VBL revizije)</td></tr>
            <tr><td style={cell}><code>LICENSE*</code></td><td style={cell}>licence in venec pečatov (zapečatene datoteke, preverjane z manifestom)</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
