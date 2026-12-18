import { useCallback, useEffect, useState } from "react";

import { AktivnaKnjigaPanel } from "./components/AktivnaKnjigaPanel";
import { KnjiznicaPanel } from "./components/KnjiznicaPanel";
import { ManifestStatusBar } from "./components/ManifestStatusBar";

import { PregledPanel } from "./components/PregledPanel";
import { VhodniTekstPanel } from "./components/VhodniTekstPanel";
import { WitnessesPanel } from "./components/WitnessesPanel";
import { VblCasesPanel } from "./components/VblCasesPanel";
import { LocalTerminalPanel } from "./components/LocalTerminalPanel";
import { tauriApi, workbenchApi } from "./api";
import type { SearchResult } from "./types";
import { useWorkbench } from "./useWorkbench";
import { StrukturaView } from "./StrukturaView";
import { VnosKodeView } from "./VnosKodeView";
import { MapaView } from "./MapaView";
import { IgraView } from "./IgraView";
import { DrevoView } from "./DrevoView";
import { OblakView } from "./OblakView";
import { CelicaView } from "./CelicaView";

export function App() {
  // Ločena okna tečejo v svojih oknih prek hash usmeritve
  if (typeof window !== "undefined" && window.location.hash.includes("struktura")) {
    return <StrukturaView />;
  }
  if (typeof window !== "undefined" && window.location.hash.includes("vnos")) {
    return <VnosKodeView />;
  }
  if (typeof window !== "undefined" && window.location.hash.includes("mapa")) {
    return <MapaView />;
  }
  if (typeof window !== "undefined" && window.location.hash.includes("igra")) {
    return <IgraView />;
  }
  if (typeof window !== "undefined" && window.location.hash.includes("drevo")) {
    return <DrevoView />;
  }
  if (typeof window !== "undefined" && window.location.hash.includes("oblak")) {
    return <OblakView />;
  }
  if (typeof window !== "undefined" && window.location.hash.includes("celica")) {
    return <CelicaView />;
  }

  const { manifest, verify, library, tree, extraLibrary, concepts, analysis, overview, error, isLoading, runAction, projectRoot, selectProject } = useWorkbench();

  const [tema, setTema] = useState<string>(() => (typeof localStorage !== "undefined" && localStorage.getItem("atma-tema")) || "svetla");
  const [iskanje, setIskanje] = useState("");
  const [zadetki, setZadetki] = useState<SearchResult | null>(null);

  useEffect(() => {
    document.body.classList.toggle("dark", tema === "temna");
    try { localStorage.setItem("atma-tema", tema); } catch { /* ni pomembno */ }
  }, [tema]);

  const poisci = useCallback(async () => {
    if (!projectRoot || iskanje.trim().length === 0) { setZadetki(null); return; }
    setZadetki(await tauriApi.poisciVse(projectRoot, iskanje.trim()));
  }, [projectRoot, iskanje]);

  const openProject = useCallback(async () => {
    const selected = await tauriApi.openFolder();
    if (selected) { await selectProject(selected); }
  }, [selectProject]);

  const draftFragments = manifest?.fragments.filter((fragment) => fragment.status === "draft") ?? [];
  const insertions = manifest?.insertions ?? [];

  return (
    <div className="workbench">
      <header className="project-bar">
        {projectRoot ? (
          <>
            <span className="project-label">Projekt:</span>
            <span className="project-path">{projectRoot}</span>
            <button
              type="button"
              className="link-button"
              onClick={openProject}
              title="Spremeni projekt"
            >
                          Spremeni
            </button>
          </>
        ) : (
          <button type="button" className="primary-button" onClick={openProject}>
            Izberi projektno mapo
          </button>
        )}
        <button
          type="button"
          className="link-button"
          style={{ marginLeft: 12 }}
          onClick={() => void tauriApi.openStructureWindow()}
          title="Svoje okno: struktura (mreža) projekta"
        >
          Struktura (svoje okno)
        </button>
        <button
          type="button"
          className="link-button"
          style={{ marginLeft: 12 }}
          onClick={() => void tauriApi.openVnosWindow()}
          title="Svoje okno: prilepi kodo/tekst, aplikacija izvede, knjiži in sortira"
        >
          Vnos kode (svoje okno)
        </button>
        <button
          type="button"
          className="link-button"
          style={{ marginLeft: 12 }}
          onClick={() => void tauriApi.openMapaWindow()}
          title="Svoje okno: mapa aplikacije (kaj počne in kako)"
        >
          Mapa (svoje okno)
        </button>
        <button
          type="button"
          className="link-button"
          style={{ marginLeft: 12 }}
          onClick={() => void tauriApi.openIgraWindow()}
          title="Svoje okno: igra gojišče (ward: ai stem cells), hash-vezane poteze"
        >
          Igra - gojišče (svoje okno)
        </button>
        <input
          type="text"
          value={iskanje}
          onChange={(e) => setIskanje(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") void poisci(); }}
          placeholder="Išči čez vse (canon, manifest, register, igra)…"
          style={{ marginLeft: 12, padding: "3px 8px", minWidth: 260 }}
        />
        <button type="button" className="link-button" style={{ marginLeft: 6 }} onClick={() => void poisci()}>
          Išči
        </button>
        <button
          type="button"
          className="link-button"
          style={{ marginLeft: 12 }}
          onClick={() => setTema(tema === "temna" ? "svetla" : "temna")}
          title="Preklopi temo"
        >
          Tema: {tema === "temna" ? "temna" : "svetla"}
        </button>
      </header>
      {zadetki && (
        <div className="search-results">
          <strong>{zadetki.stevilo}</strong> zadetkov za „{iskanje}“:
          <ul>
            {zadetki.zadetki.slice(0, 50).map((z, i) => (
              <li key={i}>
                <code>{z.vir}</code> · <code>{z.pot}</code> — {z.predogled}
              </li>
            ))}
          </ul>
        </div>
      )}
      <ManifestStatusBar manifest={manifest} verify={verify} error={error} />
      <PregledPanel overview={overview} extraLibrary={extraLibrary} onChanged={() => void runAction(async () => undefined)} />
      <main className="panes">
        <KnjiznicaPanel
          projectRoot={projectRoot}
          library={library}
          extraLibrary={extraLibrary}
          onCapture={(input) => runAction(() => workbenchApi.captureIncoming(input))}
        />
        <AktivnaKnjigaPanel
          tree={tree}
          draftFragments={draftFragments}
          insertions={insertions}
          onInsert={(input) => runAction(() => workbenchApi.insertFragment(input))}
          onUpdateInsertion={(id, input) => runAction(() => workbenchApi.updateInsertion(id, input))}
        />
        <VhodniTekstPanel
          incomingTexts={manifest?.incomingTexts ?? []}
          fragments={manifest?.fragments ?? []}
          concepts={concepts}
          overview={overview}
          analysis={analysis}
          onStartProcessing={(id) => runAction(() => workbenchApi.startProcessingIncoming(id))}
          onArchiveIncoming={(id) => runAction(() => workbenchApi.archiveIncoming(id))}
          onCreateFragment={(input) => runAction(() => workbenchApi.createFragment(input))}
          onArchiveFragment={(id) => runAction(() => workbenchApi.archiveFragment(id))}
          onRenameIncoming={(id, title) => runAction(() => workbenchApi.updateIncomingText(id, { title }))}
          onUpdateFragment={(id, input) => runAction(() => workbenchApi.updateFragment(id, input))}
          onAddConcept={(label) => runAction(() => workbenchApi.addConcept({ label }))}
          onSuggest={(text) => workbenchApi.suggestFragment(text)}
          onIndexFragments={() => runAction(() => workbenchApi.indexFragments())}
          onSemanticSearch={(query) => workbenchApi.semanticSearch(query)}
        />
      </main>
      <VblCasesPanel projectRoot={projectRoot} />
      {projectRoot && <LocalTerminalPanel projectRoot={projectRoot} manifest={manifest} />}
      <WitnessesPanel projectRoot={projectRoot} />
    </div>
  );
}
