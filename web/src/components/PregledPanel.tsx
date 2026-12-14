import { useState } from "react";

import { workbenchApi } from "../api";

import type { ExtraLibraryEntry, Overview } from "../types";

interface Props {
  overview: Overview | null;
  extraLibrary: ExtraLibraryEntry[] | null;
  onChanged: () => void;
}

/**
 * Pregled znanja: človeški pogled na bazo — koliko je česa, kaj je novo,
 * in "defragmentiraj": iz najdenih odlomkov sestavi novo poglavje (celoto).
 */
export function PregledPanel({ overview, extraLibrary, onChanged }: Props) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Array<{ fragmentId: string; title?: string; text: string; score: number }> | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function search() {
    if (!query.trim()) return;
    setBusy(true);
    setNote(null);
    try {
      const r = await workbenchApi.semanticSearch(query.trim(), 8);
      setResults(r.results);
      setNote(
        r.results.length > 0
          ? `Našel sem ${r.results.length} odlomkov, ki ustrezajo vprašanju.`
          : "Ni zadetkov — poskusi z drugimi besedami.",
      );
    } catch {
      setNote("Semantično iskanje še ni na voljo — najprej klikni »Indeksiraj odlomke«.");
    } finally {
      setBusy(false);
    }
  }

  async function assemble() {
    if (!results || results.length === 0) return;
    setBusy(true);
    setNote(null);
    try {
      const slug = query.trim().slice(0, 40).replace(/[^a-zA-Z0-9čšžČŠŽ _-]/g, "").replace(/\s+/g, "-").toLowerCase() || "znanje";
      const chapter = `rekrea/${Date.now()}-${slug}.md`;
      await workbenchApi.bulkInsert(results.map((r) => ({ fragmentId: r.fragmentId, targetChapterPath: chapter })));
      setNote(`Novo poglavje ustvarjeno: ${chapter} — ${results.length} odlomkov je defragmentiranih in sestavljenih v novo celoto. Preberi ga v Knjižnici.`);
      onChanged();
    } catch (e) {
      setNote(`Sestavljanje ni uspelo: ${e instanceof Error ? e.message : "neznana napaka"}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="pane">
      <h2>Pregled znanja</h2>
      {overview && (
        <p>
          Vhodnih besedil: <strong>{overview.incomingTotal}</strong> · odlomkov: <strong>{overview.fragmentTotal}</strong> ·
          vstavitev: <strong>{overview.insertionTotal}</strong> · pojmov: <strong>{overview.conceptTotal}</strong> · poglavij:{" "}
          <strong>{overview.chapters.length}</strong>
          {extraLibrary ? (
            <> · datotek v knjižnici znanja: <strong>{extraLibrary.length}</strong></>
          ) : null}
        </p>
      )}
      <p>Vsaka nova datoteka, ki jo zajameš, poveča bazo znanja — koherenca se preveri ob vsakem zagonu.</p>
      <div className="bundle-actions">
        <input
          aria-label="Vprašanje za znanje"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Vprašaj znanje (npr.: kaj je koherenca?)"
        />
        <button type="button" onClick={search} disabled={busy}>Išči po znanju</button>
        <button type="button" onClick={() => void workbenchApi.indexFragments().then(() => onChanged())} disabled={busy}>
          Indeksiraj odlomke
        </button>
      </div>
      {note && <p>{note}</p>}
      {results && results.length > 0 && (
        <>
          <ul>
            {results.map((r) => (
              <li key={r.fragmentId}>
                {r.title ?? r.fragmentId} (relevantnost {Math.round(r.score * 100)} %)
              </li>
            ))}
          </ul>
          <button type="button" className="primary-button" onClick={assemble} disabled={busy}>
            Defragmentiraj in ustvari novo poglavje iz teh odlomkov
          </button>
        </>
      )}
    </section>
  );
}
