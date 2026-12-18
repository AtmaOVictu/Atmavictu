#!/usr/bin/env python3
# Atmavictu - vstopno in kontrolno okno (python tkinter). Edina datoteka za zagon je atma-app.cmd.
# Vse logika ostane v TypeScript jedru (node build/src); to okno preverja, zaganja, prikazuje bistvo.
import json
import os
import shutil
import subprocess
import sys
import threading
import tkinter as tk
from tkinter import filedialog, ttk

APP_DIR = os.path.dirname(os.path.abspath(__file__))
CLI = os.path.join(APP_DIR, "build", "src", "atmaCli.js")
EXE = os.path.join(APP_DIR, "src-tauri", "target", "release", "atmavictu.exe")
REGISTER = "REGISTER-PREVERJANJ.jsonl"
MANIFEST = "book.workbench.json"


def has_manifest(project_root: str) -> bool:
    """Ali projekt že ima manifest - če ne, veriga ni 'pokvarjena', projekt še ni začet."""
    return os.path.exists(os.path.join(project_root, MANIFEST))


def run_verify(project_root: str) -> tuple[bool, str]:
    """Preveri verigo projekta prek TS jedra. Vrne (ok, izpis)."""
    if not os.path.exists(CLI):
        return False, "manjka build - najprej: npm install && npm test"
    proc = subprocess.run(["node", CLI, "verify", project_root], capture_output=True, text=True, cwd=APP_DIR)
    out = (proc.stdout + proc.stderr).strip()
    return ("VERIFY: PASS" in out), out


def manifest_overview(project_root: str) -> dict:
    """Bistvo projekta direktno iz lokalnega manifesta (brez streznika)."""
    path = os.path.join(project_root, MANIFEST)
    try:
        m = json.load(open(path, encoding="utf-8"))
    except Exception:
        return {}
    return {
        "incomingTotal": len(m.get("incomingTexts", [])),
        "fragmentTotal": len(m.get("fragments", [])),
        "insertionTotal": len(m.get("insertions", [])),
        "conceptTotal": len(m.get("concepts", [])),
        "chapters": m.get("chapters", []),
    }


def canon_count() -> int:
    """Število datotek v lokalni knjižnici znanja (canon), samo branje."""
    root = os.path.join(APP_DIR, "canon")
    n = 0
    for _dir, _sub, files in os.walk(root):
        n += len(files)
    return n


def register_stats(project_root: str) -> dict:
    """Število dogodkov v hash-vezanem registerju preverjanj (lokalno, append-only)."""
    path = os.path.join(project_root, REGISTER)
    if not os.path.exists(path):
        return {"vrstic": 0, "poVrsti": {}}
    counts: dict[str, int] = {}
    n = 0
    with open(path, encoding="utf-8") as f:
        for line in f:
            if not line.strip():
                continue
            n += 1
            try:
                row = json.loads(line)
                kind = row.get("method") or row.get("case_event", {}).get("event_type", "?")
            except Exception:
                kind = "?"
            counts[kind] = counts.get(kind, 0) + 1
    return {"vrstic": n, "poVrsti": counts}



def _newest_mtime(paths):
    """Najnovejši mtime med datotekami/mapami; None če nič ne obstaja."""
    newest = None
    for p in paths:
        if os.path.isfile(p):
            m = os.path.getmtime(p)
        elif os.path.isdir(p):
            m = max(
                (os.path.getmtime(os.path.join(d, f)) for d, _subs, files in os.walk(p) for f in files),
                default=0,
            )
        else:
            continue
        newest = m if newest is None else max(newest, m)
    return newest


def _sources_mtime():
    """Najnovejši mtime vseh virov, ki vplivajo na exe (UI, rust, konfiguracija, dist)."""
    viri = [
        os.path.join(APP_DIR, "web", "src"),
        os.path.join(APP_DIR, "src-tauri", "src"),
        os.path.join(APP_DIR, "src-tauri", "tauri.conf.json"),
        os.path.join(APP_DIR, "src-tauri", "Cargo.toml"),
        os.path.join(APP_DIR, "web", "dist"),
    ]
    return _newest_mtime(viri)


