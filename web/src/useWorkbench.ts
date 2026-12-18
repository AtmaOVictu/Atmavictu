import { useCallback, useEffect, useState } from "react";

import { isTauri, setTauriProjectRoot, WorkbenchApiError, tauriApi, workbenchApi } from "./api";
import type {
  ConceptWithCount,
  ExtraLibraryEntry,
  LibraryEntry,
  ManifestValidationResult,
  Overview,
  SourceAnalysis,
  TreeEntry,
  WreathReport,
  WreathVerification,
  WorkbenchManifest,
} from "./types";

interface WorkbenchState {
  manifest: WorkbenchManifest | null;
  verify: ManifestValidationResult | null;
  library: LibraryEntry[];
  tree: TreeEntry[];
  concepts: ConceptWithCount[];
  analysis: SourceAnalysis[];
  overview: Overview | null;
  extraLibrary: ExtraLibraryEntry[] | null;
  wreathVerify: WreathVerification | null;
  wreathReport: WreathReport | null;
  error: string | null;
  isLoading: boolean;
}

const EMPTY_STATE: Omit<WorkbenchState, "isLoading"> = {
  manifest: null, verify: null, library: [], tree: [], concepts: [], analysis: [], overview: null,
  extraLibrary: null, wreathVerify: null, wreathReport: null, error: null,
};

export function useWorkbench() {
  const [projectRoot, setProjectRoot] = useState<string | null>(null);
  const [state, setState] = useState<WorkbenchState>({ ...EMPTY_STATE, isLoading: true });

  const refetchAll = useCallback(async () => {
    setState((previous) => ({ ...previous, isLoading: true }));
    try {
      // Namizni (Tauri) način: privzeti projekt je koren repozitorija exeja;
      // vsi klici delovnega toka tečejo prek kratkoživečega CLI klica (run_cli), ne prek strežnika.
      const selectedProject = projectRoot
        ? { projectRoot }
        : isTauri()
          ? { projectRoot: await tauriApi.defaultProjectRoot() }
          : await workbenchApi.getProject();
      setProjectRoot(selectedProject.projectRoot);
      if (isTauri()) setTauriProjectRoot(selectedProject.projectRoot);
      const seal = isTauri() ? await tauriApi.readSeal(selectedProject.projectRoot) : null;
      const [manifest, verify, library, tree, concepts, analysis, overview, extraLibrary, wreathVerify, wreathReport] = await Promise.all([
        workbenchApi.getManifest(), workbenchApi.getVerify(), workbenchApi.getLibrary(), workbenchApi.getTree(),
        workbenchApi.getConcepts(), workbenchApi.getAnalysisSource(), workbenchApi.getOverview(),
        workbenchApi.getExtraLibrary(), workbenchApi.getWreathVerify(), workbenchApi.getWreathReport(),
      ]);
      const sealErrors = isTauri() && !seal ? ["book.workbench.seal.json is absent."] : [];
      setState({
        manifest,
        verify: { isValid: verify.isValid && sealErrors.length === 0, errors: [...verify.errors, ...sealErrors] },
        library, tree, concepts, analysis, overview, extraLibrary, wreathVerify, wreathReport, error: null, isLoading: false,
      });
    } catch (error) {
      setState((previous) => ({ ...previous, error: describeError(error), isLoading: false }));
    }
  }, [projectRoot]);

  useEffect(() => { void refetchAll(); }, [refetchAll]);

  const runAction = useCallback(async (action: () => Promise<unknown>) => {
    try { await action(); await refetchAll(); }
    catch (error) { setState((previous) => ({ ...previous, error: describeError(error) })); }
  }, [refetchAll]);

  const selectProject = useCallback(async (root: string) => {
    if (isTauri()) {
      // Namizni način: samo lokalno stanje — delovni tok teče prek CLI klica z novim rootom.
      setTauriProjectRoot(root);
      setProjectRoot(root);
      return;
    }
    try { await workbenchApi.selectProject(root); } catch { /* lokalni strežnik ni dosegljiv */ }
    setProjectRoot(root);
  }, []);

  return { ...state, runAction, projectRoot, selectProject };
}

function describeError(error: unknown): string {
  return error instanceof WorkbenchApiError ? error.message : error instanceof Error ? error.message : "Unexpected error.";
}
