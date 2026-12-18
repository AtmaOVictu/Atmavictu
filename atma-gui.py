#!/usr/bin/env python3
# Atmavictu - vstopno in kontrolno okno (python tkinter). Edina datoteka za zagon je atma-app.cmd.
# Vse logika ostane v TypeScript jedru (node build/src); to okno preverja, zaganja, prikazuje bistvo.
import json
import os
import re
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


# --- Igra "gojišče" (ward: ai stem cells) prek TS jedra (brez exe, brez HTML) ---

def igra_cli(project_root: str, sub: str, pravilo: str = "", celice: str = "", dokaz: str = "") -> tuple[bool, str]:
    """Pokliče TS jedro: node atmaCli.js igra <stanje|poteza|simuliraj|preveri> <root> [...]. Vrne (ok, izpis)."""
    if not os.path.exists(CLI):
        return False, "manjka build - najprej: npm install && npm test"
    args = ["node", CLI, "igra", sub, project_root]
    if pravilo:
        args.append(pravilo)
    if celice:
        args.append(celice)
    if dokaz:
        args.append(dokaz)
    proc = subprocess.run(args, capture_output=True, text=True, cwd=APP_DIR)
    out = (proc.stdout + proc.stderr).strip()
    return proc.returncode == 0, out


def parse_igra_stanje(text: str) -> dict:
    """Iz izpisa 'igra stanje' izlušči celice, stanje verige, število potez in zadnji hash."""
    celice: list[str] = []
    veriga = "?"
    poteze = 0
    zadnji = None
    for line in text.splitlines():
        if line.startswith("IGRA CELICE:"):
            celice = [c.strip() for c in line.split(":", 1)[1].split(",") if c.strip()]
        elif line.startswith("IGRA VERIGA:"):
            veriga = line.split(":", 1)[1].strip()
            m = re.search(r"potez:\s*(\d+)", veriga)
            if m:
                poteze = int(m.group(1))
        elif line.startswith("ZADNJI HASH:"):
            z = line.split(":", 1)[1].strip()
            zadnji = None if z == "ni potez" else z
    return {"celice": celice, "veriga": veriga, "potez": poteze, "zadnjiHash": zadnji}


def osnova_celice(project_root: str) -> list[str]:
    """Celice iz zapečatene osnove LICENSE-OSNOVA.md (json blok), samo branje."""
    path = os.path.join(project_root, "LICENSE-OSNOVA.md")
    try:
        with open(path, encoding="utf-8") as f:
            text = f.read()
    except Exception:
        return []
    m = re.search(r"```json\s*(\{.*?\})\s*```", text, re.S)
    if not m:
        return []
    try:
        return list(json.loads(m.group(1)).get("celice", []))
    except Exception:
        return []