def build_freshness():
    """Vrne (ali exe obstaja, ali je zastarel glede na vire)."""
    if not os.path.exists(EXE):
        return False, True
    exe_m = os.path.getmtime(EXE)
    src_m = _sources_mtime()
    return True, (src_m is not None and src_m > exe_m)


_BUILD_LOCK = threading.Lock()


def ensure_fresh_build(log=print):
    """Če so viri novejši od exeja, najprej zgradi web/dist in nato exe. Brez ročnih korakov.
    En sam gradbeni proces naenkrat (zaklep + double-check), da se cargo build-i
    ne zaletijo v file lock nad target/ (»Blocking waiting for file lock«)."""
    exists, stale = build_freshness()
    if not stale:
        return True
    with _BUILD_LOCK:
        exists, stale = build_freshness()
        if not stale:
            return True
        return _build_now(log, exists)


def _build_now(log, exists):
    src_m = _sources_mtime()
    log("viri so novejši od exeja (ali exe manjka) - gradim...")
    dist_dir = os.path.join(APP_DIR, "web", "dist")
    web_src_m = _newest_mtime([os.path.join(APP_DIR, "web", "src")])
    dist_m = _newest_mtime([dist_dir])
    if dist_m is None or (web_src_m is not None and web_src_m > dist_m):
        log("gradim web/dist (npm --prefix web run build)...")
        web_dir = os.path.join(APP_DIR, "web")
        try:
            # npm je na Windows npm.cmd; CreateProcess ga brez lupine ne zažene
            r = subprocess.run(f'npm --prefix "{web_dir}" run build', shell=True, cwd=APP_DIR)
        except OSError as e:
            log(f"NAPAKA pri gradnji web/dist: {e}")
            return exists
        if r.returncode != 0:
            log("NAPAKA pri gradnji web/dist")
            return exists
    log("gradim exe (cargo build --release)...")
    # cargo sprememb v web/dist ne zazna vedno (vgrajeni viri), zato prisilno
    # osvežim main.rs: prevajalnik nato ponovno vgradi svež dist v exe.
    main_rs = os.path.join(APP_DIR, "src-tauri", "src", "main.rs")
    if os.path.exists(main_rs):
        os.utime(main_rs, None)
    cargo = shutil.which("cargo") or "cargo"
    try:
        r = subprocess.run([cargo, "build", "--release"], cwd=os.path.join(APP_DIR, "src-tauri"))
    except OSError as e:
        log(f"NAPAKA pri gradnji exeja: {e}")
        return exists
    if r.returncode != 0:
        log("NAPAKA pri gradnji exeja")
        return exists
    if not os.path.exists(EXE) or os.path.getmtime(EXE) < src_m:
        log("POZOR: exe po gradnji še vedno ni svež (mtime ni napredoval).")
        return False
    log("exe je svež.")
    return True