def igra_poteze_seznam(project_root: str) -> list[dict]:
    """Seznam potez iz igra.jsonl (samo branje, vsaka vrstica je hash-vezana)."""
    path = os.path.join(project_root, "igra.jsonl")
    out: list[dict] = []
    try:
        with open(path, encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if not line:
                    continue
                try:
                    out.append(json.loads(line))
                except Exception:
                    pass
    except FileNotFoundError:
        pass
    return out


class IgraOkno(tk.Toplevel):
    """Igra 'gojišče' kot python (tkinter) okno: celice iz osnove, pravilo, dokaz;
    poteze se zapisujejo prek TS jedra v igra.jsonl (hash-vezano). Brez exe, brez HTML."""

    def __init__(self, master: tk.Tk, project_root: str) -> None:
        super().__init__(master)
        self.project_root = project_root
        self.title("Atmavictu · igra (gojišče: ward) - python okno")
        self.geometry("780x600")
        self._celice_var: dict[str, tk.BooleanVar] = {}

        top = ttk.Frame(self)
        top.pack(fill="x", padx=8, pady=6)
        self.stanje_lbl = ttk.Label(top, text="veriga: nalagam…")
        self.stanje_lbl.pack(side="left")
        ttk.Button(top, text="Osveži", command=self.osvezi).pack(side="right", padx=4)
        ttk.Button(top, text="Preveri verigo", command=self.preveri).pack(side="right", padx=4)

        sredina = ttk.Frame(self)
        sredina.pack(fill="both", expand=True, padx=8)
        levo = ttk.LabelFrame(sredina, text="Celice (zapečatene v LICENSE-OSNOVA.md)")
        levo.pack(side="left", fill="y", padx=4, pady=4)
        self.celice_box = ttk.Frame(levo)
        self.celice_box.pack(fill="both", expand=True)
        desno = ttk.LabelFrame(sredina, text="Poteze (igra.jsonl, hash-vezane)")
        desno.pack(side="left", fill="both", expand=True, padx=4, pady=4)
        self.poteze_lst = tk.Listbox(desno, width=52, font=("Consolas", 9))
        self.poteze_lst.pack(fill="both", expand=True, padx=4, pady=4)

        vnos = ttk.LabelFrame(self, text="Nova poteza")
        vnos.pack(fill="x", padx=8, pady=4)
        ttk.Label(vnos, text="Pravilo:").grid(row=0, column=0, sticky="w", padx=4, pady=4)
        self.pravilo_var = tk.StringVar()
        ttk.Entry(vnos, textvariable=self.pravilo_var, width=70).grid(row=0, column=1, padx=4, pady=4)
        ttk.Label(vnos, text="Dokaz (hash-i, vejica):").grid(row=1, column=0, sticky="w", padx=4, pady=4)
        self.dokaz_var = tk.StringVar()
        ttk.Entry(vnos, textvariable=self.dokaz_var, width=70).grid(row=1, column=1, padx=4, pady=4)
        gumbi = ttk.Frame(vnos)
        gumbi.grid(row=2, column=0, columnspan=2, sticky="w", padx=4, pady=4)
        ttk.Button(gumbi, text="Simuliraj (brez zapisa)", command=self.simuliraj).pack(side="left", padx=4)
        ttk.Button(gumbi, text="Zapiši potezo v verigo", command=self.zapisi).pack(side="left", padx=4)

        self.log_txt = tk.Text(self, height=9, font=("Consolas", 9), state="disabled")
        self.log_txt.pack(fill="x", padx=8, pady=6)
        self.osvezi()

    def log(self, msg: str) -> None:
        self.log_txt.configure(state="normal")
        self.log_txt.insert("end", msg.rstrip() + "\n")
        self.log_txt.see("end")
        self.log_txt.configure(state="disabled")

    def osvezi(self) -> None:
        ok, out = igra_cli(self.project_root, "stanje")
        st = parse_igra_stanje(out) if ok else {"celice": osnova_celice(self.project_root), "veriga": "NAPAKA", "potez": 0, "zadnjiHash": None}
        zadnji = st["zadnjiHash"]
        self.stanje_lbl.configure(
            text=f"veriga: {st['veriga']}   potez: {st['potez']}   zadnji hash: {zadnji[:16] + '…' if zadnji else 'ni potez'}"
        )
        for w in list(self.celice_box.winfo_children()):
            w.destroy()
        self._celice_var = {}
        for c in st["celice"]:
            var = tk.BooleanVar(value=False)
            self._celice_var[c] = var
            ttk.Checkbutton(self.celice_box, text=c, variable=var).pack(anchor="w")
        self.poteze_lst.delete(0, "end")
        for p in igra_poteze_seznam(self.project_root):
            h = str(p.get("hash", ""))[:12]
            self.poteze_lst.insert("end", f"#{p.get('seq')} [{h}] {', '.join(p.get('celice', []))}: {str(p.get('pravilo', ''))[:60]}")

    def _izbrane_celice(self) -> str:
        return ",".join(c for c, v in self._celice_var.items() if v.get())

    def zapisi(self) -> None:
        pravilo = self.pravilo_var.get().strip()
        celice = self._izbrane_celice()
        dokaz = self.dokaz_var.get().strip()
        ok, out = igra_cli(self.project_root, "poteza", pravilo, celice, dokaz)
        self.log(("OK\n" if ok else " zavrnjeno:\n") + out)
        self.osvezi()

    def simuliraj(self) -> None:
        ok, out = igra_cli(self.project_root, "simuliraj", self.pravilo_var.get().strip(), self._izbrane_celice(), self.dokaz_var.get().strip())
        self.log(("SIMULACIJA:\n" if ok else "simulacija zavrnjena:\n") + out)

    def preveri(self) -> None:
        ok, out = igra_cli(self.project_root, "preveri")
        self.log(("PREVERI:\n" if ok else "PREVERI FAIL:\n") + out)
        self.osvezi()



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
        ttk.Button(bar, text="Igra - gojišče (python okno)", command=self.on_igra).grid(row=0, column=9, padx=4)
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
        IgraOkno(self, self.project_root)
        self.log("Odprto PYTHON okno IGRA (gojišče: ward, ai stem cells) - tkinter, brez exe, brez HTML, brez strežnika. Celice logike iz LICENSE-OSNOVA.md sestavljaš v poteze; vsaka poteza gre prek TS jedra hash-vezano v igra.jsonl. Strošek 0.")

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