class AtmaGui(tk.Tk):
    def __init__(self, project_root: str) -> None:
        super().__init__()
        self.title("Atmavictu")
        self.project_root = project_root
        self.configure(bg="#1e1e1e")

        tk.Label(self, text="Atmavictu - lokalna aplikacija", font=("TkDefaultFont", 14, "bold"), bg="#1e1e1e", fg="#e6e6e6").pack(pady=(10, 2))
        tk.Label(self, text=f"projekt: {project_root}", wraplength=560, bg="#1e1e1e", fg="#9aa0aa").pack(pady=2)

        bar = ttk.Frame(self)
        bar.pack(pady=6)
        ttk.Button(bar, text="Zaženi aplikacijo", command=self.on_start).grid(row=0, column=0, padx=4)
        ttk.Button(bar, text="Struktura (okno)", command=self.on_structure).grid(row=0, column=1, padx=4)
        ttk.Button(bar, text="Vnos kode (okno)", command=self.on_vnos).grid(row=0, column=2, padx=4)
        ttk.Button(bar, text="Mapa (okno)", command=self.on_mapa).grid(row=0, column=3, padx=4)
        ttk.Button(bar, text="Preveri verigo", command=self.on_verify).grid(row=0, column=4, padx=4)
        ttk.Button(bar, text="Osveži podatke", command=self.on_refresh).grid(row=0, column=5, padx=4)
        ttk.Button(bar, text="Izberi projekt…", command=self.on_pick).grid(row=0, column=6, padx=4)
        ttk.Button(bar, text="Odpri mapo", command=self.on_open_dir).grid(row=0, column=7, padx=4)
        ttk.Button(bar, text="Odpri register", command=self.on_open_register).grid(row=0, column=8, padx=4)
        ttk.Button(bar, text="Igra - gojišče (okno)", command=self.on_igra).grid(row=0, column=9, padx=4)
        ttk.Button(bar, text="Drevo (okno)", command=self.on_drevo).grid(row=0, column=10, padx=4)
        ttk.Button(bar, text="Oblak (okno)", command=self.on_oblak).grid(row=0, column=11, padx=4)

        self.stats = tk.Text(self, height=8, width=76, state="disabled", bg="#16181d", fg="#e6e6e6")
        self.stats.pack(padx=10, pady=4, fill="x")
        self.status = tk.Text(self, height=10, width=76, state="disabled", bg="#1e1e1e", fg="#e6e6e6")
        self.status.pack(padx=10, pady=4, fill="both", expand=True)

        self.log("Pripravljen.")
        self.on_verify()
        self.on_refresh()
        threading.Thread(target=self._ensure_build_bg, daemon=True).start()

    def _gui_log(self, line: str) -> None:
        """log iz katerekoli niti varno preusmeri v glavno nit (tkinter ni niten)."""
        self.after(0, self.log, line)

    def _ensure_build_bg(self) -> None:
        ok = ensure_fresh_build(log=self._gui_log)
        if not ok:
            self._gui_log("POZOR: exeja ni mogoče zgraditi; če obstaja stari, ga bom vseeno uporabil.")

    def _launch_exe(self, args=()):
        """V ozadju zagotovi svež exe (brez ročnih korakov) in ga zažene."""
        def job() -> None:
            ok = ensure_fresh_build(log=self._gui_log)
            if ok:
                subprocess.Popen([EXE, *args], cwd=APP_DIR)
                self._gui_log("Lokalna aplikacija (exe) zagnana - svež build, brez streznika, strošek 0.")
            elif os.path.exists(EXE):
                subprocess.Popen([EXE, *args], cwd=APP_DIR)
                self._gui_log("Gradnja ni uspela, zaganjjam OBstoječi exe (morda zastarel) - razlog je zgoraj v logu.")
            else:
                self._gui_log("NI exeja - namesti cargo in node, nato znova zaženi; brez lokalne aplikacije ni zagona.")
        threading.Thread(target=job, daemon=True).start()

    def log(self, line: str) -> None:
        self.status.configure(state="normal")
        self.status.insert("end", line + "\n")
        self.status.see("end")
        self.status.configure(state="disabled")

    def set_stats(self, text: str) -> None:
        self.stats.configure(state="normal")
        self.stats.delete("1.0", "end")
        self.stats.insert("1.0", text)
        self.stats.configure(state="disabled")

    def on_verify(self) -> None:
        if not has_manifest(self.project_root):
            self.log(
                f"Projekt '{self.project_root}' še nima manifesta ({MANIFEST}) - to ni napaka verige; "
                "projekt še ni začet. Manifest se ustvari ob prvem vnosu (okno Vnos kode). "
                "Če želiš drug projekt, izberi 'Izberi projekt…'."
            )
            return
        ok, out = run_verify(self.project_root)
        self.log("Veriga je preverjena: vse je v redu." if ok else "POZOR: preverba ni uspela:\n" + out)

    def on_refresh(self) -> None:
        ov = manifest_overview(self.project_root)
        if has_manifest(self.project_root):
            ver_ok, _ = run_verify(self.project_root)
            ver_txt = "OK" if ver_ok else "NAPAKA"
        else:
            ver_txt = "brez manifesta (projekt še ni začet)"
        lib_n = canon_count()
        reg = register_stats(self.project_root)
        vrste = ", ".join(f"{k}×{v}" for k, v in sorted(reg["poVrsti"].items())) or "prazno"
        self.set_stats(
            f"veriga: {ver_txt}   "
            f"vhodni teksti: {ov.get('incomingTotal', 0)}   odlomki: {ov.get('fragmentTotal', 0)}   "
            f"vstavki: {ov.get('insertionTotal', 0)}   pojmi: {ov.get('conceptTotal', 0)}   "
            f"poglavja: {len(ov.get('chapters', []))}\n"
            f"knjižnica znanja (canon): {lib_n} datotek   register preverjanj: {reg['vrstic']} dogodkov ({vrste})"
        )
        self.log("Podatki osveženi.")

    def on_pick(self) -> None:
        chosen = filedialog.askdirectory(initialdir=self.project_root, title="Izberi mapo projekta")
        if chosen:
            self.project_root = chosen
            self.log(f"projekt: {chosen}")
            self.on_verify()
            self.on_refresh()

    def on_open_dir(self) -> None:
        os.startfile(self.project_root)  # type: ignore[attr-defined]

    def on_open_register(self) -> None:
        path = os.path.join(self.project_root, REGISTER)
        if os.path.exists(path):
            os.startfile(path)  # type: ignore[attr-defined]
        else:
            self.log(f"Register še ne obstaja ({REGISTER}) - ustvari se ob prvem vnosu (VBL).")

    def on_start(self) -> None:
        self._launch_exe()
        self.log("Zaganjam lokalno aplikacijo (exe) - UI teče lokalno v oknu, brez streznika; revizija VBL prek nativnih ukazov.")
        self.on_refresh()

    def on_mapa(self) -> None:
        self._launch_exe(("--mapa",))
        self.log("Zaganjam okno MAPA - kaj aplikacija počne, mapirano in razloženo na enem mestu.")

    def on_vnos(self) -> None:
        self._launch_exe(("--vnos",))
        self.log("Zaganjam okno VNOS KODE - prilepiš kodo ali tekst, aplikacija jo izvede lokalno, knjiži in sortira. Brez strežnika, strošek 0.")

    def on_igra(self) -> None:
        self._launch_exe(("--igra",))
        self.log("Zaganjam okno IGRA (gojišče: ward, ai stem cells) - celice logike iz LICENSE-OSNOVA.md sestavljaš v poteze, vsaka poteza je hash-vezana v igra.jsonl. Brez AI, brez strežnika, strošek 0.")

    def on_structure(self) -> None:
        self._launch_exe(("--struktura",))
        self.log("Zaganjam okno STRUKTURA - venec, veriga dogodkov, mreža projekta, omrežje in strošek na enem mestu. Vse lokalno, brez zunanjega omrežja, strošek 0.")

    def on_drevo(self) -> None:
        self._launch_exe(("--drevo",))
        self.log("Zaganjam okno DREVO - projekt kot drevo (kot na GitHubu), klik na datoteko prebere vsebino. Brez strežnika, strošek 0.")

    def on_oblak(self) -> None:
        self._launch_exe(("--oblak",))
        self.log("Zaganjam okno OBLAK - oblak ključnih besed iz celic znanja; klik na besedo filtrira celice, klik na celico odpre njeno okno. Brez strežnika, strošek 0.")


def main() -> None:
    # Privzeti projekt je mapa aplikacije (kjer je ta skripta), ne trenutna mapa procesa:
    # bližnjica brez nastavljene "Start in" sicer teče iz C:\WINDOWS\System32.
    root = sys.argv[1] if len(sys.argv) > 1 else APP_DIR
    AtmaGui(os.path.abspath(root)).mainloop()


if __name__ == "__main__":
    main()
