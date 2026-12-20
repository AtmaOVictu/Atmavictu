#!/usr/bin/env python3
# Atmavictu - vstopno in kontrolno okno (python tkinter). Edina datoteka za zagon je atma-app.cmd.
# Vse logika ostane v TypeScript jedru (node build/src); to okno preverja, zaganja, prikazuje bistvo.
import ast
import json
import os
import math
import re
import shutil
import subprocess
import sys
import threading
import time
import traceback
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


def kronika_vrstice(project_root: str, limit: int = 500) -> list[str]:
    """Kronika: register + igra.jsonl združena v človeško berljive vrstice, urejene po času.

    Samo branje; vsaka vrstica nosi svoj hash (veriga ostane vir resnice).
    """
    dogodki: list[tuple[str, str, str]] = []  # (čas, vir, opis)
    reg = os.path.join(project_root, REGISTER)
    if os.path.exists(reg):
        with open(reg, encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if not line:
                    continue
                try:
                    row = json.loads(line)
                except Exception:
                    continue
                cas = str(row.get("occurredAt") or row.get("timestamp") or "")
                vrsta = row.get("method") or row.get("case_event", {}).get("event_type", "?")
                h = str(row.get("hash") or row.get("entryHash") or "")[:12]
                dogodki.append((cas, "REGISTER", f"{vrsta}  [{h}]"))
    for p in igra_poteze_seznam(project_root):
        cas = str(p.get("occurredAt", ""))
        seq = p.get("seq", "?")
        pravilo = str(p.get("pravilo", ""))
        h = str(p.get("hash", ""))[:12]
        dogodki.append((cas, "IGRA", f"#{seq} {pravilo}  [{h}]"))
    dogodki.sort(key=lambda x: x[0])
    return [f"[{cas or '-'}] {vir}: {opis}" for cas, vir, opis in dogodki[-limit:]]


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


def uroki_iz_potez(poteze: list[dict]) -> dict:
    """Uroki iz verige: poteze 'urok: ime | učinek' -> dict ime -> učinek (zadnji zmaga)."""
    out: dict = {}
    for p in poteze:
        pr = str(p.get("pravilo", ""))
        if pr.startswith("urok:"):
            telo = pr[len("urok:"):].strip()
            if "|" in telo:
                ime, ucinek = telo.split("|", 1)
                ime = ime.strip()
                if ime:
                    out[ime] = ucinek.strip()
    return out


def resursi_iz_potez(poteze: list[dict]) -> dict:
    """Stanje virov po ponovnem predvajanju verige: klici 'klic uroka: ime' seštejejo učinek 'resurs +N'."""
    uroki = uroki_iz_potez(poteze)
    res: dict = {}
    for p in poteze:
        pr = str(p.get("pravilo", ""))
        if pr.startswith("klic uroka:"):
            ime = pr[len("klic uroka:"):].strip()
            m = re.match(r"^(\w+)\s*([+-]\d+)$", uroki.get(ime, ""))
            if m:
                k, d = m.group(1), int(m.group(2))
                res[k] = res.get(k, 0) + d
    return res


class IgraOkno(tk.Frame):
    """Igra 'gojišče' kot python (tkinter) okno: celice iz osnove, pravilo, dokaz;
    poteze se zapisujejo prek TS jedra v igra.jsonl (hash-vezano). Brez exe, brez HTML."""

    def __init__(self, master, project_root, *args, parent=None) -> None:
        super().__init__(parent if parent is not None else master)
        self.configure(bg=barve_od_mastera(master)["bg"])
        self.project_root = project_root
        self.NASLOV = "Atmavictu · igra (gojišče: ward) - python okno"
        self.GEOMETRIJA = "780x600"
        self._celice_var: dict[str, tk.BooleanVar] = {}

        top = ttk.Frame(self)
        top.pack(fill="x", padx=8, pady=6)
        self.stanje_lbl = ttk.Label(top, text="veriga: nalagam…")
        self.stanje_lbl.pack(side="left")
        self.sprejem_lbl = ttk.Label(top, text="sprejem: -")
        self.sprejem_lbl.pack(side="left", padx=10)
        self.resursi_lbl = ttk.Label(top, text="resursi: -")
        self.resursi_lbl.pack(side="left", padx=10)
        ttk.Button(top, text="Osveži", command=self.osvezi).pack(side="right", padx=4)
        ttk.Button(top, text="Preveri verigo (sprejmi)", command=self.preveri).pack(side="right", padx=4)

        # Uroki: vsak urok iz verige dobi svoj gumb (funkcijo); klik gumba = klic uroka
        uroki = ttk.LabelFrame(self, text="Uroki - vsak urok je svoj gumb s funkcijo (klik = klic, učinek se sešteje v resurse)")
        uroki.pack(fill="x", padx=8, pady=4)
        self.uroki_frame = ttk.Frame(uroki)
        self.uroki_frame.pack(fill="x", padx=4, pady=2)
        obraz = ttk.Frame(uroki)
        obraz.pack(fill="x", padx=4, pady=2)
        ttk.Label(obraz, text="Nov urok (ime | učinek, npr. energija +2):").pack(side="left")
        self.urok_ime_var = tk.StringVar()
        ttk.Entry(obraz, textvariable=self.urok_ime_var, width=14).pack(side="left", padx=4)
        self.urok_ucinek_var = tk.StringVar(value="energija +2")
        ttk.Entry(obraz, textvariable=self.urok_ucinek_var, width=14).pack(side="left", padx=4)
        ttk.Button(obraz, text="Ustvari urok (naredi gumb)", command=self.ustvari_urok).pack(side="left", padx=4)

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
        meta = ttk.Frame(vnos)
        meta.grid(row=3, column=0, columnspan=2, sticky="w", padx=4, pady=4)
        ttk.Label(meta, text="Nova celica (igra se gradi od znotraj):").pack(side="left")
        self.nova_celica_var = tk.StringVar()
        ttk.Entry(meta, textvariable=self.nova_celica_var, width=24).pack(side="left", padx=4)
        ttk.Button(meta, text="Dodaj kot potezo v verigo", command=self.zapisi_meta).pack(side="left", padx=4)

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
        # meta-celice iz verige: poteze "nova celica: X" igro razširijo (igramo jo od znotraj)
        poteze = igra_poteze_seznam(self.project_root)
        nove = []
        for p in poteze:
            pr = str(p.get("pravilo", ""))
            if pr.startswith("nova celica:"):
                ime = pr.split(":", 1)[1].strip()
                if ime and ime not in self._celice_var and ime not in nove:
                    nove.append(ime)
        for ime in nove:
            var = tk.BooleanVar(value=False)
            self._celice_var[ime] = var
            ttk.Checkbutton(self.celice_box, text=f"{ime} (nova)", variable=var).pack(anchor="w")
        self.poteze_lst.delete(0, "end")
        for p in poteze:
            h = str(p.get("hash", ""))[:12]
            self.poteze_lst.insert("end", f"#{p.get('seq')} [{h}] {', '.join(p.get('celice', []))}: {str(p.get('pravilo', ''))[:60]}")
        # uroki -> gumbi (vsak urok ima svojo funkcijo)
        for w in self.uroki_frame.winfo_children():
            w.destroy()
        uroki = uroki_iz_potez(poteze)
        for ime, ucinek in uroki.items():
            ttk.Button(self.uroki_frame, text=f"urok: {ime} ({ucinek})", command=lambda i=ime: self.klic_uroka(i)).pack(side="left", padx=4, pady=2)
        if not uroki:
            ttk.Label(self.uroki_frame, text="(še ni urokov - ustvari ga z obrazcem spodaj)").pack(side="left")
        res = resursi_iz_potez(poteze)
        self.resursi_lbl.configure(text="resursi: " + (", ".join(f"{k}={v}" for k, v in res.items()) or "prazno"))

    def _izbrane_celice(self) -> str:
        return ",".join(c for c, v in self._celice_var.items() if v.get())

    def zapisi(self) -> None:
        pravilo = self.pravilo_var.get().strip()
        celice = self._izbrane_celice()
        dokaz = self.dokaz_var.get().strip()
        ok, out = igra_cli(self.project_root, "poteza", pravilo, celice, dokaz)
        self.log(("OK\n" if ok else " zavrnjeno:\n") + out)
        self.osvezi()

    def zapisi_meta(self) -> None:
        """Meta-poteza: 'nova celica: X' razširi igro od znotraj; zapisana je v verigi kot vsaka poteza."""
        ime = self.nova_celica_var.get().strip()
        if not ime:
            self.log("Nova celica: najprej vpiši ime.")
            return
        pravilo = f"nova celica: {ime}"
        # pravilo OSNOVE: poteza mora vsebovati pogoj+posledica - ju sam označimo
        if "pogoj" in self._celice_var:
            self._celice_var["pogoj"].set(True)
        if "posledica" in self._celice_var:
            self._celice_var["posledica"].set(True)
        ok, out = igra_cli(self.project_root, "poteza", pravilo, self._izbrane_celice(), self.dokaz_var.get().strip())
        self.log(("OK\n" if ok else " zavrnjeno:\n") + out)
        self.osvezi()

    def _poteza_zapis(self, pravilo: str, uspesno_sporocilo: str) -> None:
        if "pogoj" in self._celice_var:
            self._celice_var["pogoj"].set(True)
        if "posledica" in self._celice_var:
            self._celice_var["posledica"].set(True)
        ok, out = igra_cli(self.project_root, "poteza", pravilo, self._izbrane_celice(), self.dokaz_var.get().strip())
        self.log((uspesno_sporocilo if ok else " zavrnjeno:\n") + out)
        self.osvezi()

    def ustvari_urok(self) -> None:
        """Ustvari urok: poteza 'urok: ime | učinek' -> v oknu se naredi gumb s to funkcijo."""
        ime = self.urok_ime_var.get().strip()
        ucinek = self.urok_ucinek_var.get().strip()
        if not ime or not ucinek:
            self.log("Nov urok: vpiši ime in učinek (npr. energija +2).")
            return
        self._poteza_zapis(f"urok: {ime} | {ucinek}", "Urok ustvarjen (gumb narejen).\n")

    def klic_uroka(self, ime: str) -> None:
        """Klic uroka prek gumba: poteza 'klic uroka: ime' (hash-vezano), učinek se sešteje."""
        self._poteza_zapis(f"klic uroka: {ime}", f"Urok '{ime}' poklican.\n")

    def simuliraj(self) -> None:
        ok, out = igra_cli(self.project_root, "simuliraj", self.pravilo_var.get().strip(), self._izbrane_celice(), self.dokaz_var.get().strip())
        self.log(("SIMULACIJA:\n" if ok else "simulacija zavrnjena:\n") + out)

    def preveri(self) -> None:
        """Sprejem poteze: sprejeto = veriga potez PASS (pečat OSNOVE se izpiše ločeno)."""
        ok, out = igra_cli(self.project_root, "preveri")
        sprejeto = "IGRA VERIGA: PASS" in out
        pecat = next((l for l in out.splitlines() if l.startswith("OSNOVA PECAT:")), "")
        self.sprejem_lbl.configure(
            text=("SPREJETO - veriga PASS" if sprejeto else "ZAVRNJENO - veriga FAIL") + (f"  ({pecat})" if pecat else ""),
            foreground=("#1a7a1a" if sprejeto else "#b00020"),
        )
        self.log(("PREVERI (sprejem):\n" if ok else "PREVERI FAIL:\n") + out)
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

# --- Pomožni klic TS jedra za python okna (JSON prek CLI) ---

def cli_json(*args: str):
    """node atmaCli.js <ukaz> ... -> parsiran JSON iz stdout. Ob napaki RuntimeError."""
    if not os.path.exists(CLI):
        raise RuntimeError("manjka build - najprej: npm install && npm test")
    proc = subprocess.run(["node", CLI, *args], capture_output=True, text=True, cwd=APP_DIR)
    out = (proc.stdout + proc.stderr).strip()
    if proc.returncode != 0:
        raise RuntimeError(out)
    return json.loads(proc.stdout)


def svc_json(project_root: str, method: str, path: str, body: str = ""):
    """Epkratni API prek CLI svc: vrne body odgovora (status < 400)."""
    out = cli_json("svc", project_root, method, path, body)
    if int(out.get("status", 200)) >= 400:
        raise RuntimeError(str(out.get("body")))
    return out.get("body")


def cli_raw(*args: str) -> tuple[bool, str]:
    """node atmaCli.js <ukaz> ... -> (ok, celoten izpis). Za ukaze, ki ne izpišejo JSON."""
    if not os.path.exists(CLI):
        return False, "manjka build - najprej: npm install && npm test"
    proc = subprocess.run(["node", CLI, *args], capture_output=True, text=True, cwd=APP_DIR)
    return proc.returncode == 0, (proc.stdout + proc.stderr).strip()


def git_v(project_root: str, *args: str) -> tuple[bool, str]:
    """git -C <root> <args> lokalno (brez omrežja za status/log/branch; remote -v samo izpiše). Vrne (ok, izpis)."""
    try:
        proc = subprocess.run(["git", "-C", project_root, *args], capture_output=True, text=True, timeout=15)
        return proc.returncode == 0, (proc.stdout + proc.stderr).strip()
    except FileNotFoundError:
        return False, "git ni na PATH"
    except subprocess.TimeoutExpired:
        return False, "git ukaz je presegel 15 s"
    except Exception as e:
        return False, str(e)


def gh_prs_odprti(project_root: str) -> tuple[bool, str]:
    """Odprti PR-ji na GitHubu prek 'gh' (če je nameščen in prijavljen). Brez omrežja ne dela - to je izjema, ne pravilo."""
    if shutil.which("gh") is None:
        return False, "gh ni nameščen (brez njega ni vpogleda v GitHub PR-je)"
    try:
        proc = subprocess.run(
            ["gh", "pr", "list", "--state", "open", "--json", "number,title,headRefName,url", "--limit", "20"],
            capture_output=True, text=True, timeout=20, cwd=project_root,
        )
    except subprocess.TimeoutExpired:
        return False, "gh je presegel 20 s (omrežje?)"
    except Exception as e:
        return False, str(e)
    if proc.returncode != 0:
        return False, (proc.stderr or proc.stdout).strip()[:300] or "gh ni prijavljen (gh auth login)"
    try:
        prs = json.loads(proc.stdout or "[]")
    except Exception:
        return False, "gh vrнул ne-JSON"
    if not prs:
        return True, "odprtih PR-jev ni"
    return True, "\n".join(f"#{p['number']} [{p['headRefName']}] {p['title']}  {p['url']}" for p in prs)


# --- AST-vrata za "Izvedi lokalno" (notarsko pravilo I1: izvedena koda ne sme pisati v projekt) ---

PREPOVEDANI_KLICI = {"open", "eval", "exec", "compile", "__import__", "input", "breakpoint"}


def ast_gate(koda: str) -> tuple[bool, str]:
    """AST-vrata za python kodo iz 'Izvedi lokalno'. Dovoljeni so samo varni vozli:
    brez importov, brez dunder dostopa, brez open/eval/exec/compile/__import__/input/breakpoint.
    Vrne (dovoljeno, razlog)."""
    try:
        drevo = ast.parse(koda)
    except SyntaxError as e:
        return False, f"sintaksna napaka: {e}"
    for voz in ast.walk(drevo):
        if isinstance(voz, (ast.Import, ast.ImportFrom)):
            return False, "import ni dovoljen (brez dostopa do modulov in datotek)"
        if isinstance(voz, ast.Attribute) and voz.attr.startswith("__"):
            return False, f"dunder dostop ni dovoljen ({voz.attr})"
        if isinstance(voz, ast.Name) and voz.id.startswith("__"):
            return False, f"dunder ime ni dovoljeno ({voz.id})"
        if isinstance(voz, ast.Call):
            f = voz.func
            ime = f.id if isinstance(f, ast.Name) else (f.attr if isinstance(f, ast.Attribute) else "")
            if ime in PREPOVEDANI_KLICI:
                return False, f"klic '{ime}' ni dovoljen"
    return True, ""


# --- Nastavitve (lokalna datoteka, nikoli v git - .gitignore ima allowlist *) ---

NASTAVITVE_POT = os.path.join(APP_DIR, "atma-nastavitve.json")

def privzete_nastavitve() -> dict:
    return {"tema": "temna", "pisava": 10, "globinaDrevesa": 12, "samodejnoPreveri": True, "projekt": None, "nacinOdpiranja": "okno"}


def nalozi_nastavitve() -> dict:
    n = privzete_nastavitve()
    try:
        with open(NASTAVITVE_POT, encoding="utf-8") as f:
            zapisano = json.load(f)
        if isinstance(zapisano, dict):
            n.update({k: v for k, v in zapisano.items() if k in n})
        n = validiraj_nastavitve(n)  # I3: neveljavne nastavitve se nikoli ne naložijo, pade na privzete
    except Exception:
        pass
    return n


def shrani_nastavitve(n: dict) -> None:
    with open(NASTAVITVE_POT, "w", encoding="utf-8") as f:
        json.dump(n, f, ensure_ascii=False, indent=2)
        f.write("\n")


TEME = {
    "temna": {"bg": "#1e1e1e", "panel": "#16181d", "fg": "#e6e6e6", "muted": "#9aa0aa", "accent": "#4f9cf9"},
    "svetla": {"bg": "#f4f4f6", "panel": "#ffffff", "fg": "#1a1a1a", "muted": "#5a5f6a", "accent": "#1a5fd0"},
}


def validiraj_nastavitve(n: dict) -> dict:
    """I3 (notarsko pravilo za UI-stanje): app-lokalne nastavitve imajo pogodbo.
    Vrne očiščen dict; ob neveljavni vrednosti vrže ValueError."""
    if not isinstance(n, dict):
        raise ValueError("nastavitve morajo biti objekt")
    tema = n.get("tema", "temna")
    if tema not in TEME:
        raise ValueError(f"tema mora biti ena od: {', '.join(sorted(TEME))}")
    pisava = int(n.get("pisava", 10))
    if not 8 <= pisava <= 18:
        raise ValueError("pisava mora biti med 8 in 18")
    globina = int(n.get("globinaDrevesa", 12))
    if not 4 <= globina <= 20:
        raise ValueError("globinaDrevesa mora biti med 4 in 20")
    nacin = n.get("nacinOdpiranja", "okno")
    if nacin not in ("okno", "zavihek"):
        raise ValueError("nacinOdpiranja mora biti 'okno' ali 'zavihek'")
    return {
        "tema": tema,
        "pisava": pisava,
        "globinaDrevesa": globina,
        "samodejnoPreveri": bool(n.get("samodejnoPreveri", True)),
        "projekt": str(n["projekt"]) if n.get("projekt") else None,
        "nacinOdpiranja": nacin,
    }

# Igralni slog gumbov: vsako okno ima svojo barvo (clam tema omogoča barve)
GUMB_STILI = {
    "exe": ("#8a2f2f", "#ffffff"),
    "struktura": ("#1a5fd0", "#ffffff"),
    "vnos": ("#1e7a34", "#ffffff"),
    "mapa": ("#5a5f6a", "#ffffff"),
    "veriga": ("#0e7c7b", "#ffffff"),
    "osvezi": ("#0e7c7b", "#ffffff"),
    "izberi": ("#444a55", "#ffffff"),
    "igra": ("#8a6d00", "#ffffff"),
    "drevo": ("#7a4a00", "#ffffff"),
    "oblak": ("#6a3fb5", "#ffffff"),
    "nastavitve": ("#2c2f36", "#ffd75e"),
}


def nastavi_slog(tema: str) -> dict:
    """Nastavi ttk temo 'clam' in barvne sloge gumbov. Vrne barvno shemo teme."""
    barve = TEME.get(tema, TEME["temna"])
    st = ttk.Style()
    try:
        st.theme_use("clam")
    except Exception:
        pass
    st.configure("TFrame", background=barve["bg"])
    st.configure("TLabel", background=barve["bg"], foreground=barve["fg"])
    st.configure("TLabelframe", background=barve["bg"], foreground=barve["fg"])
    st.configure("TLabelframe.Label", background=barve["bg"], foreground=barve["fg"])
    st.configure("TButton", background=barve["panel"], foreground=barve["fg"])
    st.configure("TCheckbutton", background=barve["bg"], foreground=barve["fg"])
    st.configure("TRadiobutton", background=barve["bg"], foreground=barve["fg"])
    st.configure("TEntry", fieldbackground=barve["panel"], foreground=barve["fg"])
    for ime, (bg, fg) in GUMB_STILI.items():
        st.configure(f"{ime}.TButton", background=bg, foreground=fg)
        st.map(f"{ime}.TButton", background=[("active", bg), ("pressed", bg)], foreground=[("active", fg)])
    return barve


def gumb(parent, besedilo: str, ukaz, slog: str, **kw) -> ttk.Button:
    return ttk.Button(parent, text=besedilo, command=ukaz, style=f"{slog}.TButton", **kw)


def barve_od_mastera(master) -> dict:
    return getattr(master, "barve", None) or TEME["temna"]


def odpri_ločeno(master, ime: str, razred, project_root: str, *args):
    """Vedno ločeno okno (Toplevel) - za gnezdene odprtine (npr. dvojni klik na celico/besedo).
    Klic: odpri_ločeno(self, "CelicaOkno", CelicaOkno, self.project_root, pot)"""
    tl = tk.Toplevel(master)
    w = razred(master, project_root, *args, parent=tl)
    w.pack(fill="both", expand=True)
    tl.title(getattr(w, "NASLOV", ime))
    tl.geometry(getattr(w, "GEOMETRIJA", "900x640"))
    return w


class CelicaOkno(tk.Frame):
    """Okno ene celice znanja: naslov, opis, formula, ključne besede in celotna vsebina."""

    def __init__(self, master, project_root, *args, parent=None) -> None:
        super().__init__(parent if parent is not None else master)
        self.configure(bg=barve_od_mastera(master)["bg"])
        self.project_root = project_root
        self.pot = args[0]
        self.NASLOV = f"Atmavictu · celica: {self.pot}"
        self.GEOMETRIJA = "820x640"
        vrh = ttk.Frame(self)
        vrh.pack(fill="x", padx=8, pady=(8, 0))
        ttk.Button(vrh, text="Izračunaj formulo (varni eval)", command=self.izracunaj_formulo).pack(side="left")
        self.formula_lbl = ttk.Label(vrh, text="")
        self.formula_lbl.pack(side="left", padx=10)
        self.txt = tk.Text(self, wrap="word", font=("Consolas", 10))
        self.txt.pack(fill="both", expand=True, padx=8, pady=8)
        self.osvezi()

    def izracunaj_formulo(self) -> None:
        try:
            r = cli_json("formula", self.project_root, self.pot)
        except Exception as e:
            self.formula_lbl.configure(text=f"napaka: {e}")
            return
        if r.get("napaka"):
            self.formula_lbl.configure(text=f"formula: NAPAKA: {r['napaka']}")
        elif r.get("rezultat") is not None:
            self.formula_lbl.configure(text=f"{r['formula']} = {r['rezultat']}")
        else:
            self.formula_lbl.configure(text="celica nima math formule")

    def osvezi(self) -> None:
        self.txt.delete("1.0", "end")
        try:
            vsebina = cli_json("beri", self.project_root, self.pot)
        except Exception as e:
            self.txt.insert("end", f"Napaka pri branju: {e}")
            return
        if vsebina.get("binarna"):
            self.txt.insert("end", f"{self.pot} ({vsebina['velikost']} B) - binarna datoteka, vsebina ni prikazana")
            return
        if vsebina.get("presekano"):
            self.txt.insert("end", f"{self.pot} ({vsebina['velikost']} B) - {vsebina.get('sporocilo')}")
            return
        try:
            celice = cli_json("celice", self.project_root)["celice"]
            ime = self.pot.replace("canon/", "", 1) if self.pot.startswith("canon/") else self.pot
            c = next((x for x in celice if x["datoteka"] == ime), None)
        except Exception:
            c = None
        if c:
            self.txt.insert("end", f"# {c['naslov'] or '(brez naslova)'}\n\n")
            if c["opis"]:
                self.txt.insert("end", f"{c['opis']}\n\n")
            self.txt.insert("end", f"formula: {c['formula'] or 'brez formule (ni zapisana)'}\n\n")
            if c["kljucneBesede"]:
                self.txt.insert("end", "ključne besede: " + ", ".join(f"{w} ×{n}" for w, n in c["kljucneBesede"]) + "\n\n")
            self.txt.insert("end", "--- celotna vsebina ---\n\n")
        self.txt.insert("end", vsebina.get("vsebina") or "(prazna datoteka)")


class DrevoOkno(tk.Frame):
    """Drevo projekta (kot na GitHubu) + branje dokumentov: klik na datoteko odpre vsebino."""

    BINARNE_PRIPONE = (".png", ".ico", ".jpg", ".exe", ".bin", ".zip", ".dll", ".pdb", ".woff", ".ttf")

    def __init__(self, master, project_root, *args, parent=None) -> None:
        super().__init__(parent if parent is not None else master)
        self.configure(bg=barve_od_mastera(master)["bg"])
        self.project_root = project_root
        self.NASLOV = "Atmavictu · drevo projekta (branje dokumentov)"
        self.GEOMETRIJA = "1150x720"
        vrh = ttk.Frame(self)
        vrh.pack(fill="x", padx=8, pady=(6, 0))
        self.info_lbl = ttk.Label(vrh, text=f"projekt: {project_root}")
        self.info_lbl.pack(side="left")
        ttk.Button(vrh, text="Osveži drevo", command=self.osvezi).pack(side="right")
        paned = ttk.Panedwindow(self, orient="horizontal")
        paned.pack(fill="both", expand=True, padx=8, pady=6)
        levo = ttk.Frame(paned)
        self.tree = ttk.Treeview(levo, selectmode="browse", columns=("velikost",), show="tree headings")
        self.tree.heading("#0", text="projekt (klik na datoteko = preberi)")
        self.tree.heading("velikost", text="velikost")
        self.tree.column("#0", width=430, stretch=True)
        self.tree.column("velikost", width=90, stretch=False, anchor="e")
        self.tree.tag_configure("mapa", foreground="#8a5a00", font=("TkDefaultFont", 9, "bold"))
        self.tree.tag_configure("datoteka", foreground="#1a1a1a")
        self.tree.tag_configure("binarna", foreground="#b00020")
        self.tree.tag_configure("velika", foreground="#6a3fb5")
        self.tree.pack(fill="both", expand=True)
        self.tree.bind("<<TreeviewSelect>>", self._on_select)
        self.tree.bind("<<TreeviewOpen>>", self._on_open)
        self._nalozeno = set()  # poti map, katerih otroci so že naloženi
        self._mape = set()      # poti, za katere vemo, da so mape
        paned.add(levo, weight=1)
        desno = ttk.Frame(paned)
        self.vsebina_hdr = ttk.Label(desno, text="Izberi datoteko v drevesu.", foreground="#555")
        self.vsebina_hdr.pack(fill="x")
        self.vsebina = tk.Text(desno, wrap="none", font=("Consolas", 9))
        self.vsebina.pack(fill="both", expand=True)
        paned.add(desno, weight=2)
        self.osvezi()

    def _globina_nastavitev(self) -> int:
        if hasattr(self.master, "nastavitve"):
            return int(self.master.nastavitve.get("globinaDrevesa", 12))
        return 12

    def osvezi(self) -> None:
        """Začetni nalaganje: samo VRH drevesa (1 nivo); mape se lenobno nalagajo ob razširitvi."""
        self.tree.delete(*self.tree.get_children())
        self._nalozeno = {""}
        self._mape = set()
        try:
            d = cli_json("drevo", self.project_root, "1")
        except Exception as e:
            self.vsebina.delete("1.0", "end")
            self.vsebina.insert("end", f"Napaka: {e}")
            return
        for o in d["drevo"].get("otroci", []):
            self._vstavi("", o)
        naslov = f"drevo (lenobno nalaganje, globina do {self._globina_nastavitev()})"
        self.NASLOV = f"Atmavictu · drevo projekta - {naslov}"
        self.info_lbl.configure(text=f"projekt: {self.project_root}  ·  {naslov}  ·  klik na mapo = nalaganje, klik na datoteko = branje")

    def _vstavi(self, parent: str, vozlisce: dict) -> None:
        pot = vozlisce["pot"]
        if vozlisce["vrsta"] == "mapa":
            oznaka, tag = "📁", ("mapa",)
            tekst = vozlisce["ime"] + "/"
            velikost = ""
            iid = self.tree.insert(parent, "end", iid=pot, text=tekst, values=(velikost,), open=False, tags=tag)
            self._mape.add(pot)
            if not vozlisce.get("otroci"):
                # lažni otrok, da se pokaže puščica; ob razširitvi se zamenja s pravimi
                self.tree.insert(iid, "end", iid=pot + "/…", text="…", tags=("datoteka",))
        else:
            velikost_b = vozlisce.get("velikost", 0)
            oznaka = "🖻" if vozlisce["ime"].lower().endswith(self.BINARNE_PRIPONE) else "📄"
            tag = ("binarna",) if oznaka == "🖻" else ("velika",) if velikost_b > 100_000 else ("datoteka",)
            tekst = f"{oznaka} {vozlisce['ime']}"
            velikost = self._fmt_velikost(velikost_b)
            self.tree.insert(parent, "end", iid=pot, text=tekst, values=(velikost,), tags=tag)

    def _on_open(self, _ev=None) -> None:
        """Lenobno nalaganje: ob razširitvi mape se njeni otroci doberejo prek CLI (en nivo)."""
        try:
            sel = self.tree.selection()
            if not sel:
                return
            pot = sel[0]
            if pot in self._nalozeno or pot not in self._mape:
                return
            globina = self._globina_nastavitev()
            globina_pot = 0 if pot == "" else pot.count("/") + 1
            # odstrani lažnega otroka
            for c in self.tree.get_children(pot):
                if c.endswith("/…"):
                    self.tree.delete(c)
            if globina_pot >= globina:
                self.tree.insert(pot, "end", iid=pot + "/globina", text="(globina presežena)", tags=("velika",))
                self._nalozeno.add(pot)
                return
            otroci = cli_json("drevo-otroci", self.project_root, pot)
            for o in otroci:
                self._vstavi(pot, o)
            self._nalozeno.add(pot)
        except Exception:
            self.vsebina_hdr.configure(text="NAPAKA pri nalaganju mape", foreground="#b00020")
            self.vsebina.delete("1.0", "end")
            self.vsebina.insert("end", traceback.format_exc())

    @staticmethod
    def _fmt_velikost(n: int) -> str:
        if n < 1024:
            return f"{n} B"
        if n < 1024 * 1024:
            return f"{n / 1024:.1f} KB"
        return f"{n / (1024 * 1024):.1f} MB"

    def _on_select(self, _ev=None) -> None:
        try:
            sel = self.tree.selection()
            if not sel:
                return
            pot = sel[0]
            if pot.endswith("/…") or pot in self._mape:
                return  # lažni otrok ali mapa - ne beremo
            try:
                v = cli_json("beri", self.project_root, pot)
            except Exception as e:
                self.vsebina_hdr.configure(text=f"{pot} · NAPAKA", foreground="#b00020")
                self.vsebina.delete("1.0", "end")
                self.vsebina.insert("end", f"Napaka pri branju {pot}:\n{e}")
                return
        except Exception as e:
            # klik ne sme nikoli vreči iz okna - napako zapišemo v pano
            self.vsebina_hdr.configure(text="NAPAKA pri izbiri", foreground="#b00020")
            self.vsebina.delete("1.0", "end")
            self.vsebina.insert("end", f"Napaka pri izbiri v drevesu:\n{traceback.format_exc()}")
            return
        self.vsebina.delete("1.0", "end")
        if v.get("binarna"):
            self.vsebina_hdr.configure(text=f"{pot} · {self._fmt_velikost(v['velikost'])} · binarna datoteka - vsebina ni prikazana", foreground="#b00020")
            self.vsebina.insert("end", f"{pot} - binarna datoteka ({v['velikost']} B), vsebina ni prikazana")
        elif v.get("presekano"):
            self.vsebina_hdr.configure(text=f"{pot} · {self._fmt_velikost(v['velikost'])} · presekano", foreground="#b00020")
            self.vsebina.insert("end", f"{pot} - {v.get('sporocilo')}")
        else:
            self.vsebina_hdr.configure(text=f"{pot} · {self._fmt_velikost(v['velikost'])}", foreground="#1a7a1a")
            self.vsebina.insert("end", v.get("vsebina") or "(prazna datoteka)")

class OblakOkno(tk.Frame):
    """Oblak ključnih besed iz celic znanja; klik na besedo filtrira celice, klik na celico odpre okno."""

    def __init__(self, master, project_root, *args, parent=None) -> None:
        super().__init__(parent if parent is not None else master)
        self.configure(bg=barve_od_mastera(master)["bg"])
        self.project_root = project_root
        self.NASLOV = "Atmavictu · oblak besed (celice znanja)"
        self.GEOMETRIJA = "1000x720"
        self.izbrana: str | None = None
        top = ttk.Frame(self)
        top.pack(fill="x", padx=8, pady=4)
        ttk.Button(top, text="Osveži", command=self.osvezi).pack(side="left")
        self.info = ttk.Label(top, text="")
        self.info.pack(side="left", padx=8)
        self.oblak = tk.Text(self, wrap="word", height=10, font=("TkDefaultFont", 10))
        self.oblak.pack(fill="x", padx=8, pady=4)
        self.oblak.tag_config("beseda", foreground="#0066cc", underline=True)
        self.oblak.tag_bind("beseda", "<Button-1>", self._on_beseda_click)
        self.oblak.configure(state="disabled")
        spodaj = ttk.Frame(self)
        spodaj.pack(fill="both", expand=True, padx=8, pady=4)
        self.celice_lst = tk.Listbox(spodaj, font=("Consolas", 9))
        self.celice_lst.pack(side="left", fill="both", expand=True)
        self.celice_lst.bind("<Double-Button-1>", self._on_celica_dbl)
        graf_desno = ttk.Frame(spodaj)
        graf_desno.pack(side="right", fill="both", padx=(8, 0))
        ttk.Label(graf_desno, text="graf povezav (slovar): klik na vozlišče odpre besedo").pack(anchor="w")
        self.graf = tk.Canvas(graf_desno, width=440, height=420, bg="#101418", highlightthickness=0)
        self.graf.pack(fill="both", expand=True)
        self.graf.bind("<Button-1>", self._on_graf_click)
        self._vozlisca: dict[str, tuple[float, float]] = {}
        self.osvezi()

    def osvezi(self) -> None:
        try:
            b = cli_json("besede", self.project_root)
            c = cli_json("celice", self.project_root)
        except Exception as e:
            self.info.configure(text=f"Napaka: {e}")
            return
        self._celice = c["celice"]
        self.info.configure(text=f"besed: {b['skupajBesed']} skupaj, {b['unikatnih']} unikatnih (vse prikazane)")
        self.oblak.configure(state="normal")
        self.oblak.delete("1.0", "end")
        top = b["top"]
        maxc = top[0][1] if top else 1
        for w, n in top:
            size = 8 + round(18 * (n / maxc))
            tag = f"w_{w}"
            self.oblak.tag_config(tag, font=("TkDefaultFont", size, "bold" if n >= maxc * 0.5 else "normal"), foreground="#0066cc" if w != self.izbrana else "#cc0000", underline=True)
            self.oblak.tag_bind(tag, "<Button-1>", lambda e, ww=w: self._izberi_besedo(ww))
            self.oblak.insert("end", f"{w} ", (tag,))
        self.oblak.configure(state="disabled")
        self._prikazi_celice()
        self._naris_graf()

    def _izberi_besedo(self, w: str) -> None:
        self.izbrana = None if self.izbrana == w else w
        self.osvezi()

    def _on_beseda_click(self, ev) -> None:
        idx = self.oblak.index(f"@{ev.x},{ev.y}")
        tags = self.oblak.tag_names(idx)
        for t in tags:
            if t.startswith("w_"):
                self._izberi_besedo(t[2:])
                return

    def _naris_graf(self) -> None:
        """Graf povezav: vozlišča = shranjene besede (slovar), robovi = eksplicitne povezave (povezane)."""
        self.graf.delete("all")
        self._vozlisca = {}
        try:
            sez = cli_json("slovar-seznam", self.project_root)
            besede = [d[:-3] for d in sez.get("datoteke", [])][:80]
            povezave: dict[str, list[str]] = {}
            for w in besede:
                try:
                    p = cli_json("slovar", self.project_root, w)
                    povezave[w] = list(p.get("povezane") or [])
                except Exception:
                    povezave[w] = []
        except Exception as e:
            self.graf.create_text(10, 10, anchor="nw", text=f"napaka: {e}", fill="#cc0000")
            return
        if not besede:
            self.graf.create_text(10, 10, anchor="nw", text="(slovar je prazen - shrani besede)", fill="#888888")
            return
        w_, h_ = 440, 420
        cx, cy, r = w_ / 2, h_ / 2 + 10, min(w_, h_) / 2 - 46
        for i, beseda in enumerate(besede):
            kot = 2 * math.pi * i / len(besede) - math.pi / 2
            self._vozlisca[beseda] = (cx + r * math.cos(kot), cy + r * math.sin(kot))
        # robovi (samo med znanimi vozlišči)
        for beseda, cilji in povezave.items():
            if beseda not in self._vozlisca:
                continue
            x0, y0 = self._vozlisca[beseda]
            for cilj in cilji:
                if cilj in self._vozlisca and cilj > beseda:  # vsak rob enkrat
                    x1, y1 = self._vozlisca[cilj]
                    self.graf.create_line(x0, y0, x1, y1, fill="#3a4a5f")
        # vozlišča
        for beseda, (x, y) in self._vozlisca.items():
            barva = "#cc0000" if beseda == self.izbrana else "#1a5fd0"
            self.graf.create_oval(x - 14, y - 14, x + 14, y + 14, fill=barva, outline="#4f9cf9", tags=("vozlisce", beseda))
            self.graf.create_text(x, y, text=beseda[:10], fill="#ffffff", font=("Consolas", 7, "bold"), tags=("vozlisce", beseda))

    def _on_graf_click(self, ev) -> None:
        najblizja = None
        najd = 1e9
        for beseda, (x, y) in self._vozlisca.items():
            d = (x - ev.x) ** 2 + (y - ev.y) ** 2
            if d < najd:
                najd = d
                najblizja = beseda
        if najblizja and najd <= 20 ** 2:
            self.izbrana = najblizja
            odpri_ločeno(self, "BesedaOkno", BesedaOkno, self.project_root, f"slovar/{najblizja}.md")
            self.osvezi()

    def _prikazi_celice(self) -> None:
        self.celice_lst.delete(0, "end")
        if not self.izbrana:
            self.info.configure(text=self.info.cget("text") + "  · klik na besedo filtrira celice")
            return
        ujem = [c for c in self._celice if any(w == self.izbrana for w, _n in c["kljucneBesede"])]
        for c in ujem:
            self.celice_lst.insert("end", f"{c['datoteka']} — {c['naslov'] or '(brez naslova)'}")
        self.info.configure(text=f"beseda „{self.izbrana}“: {len(ujem)} celic (dvojni klik odpre okno)")

    def _on_celica_dbl(self, _ev=None) -> None:
        sel = self.celice_lst.curselection()
        if not sel:
            return
        vrstica = self.celice_lst.get(sel[0])
        datoteka = vrstica.split(" — ")[0]
        odpri_ločeno(self, "CelicaOkno", CelicaOkno, self.project_root, f"canon/{datoteka}")


class StrukturaOkno(tk.Frame):
    """Struktura (mreža): veriga, bistvo projekta, register, canon, besede, celice, igra - vse na enem mestu."""

    def __init__(self, master, project_root, *args, parent=None) -> None:
        super().__init__(parent if parent is not None else master)
        self.configure(bg=barve_od_mastera(master)["bg"])
        self.project_root = project_root
        self.NASLOV = "Atmavictu · struktura (mreža)"
        self.GEOMETRIJA = "1000x720"
        top = ttk.Frame(self)
        top.pack(fill="x", padx=8, pady=4)
        ttk.Button(top, text="Osveži", command=self.osvezi).pack(side="left")
        ttk.Label(top, text="Išči po vseh virih:").pack(side="left", padx=(12, 4))
        self.iskanje_var = tk.StringVar()
        ttk.Entry(top, textvariable=self.iskanje_var, width=30).pack(side="left")
        ttk.Button(top, text="Išči", command=self.isci).pack(side="left", padx=4)
        self.txt = tk.Text(self, wrap="word", font=("Consolas", 9))
        self.txt.pack(fill="both", expand=True, padx=8, pady=4)
        self.celice_lst = tk.Listbox(self, height=6, font=("Consolas", 9))
        self.celice_lst.pack(fill="x", padx=8, pady=4)
        self.celice_lst.bind("<Double-Button-1>", self._on_celica_dbl)
        ttk.Label(self, text="celice znanja (dvojni klik odpre okno celice):").pack(anchor="w", padx=8)
        self.osvezi()

    def _izpisi(self, s: str) -> None:
        self.txt.insert("end", s + "\n")

    def osvezi(self) -> None:
        self.txt.delete("1.0", "end")
        root = self.project_root
        if not has_manifest(root):
            self._izpisi("VERIGA: brez manifesta (projekt še ni začet - manifest se ustvari ob prvem vnosu)")
        else:
            ok, _out = run_verify(root)
            self._izpisi(f"VERIGA: {'PASS' if ok else 'FAIL'}")
        try:
            ov = svc_json(root, "GET", "/api/overview")
            self._izpisi(f"manifest: vhodni={len(ov.get('incomingTexts', []))} odlomki={len(ov.get('fragments', []))} vstavitve={len(ov.get('insertions', []))} pojmi={len(ov.get('concepts', []))}")
        except Exception as e:
            self._izpisi(f"manifest: napaka ({e})")
        reg = register_stats(root)
        self._izpisi(f"register: {reg['vrstic']} dogodkov ({', '.join(f'{k}×{v}' for k, v in sorted(reg['poVrsti'].items())) or 'prazno'})")
        self._izpisi(f"canon: {canon_count()} datotek")
        try:
            b = cli_json("besede", root)
            self._izpisi(f"besede: {b['skupajBesed']} skupaj, {b['unikatnih']} unikatnih; najpogostejše: " + ", ".join(f"{w} ×{n}" for w, n in b["top"][:20]))
        except Exception as e:
            self._izpisi(f"besede: napaka ({e})")
        try:
            ok_i, out_i = igra_cli(root, "stanje")
            st = parse_igra_stanje(out_i)
            self._izpisi(f"igra: {st['veriga']} (potez: {st['potez']})")
        except Exception as e:
            self._izpisi(f"igra: napaka ({e})")
        self.celice_lst.delete(0, "end")
        try:
            c = cli_json("celice", root)["celice"]
            self._celice = c
            for x in c:
                self.celice_lst.insert("end", f"{x['datoteka']} — {x['naslov'] or '(brez naslova)'}")
            self._izpisi(f"celice znanja: {len(c)} (glej seznam spodaj)")
        except Exception as e:
            self._celice = []
            self._izpisi(f"celice: napaka ({e})")

    def isci(self) -> None:
        q = self.iskanje_var.get().strip()
        if not q:
            return
        self.txt.delete("1.0", "end")
        try:
            r = cli_json("poisci", self.project_root, q)
            self._izpisi(f"iskanje „{q}“: {r['stevilo']} zadetkov")
            for z in r["zadetki"]:
                self._izpisi(f"[{z['vir']}] {z['pot']}: {z['predogled']}")
        except Exception as e:
            self._izpisi(f"napaka: {e}")

    def _on_celica_dbl(self, _ev=None) -> None:
        sel = self.celice_lst.curselection()
        if not sel:
            return
        datoteka = self.celice_lst.get(sel[0]).split(" — ")[0]
        odpri_ločeno(self, "CelicaOkno", CelicaOkno, self.project_root, f"canon/{datoteka}")


class VnosKodeOkno(tk.Frame):
    """Vnos kode/teksta: lokalna izvedba (python/bash/txt) + knjiženje v manifest (capture)."""

    def __init__(self, master, project_root, *args, parent=None) -> None:
        super().__init__(parent if parent is not None else master)
        self.configure(bg=barve_od_mastera(master)["bg"])
        self.project_root = project_root
        self.NASLOV = "Atmavictu · vnos kode / teksta (izvedi lokalno + knjiži v manifest)"
        self.GEOMETRIJA = "900x680"
        ttk.Label(self, text="Naslov vnosa:").pack(anchor="w", padx=8, pady=(8, 0))
        self.naslov_var = tk.StringVar()
        ttk.Entry(self, textvariable=self.naslov_var, width=80).pack(fill="x", padx=8)
        ttk.Label(self, text="Koda / tekst (prilepi sem):").pack(anchor="w", padx=8, pady=(8, 0))
        self.koda = tk.Text(self, wrap="none", font=("Consolas", 10))
        self.koda.pack(fill="both", expand=True, padx=8)
        gumbi = ttk.Frame(self)
        gumbi.pack(fill="x", padx=8, pady=6)
        ttk.Label(gumbi, text="Jezik:").pack(side="left")
        self.jezik_var = tk.StringVar(value="python")
        ttk.Combobox(gumbi, textvariable=self.jezik_var, values=["python", "bash", "txt"], width=8, state="readonly").pack(side="left", padx=4)
        ttk.Button(gumbi, text="Izvedi lokalno (30 s, brez omrežja)", command=self.izvedi).pack(side="left", padx=6)
        ttk.Button(gumbi, text="Knjiži v manifest (capture)", command=self.knjizi).pack(side="left", padx=6)
        self.shrani_var = tk.BooleanVar(value=False)
        ttk.Checkbutton(gumbi, text="izhod shrani v manifest", variable=self.shrani_var).pack(side="left", padx=6)
        ttk.Button(gumbi, text="Osveži manifest", command=self.osvezi).pack(side="left", padx=6)
        self.log_txt = tk.Text(self, height=12, font=("Consolas", 9), state="disabled")
        self.log_txt.pack(fill="x", padx=8, pady=4)
        self.osvezi()

    def log(self, msg: str) -> None:
        self.log_txt.configure(state="normal")
        self.log_txt.insert("end", msg.rstrip() + "\n")
        self.log_txt.see("end")
        self.log_txt.configure(state="disabled")

    def izvedi(self) -> None:
        """Lokalna izvedba prilepljene kode (brez omrežja, časovna omejitev 30 s)."""
        lang = self.jezik_var.get()
        code = self.koda.get("1.0", "end").rstrip("\n")
        if not code.strip():
            self.log("Izvedi: najprej prilepi kodo/tekst.")
            return
        try:
            if lang == "txt":
                self.log(f"[txt] ni izvedeno, samo preverjeno: {len(code)} znakov, {code.count(chr(10)) + 1} vrstic")
                return
            if lang == "python":
                dovoljeno, razlog = ast_gate(code)
                if not dovoljeno:
                    self.log(f"[python] zavrnjeno z AST vrati (notarsko pravilo: izvedena koda ne sme pisati v projekt): {razlog}")
                    return
                cmd = [sys.executable, "-c", code]
            else:
                self.log("[bash] POZOR: bash ni omejen z AST vrati in lahko bere/piše kjerkoli v projektni mapi.")
                cmd = ["bash", "-c", code]
            t0 = time.monotonic()
            proc = subprocess.run(cmd, capture_output=True, text=True, timeout=30, cwd=self.project_root)
            dt = time.monotonic() - t0
            izhod = (proc.stdout + proc.stderr).strip()
            self.log(f"[{lang}] exit={proc.returncode}, {dt:.2f} s\n{izhod[:4000]}")
            if self.shrani_var.get():
                naslov = (self.naslov_var.get().strip() or "vnos") + f" (izhod {lang})"
                ok, out = cli_raw("capture", self.project_root, naslov, f"# izhod ({lang}, exit={proc.returncode})\n{izhod}")
                self.log(("Izhod shranjen v manifest.\n" if ok else "Shranjevanje ni uspelo:\n") + out)
        except subprocess.TimeoutExpired:
            self.log(f"[{lang}] časovna omejitev 30 s presežena - ustavljeno.")
        except Exception as e:
            self.log(f"[{lang}] NAPAKA: {e}")
        self.osvezi()

    def knjizi(self) -> None:
        naslov = self.naslov_var.get().strip() or "vnos"
        body = self.koda.get("1.0", "end").rstrip("\n")
        ok, out = cli_raw("capture", self.project_root, naslov, body)
        self.log(("OK:\n" if ok else "NAPAKA:\n") + out)
        self.osvezi()

    def osvezi(self) -> None:
        try:
            m = svc_json(self.project_root, "GET", "/api/manifest")
            self.log(f"vhodni teksti: {len(m.get('incomingTexts', []))}, odlomki: {len(m.get('fragments', []))}, vstavitve: {len(m.get('insertions', []))}")
        except Exception as e:
            self.log(f"manifest napaka: {e}")


class PovezaveOkno(tk.Frame):
    """Povezave projekta: git (branch, remote, zadnji commiti, status) + GitHub (odprti PR-ji prek gh) + lokalna veriga.

    Lokalni del (git log/status/branch, drevo, verify) deluje brez omrežja; samo 'gh pr list' potrebuje omrežje in prijavo.
    """

    def __init__(self, master, project_root, *args, parent=None) -> None:
        super().__init__(parent if parent is not None else master)
        self.configure(bg=barve_od_mastera(master)["bg"])
        self.project_root = project_root
        self.NASLOV = "Atmavictu · povezave (git + GitHub)"
        self.GEOMETRIJA = "980x640"
        top = ttk.Frame(self)
        top.pack(fill="x", padx=8, pady=4)
        ttk.Button(top, text="Osveži", command=self.osvezi).pack(side="left")
        ttk.Label(top, text="lokalno: git + veriga; GitHub del prek gh (če je prijavljen)").pack(side="left", padx=10)
        self.txt = tk.Text(self, wrap="word", font=("Consolas", 9))
        self.txt.pack(fill="both", expand=True, padx=8, pady=4)
        self.osvezi()

    def _izpisi(self, s: str) -> None:
        self.txt.insert("end", s + "\n")

    def osvezi(self) -> None:
        self.txt.delete("1.0", "end")
        root = self.project_root
        ok, br = git_v(root, "branch", "--show-current")
        self._izpisi(f"branch: {br if ok else 'napaka: ' + br}")
        ok, rem = git_v(root, "remote", "-v")
        self._izpisi(f"remote:\n{rem if ok else 'napaka: ' + rem}")
        ok, log = git_v(root, "log", "--oneline", "-8")
        self._izpisi(f"zadnji commiti:\n{log if ok else 'napaka: ' + log}")
        ok, st = git_v(root, "status", "--short")
        n_sprem = len([l for l in st.splitlines() if l.strip()]) if ok else -1
        self._izpisi(f"status: {'čisto' if ok and n_sprem == 0 else (f'{n_sprem} spremenjenih datotek' if ok else 'napaka: ' + st)}")
        if ok and n_sprem > 0:
            self._izpisi(st[:1500])
        ok, prs = gh_prs_odprti(root)
        self._izpisi(f"GitHub odprti PR-ji (gh):\n{prs if ok else '(ni na voljo: ' + prs + ')'}")
        try:
            d = cli_json("drevo", root, "1")
            self._izpisi(f"drevo projekta (1. nivo): {d.get('stevilo', '?')} vozlišč")
        except Exception as e:
            self._izpisi(f"drevo: napaka ({e})")
        if has_manifest(root):
            ok_v, out_v = run_verify(root)
            self._izpisi(f"veriga: {'PASS' if ok_v else 'FAIL'}")
        else:
            self._izpisi("veriga: brez manifesta (projekt še ni začet)")
        reg = register_stats(root)
        self._izpisi(f"register: {reg['vrstic']} dogodkov")


class BojisceOkno(tk.Frame):
    """Bojišče: 2D mreža na tk.Canvas. Žetoni so celice (osnova + meta-celice iz verige).
    Klik na žeton = izberi; klik na prazno polje = premik (poteza 'premik: X na (v,s)' v igra.jsonl).
    Razdalja do izbranega žetona (Chebyshev) se kaže ob premiku miške. Vse hash-vezano."""

    VRSTIC = 8
    STOLPCEV = 12
    CELICA = 46

    def __init__(self, master, project_root, *args, parent=None) -> None:
        super().__init__(parent if parent is not None else master)
        self.configure(bg=barve_od_mastera(master)["bg"])
        self.project_root = project_root
        self.NASLOV = "Atmavictu · bojišče (mreža 2D, žetoni = celice)"
        self.GEOMETRIJA = f"{self.STOLPCEV * self.CELICA + 20}x{self.VRSTIC * self.CELICA + 150}"
        self.izbran: str | None = None
        self.pozicije: dict[str, tuple[int, int]] = {}
        top = ttk.Frame(self)
        top.pack(fill="x", padx=8, pady=4)
        ttk.Button(top, text="Osveži", command=self.osvezi).pack(side="left")
        ttk.Button(top, text="Preveri verigo (sprejmi)", command=self.preveri).pack(side="left", padx=6)
        self.veriga_lbl = ttk.Label(top, text="veriga: ?")
        self.veriga_lbl.pack(side="left", padx=8)
        self.sprejem_lbl = ttk.Label(top, text="")
        self.sprejem_lbl.pack(side="left", padx=8)
        self.razdalja_lbl = ttk.Label(top, text="")
        self.razdalja_lbl.pack(side="left", padx=8)
        self.canvas = tk.Canvas(self, width=self.STOLPCEV * self.CELICA, height=self.VRSTIC * self.CELICA,
                                bg="#101418", highlightthickness=0)
        self.canvas.pack(padx=8, pady=4)
        self.canvas.bind("<Button-1>", self._klik)
        self.canvas.bind("<Motion>", self._miska)
        # vhod (odjemanje): tipkovnica - puscice premikajo izbranega zetona, enter = preveri
        self.canvas.bind("<KeyPress>", self._tipka)
        self.canvas.focus_set()
        self.osvezi()

    def _tipka(self, ev) -> None:
        """Vhod dogodkov (tipkovnica): puscice = premik izbranega zetona (poteza), enter = preveri verigo."""
        if not self.izbran:
            return
        v, s = self.pozicije.get(self.izbran, (0, 0))
        premiki = {"Up": (v - 1, s), "Down": (v + 1, s), "Left": (v, s - 1), "Right": (v, s + 1)}
        if ev.keysym in premiki:
            nv, ns = premiki[ev.keysym]
            self._klik_na(nv, ns)
        elif ev.keysym == "Return":
            self.preveri()

    def vidno_polje(self, razdalja: int = 3) -> list[str]:
        """Percepcija: katere celice izbrani zeton 'vidi' (Chebyshev <= razdalja)."""
        if not self.izbran or self.izbran not in self.pozicije:
            return []
        zv, zs = self.pozicije[self.izbran]
        return [ime for ime, (v, s) in self.pozicije.items()
                if ime != self.izbran and max(abs(v - zv), abs(s - zs)) <= razdalja]

    def _celice_igre(self) -> list[str]:
        try:
            _ok, out = igra_cli(self.project_root, "stanje")
            st = parse_igra_stanje(out)
            celice = list(st["celice"])
        except Exception:
            celice = []
        for p in igra_poteze_seznam(self.project_root):
            pr = str(p.get("pravilo", ""))
            if pr.startswith("nova celica:"):
                ime = pr[len("nova celica:"):].strip()
                if ime and ime not in celice:
                    celice.append(ime)
        return celice

    def osvezi(self) -> None:
        celice = self._celice_igre()
        poz: dict[str, tuple[int, int]] = {}
        for i, ime in enumerate(celice):
            poz[ime] = (0, min(i, self.STOLPCEV - 1))
        for p in igra_poteze_seznam(self.project_root):
            pr = str(p.get("pravilo", ""))
            m = re.match(r"^premik:\s*(.+?)\s+na\s*\((\d+)\s*,\s*(\d+)\)\s*$", pr)
            if m and m.group(1) in poz:
                poz[m.group(1)] = (int(m.group(2)), int(m.group(3)))
        self.pozicije = poz
        try:
            _ok, out = igra_cli(self.project_root, "stanje")
            st = parse_igra_stanje(out)
            self.veriga_lbl.configure(text=f"veriga: {st['veriga']}")
        except Exception as e:
            self.veriga_lbl.configure(text=f"veriga: napaka ({e})")
        self._naris()

    def _naris(self) -> None:
        c = self.canvas
        c.delete("all")
        for v in range(self.VRSTIC + 1):
            c.create_line(0, v * self.CELICA, self.STOLPCEV * self.CELICA, v * self.CELICA, fill="#2a2f3a")
        for s in range(self.STOLPCEV + 1):
            c.create_line(s * self.CELICA, 0, s * self.CELICA, self.VRSTIC * self.CELICA, fill="#2a2f3a")
        vidno = set(self.vidno_polje(3)) | ({self.izbran} if self.izbran else set())
        for ime, (v, s) in self.pozicije.items():
            x0, y0 = s * self.CELICA + 4, v * self.CELICA + 4
            x1, y1 = (s + 1) * self.CELICA - 4, (v + 1) * self.CELICA - 4
            barva = "#4f9cf9" if ime == self.izbran else ("#8a6d00" if ime in vidno else "#3a3f2a")
            obris = "#ffffff" if ime == self.izbran else ("#e6c200" if ime in vidno else "")
            c.create_oval(x0, y0, x1, y1, fill=barva, outline=obris)
            c.create_text((x0 + x1) // 2, (y0 + y1) // 2, text=ime[:8], fill="#ffffff", font=("Consolas", 8, "bold"))

    def _klik(self, ev) -> None:
        self._klik_na(ev.y // self.CELICA, ev.x // self.CELICA)

    def _klik_na(self, v: int, s: int) -> None:
        if not (0 <= v < self.VRSTIC and 0 <= s < self.STOLPCEV):
            return
        zasedeno = {ime for ime, (zv, zs) in self.pozicije.items() if (zv, zs) == (v, s)}
        if zasedeno:
            self.izbran = next(iter(zasedeno))
        elif self.izbran:
            self.premakni(self.izbran, v, s)
        self._naris()

    def premakni(self, ime: str, v: int, s: int) -> None:
        ok, _out = igra_cli(self.project_root, "poteza", f"premik: {ime} na ({v},{s})", "pogoj,posledica")
        if ok:
            self.pozicije[ime] = (v, s)
            try:
                _ok2, out2 = igra_cli(self.project_root, "stanje")
                st = parse_igra_stanje(out2)
                self.veriga_lbl.configure(text=f"veriga: {st['veriga']}")
            except Exception:
                pass
        self._naris()

    def _miska(self, ev) -> None:
        if not self.izbran or self.izbran not in self.pozicije:
            self.razdalja_lbl.configure(text="")
            return
        zv, zs = self.pozicije[self.izbran]
        v, s = ev.y // self.CELICA, ev.x // self.CELICA
        d = max(abs(v - zv), abs(s - zs))
        self.razdalja_lbl.configure(text=f"razdalja do '{self.izbran}': {d} polj (Chebyshev)")

    def preveri(self) -> None:
        ok, out = igra_cli(self.project_root, "preveri")
        self.sprejem_lbl.configure(text="SPREJETO - veriga PASS" if ok and "PASS" in out else "zavrnjeno - glej verigo")


class KronikaOkno(tk.Frame):
    """Kronika: register preverjanj + igra.jsonl v človeško berljivih vrsticah (samo branje)."""

    def __init__(self, master, project_root, *args, parent=None) -> None:
        super().__init__(parent if parent is not None else master)
        self.configure(bg=barve_od_mastera(master)["bg"])
        self.project_root = project_root
        self.NASLOV = "Atmavictu · kronika (register + igra, berljivo)"
        self.GEOMETRIJA = "980x640"
        top = ttk.Frame(self)
        top.pack(fill="x", padx=8, pady=4)
        ttk.Button(top, text="Osveži", command=self.osvezi).pack(side="left")
        ttk.Label(top, text="Filter:").pack(side="left", padx=(12, 4))
        self.filter_var = tk.StringVar()
        ttk.Entry(top, textvariable=self.filter_var, width=30).pack(side="left")
        ttk.Button(top, text="Filtriraj", command=self.osvezi).pack(side="left", padx=4)
        ttk.Label(top, text="poglavje:").pack(side="left", padx=(12, 4))
        self.poglavje_var = tk.StringVar(value="knjiga/kronika.md")
        ttk.Entry(top, textvariable=self.poglavje_var, width=22).pack(side="left")
        ttk.Button(top, text="Izvozi zgodbo v poglavje", command=self.izvozi_v_poglavje).pack(side="left", padx=4)
        self.izvoz_lbl = ttk.Label(top, text="")
        self.izvoz_lbl.pack(side="left", padx=8)
        self.txt = tk.Text(self, wrap="word", font=("Consolas", 9))
        self.txt.pack(fill="both", expand=True, padx=8, pady=4)
        self.osvezi()

    def izvozi_v_poglavje(self) -> None:
        """Izvozi verigo igra.jsonl v poglavje (manifest + materializirana .md datoteka)."""
        pot = self.poglavje_var.get().strip() or "knjiga/kronika.md"
        try:
            r = cli_json("kronika-izvoz", self.project_root, pot)
            self.izvoz_lbl.configure(
                text=f"izvoženo: {r['materializacija']['datoteka']} "
                     f"({r['poteze']} potez, sha256 {r['materializacija']['sha256'][:12]}...)"
            )
        except Exception as e:
            self.izvoz_lbl.configure(text=f"izvoz napaka: {e}")
        self.osvezi()

    def osvezi(self) -> None:
        self.txt.delete("1.0", "end")
        vrstice = kronika_vrstice(self.project_root)
        f = self.filter_var.get().strip().lower()
        if f:
            vrstice = [v for v in vrstice if f in v.lower()]
        self.txt.insert("end", f"kronika: {len(vrstice)} dogodkov (vir: REGISTER-PREVERJANJ.jsonl + igra.jsonl)\n\n")
        for v in vrstice:
            self.txt.insert("end", v + "\n")


class BesedaOkno(tk.Frame):
    """Ločeno okno ene shranjene besede (slovar/<beseda>.md): značajni list + varni eval formule."""

    def __init__(self, master, project_root, *args, parent=None) -> None:
        super().__init__(parent if parent is not None else master)
        self.configure(bg=barve_od_mastera(master)["bg"])
        self.project_root = project_root
        self.pot = args[0]
        self.NASLOV = f"Atmavictu · beseda: {self.pot}"
        self.GEOMETRIJA = "820x640"
        vrh = ttk.Frame(self)
        vrh.pack(fill="x", padx=8, pady=(8, 0))
        ttk.Button(vrh, text="Izračunaj formulo (varni eval)", command=self.izracunaj_formulo).pack(side="left")
        self.formula_lbl = ttk.Label(vrh, text="")
        self.formula_lbl.pack(side="left", padx=10)
        self.povezave_frame = ttk.Frame(self)
        self.povezave_frame.pack(fill="x", padx=8)
        self.txt = tk.Text(self, wrap="word", font=("Consolas", 10))
        self.txt.pack(fill="both", expand=True, padx=8, pady=8)
        self.osvezi()

    def osvezi(self) -> None:
        self.txt.delete("1.0", "end")
        try:
            v = cli_json("beri", self.project_root, self.pot)
            vsebina = v.get("vsebina") or "(prazno)"
            self.txt.insert("end", vsebina)
            # eksplicitne povezave iz značajnega lista -> klikabilni gumbi
            for w in self.povezave_frame.winfo_children():
                w.destroy()
            povezi = []
            v_razdelku = False
            for vrstica in vsebina.splitlines():
                if vrstica.startswith("## Povezane besede"):
                    v_razdelku = True
                    continue
                if v_razdelku and vrstica.startswith("## "):
                    break
                if v_razdelku:
                    m = re.match(r"^-\s+(\S+)\s*$", vrstica)
                    if m and not m.group(1).startswith("("):
                        povezi.append(m.group(1))
            if povezi:
                ttk.Label(self.povezave_frame, text="povezane besede:").pack(side="left", padx=(0, 6))
                for pv in povezi:
                    ttk.Button(
                        self.povezave_frame,
                        text=pv,
                        command=lambda p=pv: odpri_ločeno(self, "BesedaOkno", BesedaOkno, self.project_root, f"slovar/{p}.md"),
                    ).pack(side="left", padx=2)
        except Exception as e:
            self.txt.insert("end", f"napaka: {e}")

    def izracunaj_formulo(self) -> None:
        try:
            r = cli_json("formula", self.project_root, self.pot)
        except Exception as e:
            self.formula_lbl.configure(text=f"napaka: {e}")
            return
        if r.get("napaka"):
            self.formula_lbl.configure(text=f"formula: NAPAKA: {r['napaka']}")
        elif r.get("rezultat") is not None:
            self.formula_lbl.configure(text=f"{r['formula']} = {r['rezultat']}")
        else:
            self.formula_lbl.configure(text="beseda nima math formule")


class SlovarOkno(tk.Frame):
    """Slovar: vsaka beseda ima svojo celico (značajni list). Iščeš besedo -> analiza, kaj implicira
    (zadetki, sovpadljive besede, povezane canon celice); 'Shrani kot celico' zapiše slovar/<beseda>.md prek CLI."""

    def __init__(self, master, project_root, *args, parent=None) -> None:
        super().__init__(parent if parent is not None else master)
        self.configure(bg=barve_od_mastera(master)["bg"])
        self.project_root = project_root
        self.NASLOV = "Atmavictu · slovar (beseda = celica z značajnim listom)"
        self.GEOMETRIJA = "1100x680"
        top = ttk.Frame(self)
        top.pack(fill="x", padx=8, pady=4)
        ttk.Label(top, text="Beseda:").pack(side="left")
        self.beseda_var = tk.StringVar()
        e = ttk.Entry(top, textvariable=self.beseda_var, width=24)
        e.pack(side="left", padx=4)
        e.bind("<Return>", lambda _ev: self.isci())
        ttk.Button(top, text="Išči", command=self.isci).pack(side="left", padx=4)
        ttk.Label(top, text="Opis za značajni list:").pack(side="left", padx=(12, 4))
        self.opis_var = tk.StringVar()
        ttk.Entry(top, textvariable=self.opis_var, width=36).pack(side="left", padx=4)
        ttk.Button(top, text="Shrani kot celico (slovar/<beseda>.md)", command=self.shrani).pack(side="left", padx=6)
        ttk.Label(top, text="Shranjene besede:").pack(side="left", padx=(12, 4))
        self.seznam_var = tk.StringVar()
        self.seznam_cb = ttk.Combobox(top, textvariable=self.seznam_var, width=24, state="readonly")
        self.seznam_cb.pack(side="left", padx=4)
        self.seznam_cb.bind("<<ComboboxSelected>>", lambda _ev: (self.beseda_var.set(self.seznam_var.get().removesuffix(".md")), self.isci()))
        ttk.Button(top, text="Osveži seznam", command=self.osvezi_seznam).pack(side="left", padx=4)
        glavni = ttk.Frame(self)
        glavni.pack(fill="both", expand=True, padx=8, pady=4)
        levo = ttk.Frame(glavni)
        levo.pack(side="left", fill="y")
        ttk.Label(levo, text="pogoste besede (dvojni klik = išči):").pack(anchor="w")
        self.seznam_lst = tk.Listbox(levo, width=26, height=14, font=("Consolas", 9))
        self.seznam_lst.pack(fill="x")
        self.seznam_lst.bind("<Double-Button-1>", self._dbl_beseda)
        ttk.Label(levo, text="shranjene besede (dvojni klik = svoje okno):").pack(anchor="w", pady=(8, 0))
        self.shranjene_lst = tk.Listbox(levo, width=26, height=14, font=("Consolas", 9))
        self.shranjene_lst.pack(fill="x")
        self.shranjene_lst.bind("<Double-Button-1>", self._dbl_shranjena)
        self.txt = tk.Text(glavni, wrap="word", font=("Consolas", 9))
        self.txt.pack(side="left", fill="both", expand=True, padx=(4, 0))
        self.osvezi_seznam()
        self.osvezi_top()
        self.isci()

    def osvezi_seznam(self) -> None:
        try:
            s = cli_json("slovar-seznam", self.project_root)
            self.seznam_cb["values"] = s["datoteke"]
            self.shranjene_lst.delete(0, "end")
            for d in s["datoteke"]:
                self.shranjene_lst.insert("end", d)
        except Exception as e:
            self.seznam_cb["values"] = []
            self.txt.insert("end", f"slovar-seznam napaka: {e}\n")

    def _dbl_shranjena(self, _ev) -> None:
        sel = self.shranjene_lst.curselection()
        if sel:
            odpri_ločeno(self, "BesedaOkno", BesedaOkno, self.project_root, f"slovar/{self.shranjene_lst.get(sel[0])}")

    def osvezi_top(self) -> None:
        self.seznam_lst.delete(0, "end")
        try:
            b = cli_json("besede", self.project_root, "", "60")
            for w, n in b["top"][:60]:
                self.seznam_lst.insert("end", f"{w} ×{n}")
        except Exception:
            pass

    def _dbl_beseda(self, _ev) -> None:
        sel = self.seznam_lst.curselection()
        if sel:
            self.beseda_var.set(self.seznam_lst.get(sel[0]).split(" ×")[0])
            self.isci()

    def isci(self) -> None:
        w = self.beseda_var.get().strip()
        self.txt.delete("1.0", "end")
        if not w:
            return
        try:
            r = cli_json("slovar", self.project_root, w)
        except Exception as e:
            self.txt.insert("end", f"napaka: {e}")
            return
        t = self.txt
        t.insert("end", f"# {r['beseda']}  (zadetkov: {r['steviloZadetrov']}, shranjeno: {'DA - ' + r['shranjenaPot'] if r['shranjeno'] else 'ne'})\n")
        if r.get("znak"):
            t.insert("end", f"znak (iz implikacij): **{r['znak']}**\n")
        t.insert("end", "\n")
        t.insert("end", "## Lastnosti (kaj beseda implicira - sovpadajoče besede)\n")
        for wb, n in r["sovpadljive"]:
            t.insert("end", f"- {wb} ×{n}\n")
        t.insert("end", "\n## Povezane celice znanja (canon)\n")
        for c in r["celice"]:
            t.insert("end", f"- canon/{c['datoteka']} - {c['naslov'] or '(brez naslova)'}{' | formula: ' + c['formula'] if c['formula'] else ''}\n")
        t.insert("end", "\n## Zadetki v virih\n")
        for z in r["zadetki"]:
            t.insert("end", f"- [{z['vir']}] {z['pot']}: {z['predogled']}\n")

    def shrani(self) -> None:
        w = self.beseda_var.get().strip()
        if not w:
            return
        ok, out = cli_raw("slovar-shrani", self.project_root, w, self.opis_var.get().strip())
        self.txt.insert("end", ("\n[shranjeno] " if ok else "\n[NAPAKA] ") + out + "\n")
        self.osvezi_seznam()


def preberi_nastavitve_projekta(root: str) -> dict:
    """Nastavitve igre iz <root>/nastavitve.json (če obstajajo)."""
    try:
        with open(os.path.join(root, "nastavitve.json"), encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {}


class SimulacijaOkno(tk.Frame):
    """Simulacija živih celic: vsaka beseda-celica ima shrambo (slovar/<beseda>.md), ime je njen original,
    zgodovina je hash-veriga (koraki z logično uro tick:n). Polje se spreminja: h pada, z raste če site,
    prag znanja -> simbol + nadgradnja shrambe. Vsak korak je poteza v verigi -> preverljivo."""

    VRSTIC = 8
    STOLPCEV = 12
    CELICA = 52

    def __init__(self, master, project_root, *args, parent=None) -> None:
        super().__init__(parent if parent is not None else master)
        self.configure(bg=barve_od_mastera(master)["bg"])
        self.project_root = project_root
        ns_projekta = preberi_nastavitve_projekta(project_root)
        self.VRSTIC = int(ns_projekta.get("vrstic", self.VRSTIC))
        self.STOLPCEV = int(ns_projekta.get("stolpcev", self.STOLPCEV))
        self._auto_interval = int(ns_projekta.get("autoIntervalMs", 400))
        self.NASLOV = "Atmavictu · simulacija (celice pridobivajo znanje, veriga gradi zgodovino)"
        self.GEOMETRIJA = f"{self.STOLPCEV * self.CELICA + 380}x{self.VRSTIC * self.CELICA + 190}"
        self.stanje: dict = {}
        self._samodejno = False
        self._seed_var = tk.StringVar(value="seed-1")
        top = ttk.Frame(self)
        top.pack(fill="x", padx=8, pady=4)
        ttk.Button(top, text="Korak (1 tick)", command=self.korak).pack(side="left")
        ttk.Button(top, text="Simuliraj 10", command=self.simuliraj10).pack(side="left", padx=4)
        self.auto_btn = ttk.Button(top, text="Samodejno: izklopljeno", command=self._preklapli_auto)
        self.auto_btn.pack(side="left", padx=4)
        ttk.Button(top, text="Preveri verigo (sprejmi)", command=self.preveri).pack(side="left", padx=4)
        ttk.Label(top, text="seed:").pack(side="left", padx=(10, 2))
        ttk.Entry(top, textvariable=self._seed_var, width=10).pack(side="left")
        ttk.Label(top, text="nove celice (vejica):").pack(side="left", padx=(10, 2))
        self.nove_var = tk.StringVar()
        ttk.Entry(top, textvariable=self.nove_var, width=18).pack(side="left")
        ttk.Button(top, text="Ustvari shrambe", command=self.ustvari).pack(side="left", padx=4)
        ttk.Button(top, text="Avto iz korpusa (pogoste besede)", command=self.ustvari_avto).pack(side="left", padx=4)
        self.zrtev_var = tk.StringVar()
        self.zrtev_cb = ttk.Combobox(top, textvariable=self.zrtev_var, width=12, state="readonly")
        self.zrtev_cb.pack(side="left", padx=(10, 2))
        ttk.Button(top, text="Izbrana celica požre žrtev", command=self.pozri_izbiro).pack(side="left", padx=4)
        ttk.Button(top, text="Konec seje", command=self.konec_seje).pack(side="left", padx=4)
        ttk.Button(top, text="Scenarij (pot skozi svet, 12 korakov)", command=self.scenarij).pack(side="left", padx=4)
        top2 = ttk.Frame(self)
        top2.pack(fill="x", padx=8, pady=2)
        ttk.Label(top2, text="celica A:").pack(side="left")
        self.inter_a_var = tk.StringVar()
        self.inter_a_cb = ttk.Combobox(top2, textvariable=self.inter_a_var, width=12, state="readonly")
        self.inter_a_cb.pack(side="left", padx=(2, 6))
        ttk.Label(top2, text="celica B:").pack(side="left")
        self.inter_b_var = tk.StringVar()
        self.inter_b_cb = ttk.Combobox(top2, textvariable=self.inter_b_var, width=12, state="readonly")
        self.inter_b_cb.pack(side="left", padx=(2, 6))
        ttk.Label(top2, text="učinek:").pack(side="left")
        self.ucinek_var = tk.StringVar(value="z+1")
        ttk.Entry(top2, textvariable=self.ucinek_var, width=10).pack(side="left", padx=(2, 6))
        ttk.Button(top2, text="Interakcija (oboje nagrajeni)", command=self.interakcija_izbiro).pack(side="left", padx=4)
        ttk.Label(top2, text="vzdevek:").pack(side="left", padx=(10, 2))
        self.vzdevek_var = tk.StringVar()
        ttk.Entry(top2, textvariable=self.vzdevek_var, width=12).pack(side="left", padx=(2, 6))
        ttk.Button(top2, text="Vzdevek celici A", command=self.vzdevek_izbiro).pack(side="left", padx=4)
        self.veriga_lbl = ttk.Label(top, text="veriga: ?")
        self.veriga_lbl.pack(side="left", padx=8)
        self.stanje_lbl = ttk.Label(top, text="stanje: pripravljena")
        self.stanje_lbl.pack(side="left", padx=8)
        self.sprejem_lbl = ttk.Label(top, text="")
        self.sprejem_lbl.pack(side="left", padx=8)
        sredina = ttk.Frame(self)
        sredina.pack(fill="both", expand=True, padx=8, pady=4)
        self.canvas = tk.Canvas(sredina, width=self.STOLPCEV * self.CELICA, height=self.VRSTIC * self.CELICA,
                                bg="#101418", highlightthickness=0)
        self.canvas.pack(side="left")
        kar_frame = ttk.Frame(sredina)
        kar_frame.pack(side="left", fill="y", padx=(8, 0))
        ttk.Label(kar_frame, text="karakter list (klik = izberi celico A)").pack(anchor="w")
        self.kar_tree = ttk.Treeview(
            kar_frame,
            columns=("ime", "titula", "poklic", "starost", "lvl", "simboli", "atributi"),
            show="headings",
            height=12,
        )
        for col, w in (("ime", 70), ("titula", 60), ("poklic", 70), ("starost", 50), ("lvl", 35), ("simboli", 60), ("atributi", 120)):
            self.kar_tree.heading(col, text=col)
            self.kar_tree.column(col, width=w, anchor="w")
        self.kar_tree.pack(fill="y")
        self.kar_tree.bind("<Button-1>", self._kar_klik)
        self.opis_lbl = ttk.Label(self, text="")
        self.opis_lbl.pack(anchor="w", padx=8)
        self._seedano = False
        self.stanje_igre = "pripravljena"
        # vhod (odjemanje): space = korak, s = simuliraj 10, a = samodejno, enter = preveri, k = konec seje
        self.bind("<space>", lambda _e: self.korak())
        self.bind("<KeyPress-s>", lambda _e: self.simuliraj10())
        self.bind("<KeyPress-a>", lambda _e: self._preklapli_auto())
        self.bind("<Return>", lambda _e: self.preveri())
        self.bind("<KeyPress-k>", lambda _e: self.konec_seje())
        self.osvezi()

    def _nastavi_stanje(self, stanje: str) -> None:
        self.stanje_igre = stanje
        self.stanje_lbl.configure(text=f"stanje: {stanje}")

    def konec_seje(self) -> None:
        """Konec seje: poteza v verigi + povzetek; stanje igre = končana."""
        try:
            ok, out = igra_cli(self.project_root, "poteza", f"konec seje: seed={self._seed_var.get()}", "pogoj,posledica")
            self._nastavi_stanje("končana" if ok else "napaka")
            self.osvezi()
            celice = self.stanje.get("celice", {})
            simbole = sum(int(c.get("s", 0)) for c in celice.values())
            self.opis_lbl.configure(
                text=f"konec seje: celic={len(celice)}, korakov={self.stanje.get('steviloKorakov', 0)}, "
                     f"simbolov={simbole}, nadgradenj={sum(int(c.get('nadgradnje', 0)) for c in celice.values())}"
            )
        except Exception as e:
            self.opis_lbl.configure(text=f"konec seje napaka: {e}")
            self.osvezi()

    def _preveri_seed(self) -> None:
        """Ob prvem odprtju, če ni še nobene celice: samodejno ustvari celice iz pogostih besed korpusa."""
        if self._seedano:
            return
        self._seedano = True
        try:
            s = cli_json("slovar-seznam", self.project_root)
            if s["stevilo"] > 0:
                return
            if self.stanje.get("celice"):
                return
            r = cli_json("simulacija", "ustvari-avto", self.project_root, "20", "2")
            self.opis_lbl.configure(text=f"začetna vsebina: iz korpusa ustvarjenih celic: {len(r['ustvarjene'])} ({', '.join(r['ustvarjene'][:8])})")
        except Exception:
            pass

    def osvezi(self) -> None:
        try:
            self.stanje = cli_json("simulacija", "stanje", self.project_root)
        except Exception as e:
            self.stanje = {"celice": {}, "steviloKorakov": 0, "celiceSimulacije": []}
            self.opis_lbl.configure(text=f"napaka stanja: {e}")
        self._preveri_seed()
        self._naris()
        try:
            _ok, out = igra_cli(self.project_root, "stanje")
            st = parse_igra_stanje(out)
            self.veriga_lbl.configure(text=f"veriga: {st['veriga']}")
        except Exception:
            pass

    def _naris(self) -> None:
        c = self.canvas
        c.delete("all")
        for v in range(self.VRSTIC + 1):
            c.create_line(0, v * self.CELICA, self.STOLPCEV * self.CELICA, v * self.CELICA, fill="#2a2f3a")
        for s in range(self.STOLPCEV + 1):
            c.create_line(s * self.CELICA, 0, s * self.CELICA, self.VRSTIC * self.CELICA, fill="#2a2f3a")
        celice = self.stanje.get("celice", {})
        for i, (ime, cs) in enumerate(sorted(celice.items())):
            v = int(cs.get("v", 0)) % self.VRSTIC
            s = (int(cs.get("c", 0)) + i) % self.STOLPCEV
            x0, y0 = s * self.CELICA + 3, v * self.CELICA + 3
            x1, y1 = (s + 1) * self.CELICA - 3, (v + 1) * self.CELICA - 3
            c.create_oval(x0, y0, x1, y1 - 12, fill="#1a5fd0", outline="#4f9cf9")
            c.create_text((x0 + x1) // 2, (y0 + y1 - 12) // 2, text=ime[:8], fill="#ffffff", font=("Consolas", 7, "bold"))
            h = max(0, min(10, int(cs.get("h", 0))))
            z = max(0, int(cs.get("z", 0)))
            n = int(cs.get("s", 0))
            c.create_rectangle(x0, y1 - 10, x0 + (x1 - x0) * h / 10, y1 - 5, fill="#1e7a34", outline="")
            c.create_rectangle(x0, y1 - 4, x0 + (x1 - x0) * min(z, 20) / 20, y1, fill="#8a6d00", outline="")
            c.create_text(x1, y0 + 4, text=f"s={n}", fill="#e6e6e6", font=("Consolas", 7), anchor="ne")
        inici = self.stanje.get("iniciativa") or []
        cp = self.stanje.get("checkpointi") or {}
        kar = self.stanje.get("karakterji") or []
        self.zrtev_cb["values"] = sorted(self.stanje.get("celice", {}).keys())
        self.inter_a_cb["values"] = sorted(self.stanje.get("celice", {}).keys())
        self.inter_b_cb["values"] = sorted(self.stanje.get("celice", {}).keys())
        red = ", ".join(f"{ime}:{v}" for ime, v in inici[:6])
        def _atr(k):
            a = k.get("atributi") or {}
            return ",".join(f"{ime}:{v}" for ime, v in sorted(a.items(), key=lambda x: -x[1])[:4]) or "-"
        kar_txt = " | ".join(f"{k['ime']} ({k['titula'] or '?'}, {k['rod']}, {k['poklic']}, starost {k['starost']}, točke: {_atr(k)})" for k in kar[:4])
        for item in self.kar_tree.get_children():
            self.kar_tree.delete(item)
        for k in kar:
            self.kar_tree.insert(
                "",
                "end",
                iid=k["celica"],
                values=(
                    k["ime"],
                    k["titula"] or "-",
                    k["poklic"],
                    k["starost"],
                    k.get("lvl", 0),
                    "".join(k["simboli"])[:6] or "-",
                    _atr(k),
                ),
            )
        self.opis_lbl.configure(
            text=f"celic: {len(celice)}, korakov: {self.stanje.get('steviloKorakov', 0)}, checkpointi: {cp.get('stevilo', 0)} "
                 f"| potezni red: {red}\nkarakterji: {kar_txt}\nzeleno = hrana h, rumeno = znanje z, s = simboli"
        )

    def ustvari(self) -> None:
        w = self.nove_var.get().strip()
        if not w:
            return
        try:
            r = cli_json("simulacija", "ustvari", self.project_root, w, "ustvarjeno iz simulacije")
            self.opis_lbl.configure(text=f"ustvarjene: {', '.join(r['ustvarjene']) or '-'} | preskočene: {', '.join(r['preskocene']) or '-'}")
        except Exception as e:
            self.opis_lbl.configure(text=f"ustvari napaka: {e}")
        self.osvezi()

    def ustvari_avto(self) -> None:
        try:
            r = cli_json("simulacija", "ustvari-avto", self.project_root, "50", "3")
            self.opis_lbl.configure(text=f"avto: ustvarjenih {len(r['ustvarjene'])}, preskočenih {r['preskocene']} | {', '.join(r['ustvarjene'][:10])}")
        except Exception as e:
            self.opis_lbl.configure(text=f"ustvari-avto napaka: {e}")
        self.osvezi()

    def pozri_izbiro(self) -> None:
        a = (self.stanje.get("iniciativa") or [[None, 0]])[0][0]
        b = self.zrtev_var.get().strip()
        if not a or not b or a == b:
            self.opis_lbl.configure(text="pozri: izberi žrtev (prva celica po iniciativi požre izbrano)")
            return
        try:
            r = cli_json("simulacija", "pozri", self.project_root, a, b)
            self.opis_lbl.configure(text=f"poteza: {r['pravilo']}")
        except Exception as e:
            self.opis_lbl.configure(text=f"pozri napaka: {e}")
        self.osvezi()

    def interakcija_izbiro(self) -> None:
        """Interakcija dveh celic: OBE dobijta učinek (poteza v verigi)."""
        a = self.inter_a_var.get().strip()
        b = self.inter_b_var.get().strip()
        u = self.ucinek_var.get().strip() or "z+1"
        if not a or not b or a == b:
            self.opis_lbl.configure(text="interakcija: izberi dve različni celici (A in B)")
            return
        try:
            r = cli_json("simulacija", "interakcija", self.project_root, a, b, u)
            self.opis_lbl.configure(text=f"poteza: {r['pravilo']} (oboje nagrajeni)")
        except Exception as e:
            self.opis_lbl.configure(text=f"interakcija napaka: {e}")
        self.osvezi()

    def vzdevek_izbiro(self) -> None:
        """Celici A damo vzdevek (ime iz zgodovine) - poteza v verigi, vidi se na karakter listu."""
        a = self.inter_a_var.get().strip()
        v = self.vzdevek_var.get().strip()
        if not a or not v:
            self.opis_lbl.configure(text="vzdevek: izberi celico A in vpiši vzdevek")
            return
        try:
            r = cli_json("simulacija", "vzdevek", self.project_root, a, v)
            self.opis_lbl.configure(text=f"poteza: {r['pravilo']} (karakter: ime = vzdevek)")
        except Exception as e:
            self.opis_lbl.configure(text=f"vzdevek napaka: {e}")
        self.osvezi()

    def _kar_klik(self, _e=None) -> None:
        """Klik na karakter listu izbere celico A (za interakcijo/vzdevek)."""
        sel = self.kar_tree.selection()
        if sel:
            self.inter_a_var.set(sel[0])

    def scenarij(self) -> None:
        """Pot skozi svet: n korakov z dogodki; zgodba se izpiše (vse je v verigi)."""
        self._nastavi_stanje("teče")
        try:
            r = cli_json("simulacija", "scenarij", self.project_root, self._seed_var.get(), "12")
        except Exception as e:
            self.opis_lbl.configure(text=f"scenarij napaka: {e}")
            self.osvezi()
            return
        zg = list(r.get("zgodba") or [])
        self.osvezi()
        self.opis_lbl.configure(
            text=f"scenarij '{self._seed_var.get()}': {r.get('koraki')} korakov, {r.get('poteze')} potez, "
                 f"{len(zg)} dogodkov | " + (" | ".join(zg[-3:]) if zg else "brez dogodkov")
        )

    def korak(self) -> None:
        if self.stanje_igre == "končana":
            return
        self._nastavi_stanje("teče")
        dg: list = []
        try:
            r = cli_json("simulacija", "korak", self.project_root, self._seed_var.get())
            dg = list(r.get("dogodki") or [])
        except Exception as e:
            self.opis_lbl.configure(text=f"korak napaka: {e}")
        self.osvezi()
        if dg:
            self.opis_lbl.configure(text="dogodki na polju: " + " | ".join(dg[-3:]))

    def simuliraj10(self) -> None:
        try:
            cli_json("simulacija", "simuliraj", self.project_root, self._seed_var.get(), "10")
        except Exception as e:
            self.opis_lbl.configure(text=f"simuliraj napaka: {e}")
        self.osvezi()

    def _preklapli_auto(self) -> None:
        self._samodejno = not self._samodejno
        self.auto_btn.configure(text="Samodejno: VKLOPLJENO" if self._samodejno else "Samodejno: izklopljeno")
        self._nastavi_stanje("teče" if self._samodejno else "premor")
        if self._samodejno:
            self._auto_korak()

    def _auto_korak(self) -> None:
        if not self._samodejno:
            return
        self.korak()
        self.after(self._auto_interval, self._auto_korak)

    def preveri(self) -> None:
        ok, out = igra_cli(self.project_root, "preveri")
        self.sprejem_lbl.configure(text="SPREJETO - veriga PASS" if ok and "PASS" in out else "zavrnjeno - glej verigo")


class UgankeOkno(tk.Frame):
    """Uganke (quest): igra je pot do cilja; dialog glede na odgovor da nagrado.
    Nagrada je odvisna od osebne identifikacije (znak celice == cilj uganke -> podvojena)."""

    def __init__(self, master, project_root, *args, parent=None) -> None:
        super().__init__(parent if parent is not None else master)
        self.configure(bg=barve_od_mastera(master)["bg"])
        self.project_root = project_root
        self.NASLOV = "Atmavictu · uganke (pot do cilja, dialog da nagrado)"
        self.GEOMETRIJA = "900x640"
        self.uganke: list = []
        top = ttk.Frame(self)
        top.pack(fill="x", padx=8, pady=4)
        ttk.Button(top, text="Osveži", command=self.osvezi).pack(side="left")
        ttk.Button(top, text="Uganke iz canon formul", command=self.iz_canon).pack(side="left", padx=6)
        self.rezultat_lbl = ttk.Label(top, text="")
        self.rezultat_lbl.pack(side="left", padx=10)
        glavni = ttk.Frame(self)
        glavni.pack(fill="both", expand=True, padx=8, pady=4)
        self.seznam = tk.Listbox(glavni, width=34, font=("Consolas", 9))
        self.seznam.pack(side="left", fill="y")
        self.seznam.bind("<Button-1>", lambda _e: self._izberi())
        self._izbrana_id: str | None = None
        desno = ttk.Frame(glavni)
        desno.pack(side="left", fill="both", expand=True, padx=6)
        self.vprasanje_lbl = ttk.Label(desno, text="(izberi uganko)", wraplength=520)
        self.vprasanje_lbl.pack(anchor="w")
        ttk.Label(desno, text="Odgovor:").pack(anchor="w", pady=(8, 0))
        self.odgovor_var = tk.StringVar()
        ttk.Entry(desno, textvariable=self.odgovor_var, width=40).pack(anchor="w")
        ttk.Label(desno, text="Celica (za nagrado glede na znak, opcijsko):").pack(anchor="w", pady=(8, 0))
        self.celica_var = tk.StringVar()
        ttk.Entry(desno, textvariable=self.celica_var, width=40).pack(anchor="w")
        ttk.Button(desno, text="Odgovori", command=self.odgovori).pack(anchor="w", pady=8)
        self.osvezi()

    def osvezi(self) -> None:
        self.seznam.delete(0, "end")
        try:
            r = cli_json("quest", "seznam", self.project_root)
            self.uganke = r.get("uganke", []) + r.get("izCanon", [])
            self.rezultat_lbl.configure(text=f"nagrade doslej: {r.get('nagrade', 0)}, hash seje: {str(r.get('hashSeje', ''))[:12]}")
            for u in self.uganke:
                oznaka = " [odgovorjena]" if u.get("odgovorjena") else ""
                self.seznam.insert("end", f"{u['id']}: {u['vprasanje'][:40]}{oznaka}")
        except Exception as e:
            self.rezultat_lbl.configure(text=f"napaka: {e}")

    def iz_canon(self) -> None:
        try:
            r = cli_json("quest", "iz-canon", self.project_root)
            self.rezultat_lbl.configure(text=f"iz canon: {len(r)} konstantnih formul (odgovori prek quest odgovori)")
        except Exception as e:
            self.rezultat_lbl.configure(text=f"napaka: {e}")
        self.osvezi()

    def _izberi(self) -> None:
        sel = self.seznam.curselection()
        if not sel:
            return
        u = self.uganke[sel[0]]
        self._izbrana_id = u["id"]
        self.vprasanje_lbl.configure(text=f"{u['vprasanje']}  (nagrada: {u['nagrada']}, cilj: {u.get('cilj') or '-'})")

    def odgovori(self) -> None:
        u = next((x for x in self.uganke if x["id"] == self._izbrana_id), None)
        if u is None:
            sel = self.seznam.curselection()
            if not sel:
                return
            u = self.uganke[sel[0]]
            self._izbrana_id = u["id"]
        try:
            r = cli_json("quest", "odgovori", self.project_root, u["id"], self.odgovor_var.get(), self.celica_var.get())
            sporocilo = ("PRAVILNO - " if r.get("pravilno") else "NAPACNO - ") + str(r.get("sporocilo"))
        except Exception as e:
            sporocilo = f"napaka: {e}"
        self.osvezi()
        self.rezultat_lbl.configure(text=sporocilo)


MAPA_BESEDILO = """Mapa aplikacije - kaj počne Atmavictu in kako (vse lokalno, brez strežnika, strošek 0)

ZAGON (edina datoteka za dvoklik)
  atma-app.cmd  -> odpre PYTHON kontrolno okno (atma-gui.py); brez njega ni zagona
  atma-gui.py   -> kontrolno okno: VSI gumbi odprejo python (tkinter) okna (exe/HTML vmesnik je legacy, ni več gumba)

GUMBI KONTROLNEGA OKNA (kaj kateri zares naredi)
  Struktura (python okno) -> veriga (verify), manifest, register, canon, besede, celice, igra, iskanje po vseh virih
  Vnos kode (python okno) -> IZVEDE prilepljeno kodo LOKALNO (python/bash, 30 s, brez omrežja; txt samo preveri)
                             in/ali ZAJAME tekst/kodo v manifest (capture). Izhod se lahko shrani v manifest.
  Povezave (python okno)  -> kaj je na git/GitHubu: branch, remote, zadnji commiti, status, odprti PR-ji (gh),
                             + lokalno drevo in veriga. Lokalni del deluje brez omrežja.
  Mapa (python okno)      -> ta razlaga
  Drevo (python okno)     -> projekt kot drevo; klik na datoteko prebere vsebino (varno, znotraj projekta)
  Oblak (python okno)     -> oblak ključnih besed iz canon; klik na besedo filtrira celice,
                             dvojni klik na celico odpre okno celice
  Slovar (python okno)    -> vsaka beseda = svoja celica z značajnim listom (kaj beseda implicira:
                             zadetki, sovpadljive besede, znak, povezane canon celice); "Shrani kot celico"
                             zapiše slovar/<beseda>.md prek CLI (zavarovana pot); dvojni klik na shranjeno
                             besedo odpre njeno lastno okno (BesedaOkno)
  Simulacija (python okno)-> žive celice: vsaka beseda ima shrambo (slovar/<beseda>.md) in stanje h/z/s;
                             korak = poteza v verigi z logično uro (tick:n); h pada, z raste če site,
                             prag znanja (5) -> simbol + nadgradnja shrambe (sha256 v verigi)
  Bojišče (python okno)   -> 2D mreža na Canvasu (brez GPU): žetoni so celice (osnova + meta-celice);
                             klik žeton = izberi, klik prazno polje = premik, premik se zapiše kot
                             hash-vezana poteza "premik: X na (v,s)" v igra.jsonl; razdalja Chebyshev
  Kronika (python okno)   -> register + igra.jsonl v berljivih vrsticah (samo branje), s filtrom
  Igra (python okno)      -> gojišče (ward), ki se gradi od znotraj: poteza "nova celica: X"
                             igro razširi (nova celica se pojavi med celicami, zapisano v verigi);
                             poteza "urok: ime | učinek" naredi GUMB s funkcijo (klik = klic uroka,
                             učinek npr. "energija +2" se sešteje v resurse); zapis/simuliraj/preveri;
                             PREVERI = sprejem (PASS = sprejeto); vsaka poteza hash-vezana v igra.jsonl
  Preveri verigo          -> node atmaCli.js verify (veriga + pečat OSNOVE); brez manifesta = projekt še ni začet
  Osveži podatke         -> bistvo projekta (manifest, register, canon) v vrstici stanja
  Izberi projekt…        -> izbereš projektno mapo; veriga se preveri takoj
  Odpri mapo / Odpri register -> projektna mapa / REGISTER-PREVERJANJ.jsonl v Raziskovalcu

TOK PODATKOV (kar python okna zares počnejo)
  vnos (koda/tekst) -> capture -> incoming/<id>.txt + vhodni tekst v book.workbench.json
  materializiraj <poglavje> -> vstavitve iz manifesta se zapišejo kot knjiga/<pot>.md (datoteka!)
  formula <celica> [ime=vrednost] -> varni eval ```math formule (brez eval/Function, samo + - * / % ^ ( ))
  igra met <NdK> <seed> -> determinističen met kocke (seed -> SHA256 -> PRNG), zapisan v verigo
  vnos + "Izvedi lokalno" -> proces lokalno (python: sys.executable -c, bash: bash -c; 30 s; brez omrežja;
                             teče v projektni mapi); izhod po izbiri prek capture nazaj v manifest
  igra poteza        -> igra.jsonl (hash-vezana vrstica: previousHash + sha256)
  odlomki/vstavitve/poglavja -> samo še v exe UI (delovna miza), NE v python oknih

VERIGE (vse hash-vezano, preverljivo z verify)
  REGISTER-PREVERJANJ.jsonl - dogodki VBL (append-only)
  igra.jsonl                 - poteze igre
  LICENSE-MANIFEST          - pečati (SHA-256) licenc; verify preveri verigo + pečat OSNOVE

PRAVILA
  canon/ je samo za branje; celica = ena canon datoteka (naslov, opis, formula, ključne besede, vsebina)
  branje datotek je varno: pot ostane znotraj projekta; binarne/>1 MB samo označene, ne izpisane
  igra: poteza mora vsebovati celici pogoj+posledica (pravilo OSNOVE); dokaz mora kazati na obstoječ hash
  notarsko pravilo: kar verify vidi, je resnica (A(s) <=> s ∈ V, glej docs/ARCHITECTURE.md); UI piše projektne
  podatke SAMO prek TS CLI (izjeme: atma-nastavitve.json, atma-gui.err.log); "Izvedi lokalno" (python) je
  AST-omejeno (brez import/open/eval/exec), bash pa teče z opozorilom
  ob napaki se izjema zapiše v pano okna - okno ne pade; ob zagonu prek pythonw se izjema zapiše v atma-gui.err.log
  verify na projektu BREZ LICENSE-MANIFEST javi FAIL (pečat OSNOVE manjka) - to je pričakovano, ne napaka projekta

KAKO UPORABLJATI (korak za korakom)
  1. Dvoklik na atma-app.cmd -> odpre se to python kontrolno okno (edina datoteka, ki jo rabiš).
  2. Klikni "Preveri verigo" -> vidiš, ali je projekt začet in veriga cela (PASS) ali ne.
  3. "Struktura" -> mreža projekta: veriga, register, canon, besede, celice, igra, iskanje.
  4. "Vnos kode" -> prilepiš tekst/kodo; "Izvedi lokalno" jo zažene v tej mapi (python/bash, 30 s, brez omrežja),
     "Knjiži v manifest" pa jo zajame v incoming/ + manifest (po izbiri tudi izhod izvedbe).
  5. "Povezave" -> vidiš, kaj izdelujeva na GitHubu: branch, remote, zadnji commiti, odprti PR-ji (prek gh),
     poleg tega lokalno stanje verige in projekta.
  6. "Drevo" -> klikni na katerokoli datoteko projekta -> prebereš vsebino (varno, znotraj projekta).
  7. "Oblak" -> klikni besedo -> vidiš, katere celice jo vsebujejo; dvojni klik odpre celico.
     Desno je GRAF POVEZAV: vozlišča = shranjene besede (slovar), robovi = eksplicitne povezave
     (slovar-povezi); klik na vozlišču odpre BesedaOkno in filtrira celice.
  8. "Igra" -> sestavi potezo iz celic (pogoj+posledica), klik "Zapiši potezo" -> hash-vezano v igra.jsonl;
     poteza "nova celica: X" igro razširi od znotraj; "Preveri verigo (sprejmi)" = sprejem poteze (PASS);
     v igri je tudi met kocke (npr. 4d6 s semenom) - determinističen in zapisan v verigo.
  9. "Bojišče" -> klikni žeton (celico), nato prazno polje: premik se zapiše kot poteza v verigo.
  10. "Kronika" -> berljiv dnevnik dogodkov (register + igra), s filtrom; "Izvozi zgodbo v poglavje"
     (kronika-izvoz <root> <poglavje.md>) zapiše verigo v manifest + materializira poglavje (npr. knjiga/kronika.md).
  11. "Slovar" -> vpišeš besedo -> značajni list (implikacije, znak, lastnosti, povezane celice);
     "Shrani kot celico" ustvari slovar/<beseda>.md; dvojni klik na shranjeno besedo odpre njeno okno.
     Povezave med besedami: CLI slovar-povezi <root> <beseda> <b1,b2,...> (dvosmerne); v BesedaOkno so
     "povezane besede" klikabilni gumbi, ki odprejo okno druge besede.
  12. "Simulacija" -> Korak/Simuliraj/Samodejno: celice živijo (hrana pada, znanje raste), prag znanja
     da simbol in nadgradnjo; vsak korak je poteza v verigi (preverljivo z "Preveri verigo").
     Interakcija: izberi celici A in B + učinek (npr. z+1) -> OBE celici dobijta nagrado (poteza v verigi);
     Vzdevek: celici A daš ime iz zgodovine (karakter list: ime = vzdevek). Atributi celic spreminjajo
     pravila (konstitucija dvigne hMax, inteligenca zniža prag znanja, karizma daje bonus nagradam, ...).
     Dogodki na polju: ob koraku se lahko zgodi zlata kaplja (h+3), del stekla (steklo+1) ali uganka
     na polju (quest 'polje-v-s-tN') - vsak dogodek je poteza v verigi; CLI: simulacija scenarij <root> <seed> <n>
     vrne celotno zgodbo poti skozi svet.
     Desno je KARAKTER LIST (ime/vzdevek, titula, rod, poklic, starost, lvl, simboli, atributi) - klik na vrstico
     izbere celico A za interakcijo/vzdevek; gumb Scenarij požene pot skozi svet in izpiše zgodbo dogodkov.
     SENCE: celica s steklom>=3 ali negativnim z vsak korak sesa h sosednjim v vidnem polju (poteza 'senca: A -> B').
  13. "Nastavitve" -> tema, pisava, globina drevesa, samodejna preverba, privzeti projekt + NASTAVITVE IGRE
     (projekt: nastavitve.json): prag znanja, vidno polje, verjetnost dogodka, hMax, max celic, checkpoint,
     interval samodejnega koraka, velikost polja. CLI: nastavitve <root> [kljuc=vrednost ...].

ZAKAJ TA APLIKACIJA
  - VSE LOKALNO: brez strežnika, brez brskalnika, brez omrežja, strošek 0.
  - Vse je PREVERLJIVO: veriga dogodkov in poteze so hash-vezane (sha256); "Preveri verigo" preveri vse.
  - Znanje je v celicah (canon/): vsaka celica ima naslov, opis, formulo in ključne besede.
  - Igra (gojišče) gradi logiko korak za korakom: vsaka poteza je zapisana in jo lahko preveri kdorkoli.
  - Ničesar se ne izgubi tiho: vsaka napaka se zapiše (pano okna, register), nič ni molče prepisano.
"""


class MapaOkno(tk.Frame):
    """Mapa aplikacije: kaj je kaj, kam gre kaj, katera pravila veljajo (statična razlaga)."""

    def __init__(self, master, project_root, *args, parent=None) -> None:
        super().__init__(parent if parent is not None else master)
        self.configure(bg=barve_od_mastera(master)["bg"])
        self.NASLOV = "Atmavictu · mapa aplikacije"
        self.GEOMETRIJA = "900x640"
        txt = tk.Text(self, wrap="word", font=("Consolas", 10))
        txt.pack(fill="both", expand=True, padx=8, pady=8)
        txt.insert("end", MAPA_BESEDILO)
        txt.configure(state="disabled")


class AtmaGui(tk.Tk):
    def __init__(self, project_root: str) -> None:
        super().__init__()
        self.nastavitve = nalozi_nastavitve()
        if self.nastavitve.get("projekt"):
            project_root = self.nastavitve["projekt"]
        self.title("Atmavictu - lokalna aplikacija (igralni slog)")
        self.barve = nastavi_slog(self.nastavitve.get("tema", "temna"))
        self.project_root = project_root
        self.configure(bg=self.barve["bg"])
        pisava = int(self.nastavitve.get("pisava", 10))

        tk.Label(self, text="Atmavictu - lokalna aplikacija", font=("TkDefaultFont", 15, "bold"), bg=self.barve["bg"], fg=self.barve["accent"]).pack(pady=(10, 2))
        tk.Label(self, text=f"projekt: {project_root}", wraplength=560, bg=self.barve["bg"], fg=self.barve["muted"]).pack(pady=2)

        glavni = ttk.Frame(self)
        glavni.pack(fill="both", expand=True, padx=8, pady=6)
        bar = ttk.Frame(glavni)
        bar.pack(side="left", fill="y", padx=(0, 8))
        gumb(bar, "Struktura (python okno)", self.on_structure, "struktura").pack(fill="x", pady=2)
        gumb(bar, "Vnos kode (python okno)", self.on_vnos, "vnos").pack(fill="x", pady=2)
        gumb(bar, "Mapa (python okno)", self.on_mapa, "mapa").pack(fill="x", pady=2)
        gumb(bar, "Preveri verigo", self.on_verify, "veriga").pack(fill="x", pady=2)
        gumb(bar, "Osveži podatke", self.on_refresh, "osvezi").pack(fill="x", pady=2)
        gumb(bar, "Izberi projekt…", self.on_pick, "izberi").pack(fill="x", pady=2)
        gumb(bar, "Odpri mapo", self.on_open_dir, "izberi").pack(fill="x", pady=2)
        gumb(bar, "Odpri register", self.on_open_register, "izberi").pack(fill="x", pady=2)
        gumb(bar, "Povezave - git + GitHub (python okno)", self.on_povezave, "oblak").pack(fill="x", pady=2)
        gumb(bar, "Igra - gojišče (python okno)", self.on_igra, "igra").pack(fill="x", pady=2)
        gumb(bar, "Bojišče - mreža (python okno)", self.on_bojisce, "igra").pack(fill="x", pady=2)
        gumb(bar, "Kronika (python okno)", self.on_kronika, "veriga").pack(fill="x", pady=2)
        gumb(bar, "Drevo (python okno)", self.on_drevo, "drevo").pack(fill="x", pady=2)
        gumb(bar, "Oblak (python okno)", self.on_oblak, "oblak").pack(fill="x", pady=2)
        gumb(bar, "Slovar - beseda kot celica (python okno)", self.on_slovar, "oblak").pack(fill="x", pady=2)
        gumb(bar, "Simulacija - žive celice (python okno)", self.on_simulacija, "igra").pack(fill="x", pady=2)
        gumb(bar, "Uganke - pot do cilja (python okno)", self.on_uganke, "veriga").pack(fill="x", pady=2)
        gumb(bar, "Nastavitve", self.on_nastavitve, "nastavitve").pack(fill="x", pady=2)

        desno = ttk.Frame(glavni)
        desno.pack(side="left", fill="both", expand=True)
        self._odprta: dict = {}
        self.notebook = ttk.Notebook(desno)
        if self.nastavitve.get("nacinOdpiranja", "okno") == "zavihek":
            self.notebook.pack(fill="both", expand=True, pady=4)
        self.stats = tk.Text(desno, height=8, width=76, state="disabled", bg=self.barve["panel"], fg=self.barve["fg"], font=("Consolas", pisava))
        self.stats.pack(pady=4, fill="x")
        self.status = tk.Text(desno, height=10, width=76, state="disabled", bg=self.barve["bg"], fg=self.barve["fg"], font=("Consolas", pisava))
        self.status.pack(pady=4, fill="both", expand=True)

        self.log("Pripravljen.")
        errlog = os.path.join(APP_DIR, "atma-gui.err.log")
        if os.path.exists(errlog) and os.path.getsize(errlog) > 0:
            try:
                with open(errlog, encoding="utf-8") as f:
                    zadnje = f.read().strip().splitlines()[-3:]
                self.log("POZOR: obstaja atma-gui.err.log (zadnje izjeme ob zagonu prek pythonw):\n  " + "\n  ".join(zadnje))
            except Exception:
                pass
        if self.nastavitve.get("samodejnoPreveri", True):
            self.on_verify()
        self.on_refresh()

    def _odpri(self, ime: str, razred, *args):
        """Odpre orodje glede na nastavitve: 'okno' = ločen Toplevel, 'zavihek' = zavihtek v Notebooku.
        V obeh načinih enkratno na orodje (ponovni klik samo aktivira)."""
        if ime in self._odprta:
            w = self._odprta[ime]
            try:
                if isinstance(w.master, tk.Toplevel):
                    w.master.deiconify()
                    w.master.lift()
                else:
                    self.notebook.select(w.master)
            except tk.TclError:
                pass
            return w
        if self.nastavitve.get("nacinOdpiranja", "okno") == "zavihek":
            page = ttk.Frame(self.notebook)
            self.notebook.add(page, text=ime)
            self.notebook.pack(fill="both", expand=True, pady=4)
            w = razred(self, self.project_root, *args, parent=page)
            w.pack(fill="both", expand=True)
            self.notebook.select(page)
        else:
            tl = tk.Toplevel(self)
            w = razred(self, self.project_root, *args, parent=tl)
            w.pack(fill="both", expand=True)
            tl.title(getattr(w, "NASLOV", ime))
            tl.geometry(getattr(w, "GEOMETRIJA", "1000x700"))
        self._odprta[ime] = w
        return w

    def _gui_log(self, line: str) -> None:
        """log iz katerekoli niti varno preusmeri v glavno nit (tkinter ni niten)."""
        self.after(0, self.log, line)

    def _launch_exe(self, args=()):
        """LEGACY: exe pot ni več v glavnem gumbu (python okna so privzeti UI)."""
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

    def on_mapa(self) -> None:
        self._odpri("MapaOkno", MapaOkno)
        self.log("Odprto PYTHON okno MAPA - kaj aplikacija počne, mapirano in razloženo na enem mestu. Brez strežnika, strošek 0.")

    def on_povezave(self) -> None:
        self._odpri("PovezaveOkno", PovezaveOkno)
        self.log("Odprto PYTHON okno POVEZAVE - kaj je na git/GitHubu (branch, remote, commiti, odprti PR-ji prek gh) in kakšna je lokalna veriga. Lokalni del brez omrežja, strošek 0.")

    def on_vnos(self) -> None:
        self._odpri("VnosKodeOkno", VnosKodeOkno)
        self.log("Odprto PYTHON okno VNOS KODE - prilepiš kodo ali tekst, knjiži se v manifest prek TS jedra (capture). Brez strežnika, strošek 0.")

    def on_igra(self) -> None:
        self._odpri("IgraOkno", IgraOkno)
        self.log("Odprto PYTHON okno IGRA (gojišče: ward, ai stem cells) - tkinter, brez exe, brez HTML, brez strežnika. Celice logike iz LICENSE-OSNOVA.md sestavljaš v poteze; vsaka poteza gre prek TS jedra hash-vezano v igra.jsonl. Strošek 0.")

    def on_slovar(self) -> None:
        self._odpri("SlovarOkno", SlovarOkno)
        self.log("Odprto PYTHON okno SLOVAR - vsaka beseda ima svojo celico (značajni list: kaj implicira, sovpadljive besede, povezane celice); shranjeno prek CLI v slovar/<beseda>.md. Brez strežnika, strošek 0.")

    def on_uganke(self) -> None:
        self._odpri("UgankeOkno", UgankeOkno)
        self.log("Odprto okno UGANKE - pot do cilja: dialog vpraša, pravilen odgovor da nagrado (poteza v verigi); nagrada podvojena, če znak celice ustreza cilju. Brez strežnika, strošek 0.")

    def on_simulacija(self) -> None:
        self._odpri("SimulacijaOkno", SimulacijaOkno)
        self.log("Odprto PYTHON okno SIMULACIJA - celice (besede) pridobivajo znanje korak za korakom; vsak korak je hash-vezana poteza z logično uro (tick:n), prag znanja da simbol in nadgradnjo shrambe (slovar/<beseda>.md). Veriga = zgodovina, preverljivo. Brez strežnika, strošek 0.")

    def on_bojisce(self) -> None:
        self._odpri("BojisceOkno", BojisceOkno)
        self.log("Odprto PYTHON okno BOJIŠČE - 2D mreža na Canvasu; žetoni so celice, premik žetona se zapiše kot hash-vezana poteza v igra.jsonl. Brez strežnika, strošek 0.")

    def on_kronika(self) -> None:
        self._odpri("KronikaOkno", KronikaOkno)
        self.log("Odprto PYTHON okno KRONIKA - register + igra.jsonl v berljivih vrsticah (samo branje). Brez strežnika, strošek 0.")

    def on_structure(self) -> None:
        self._odpri("StrukturaOkno", StrukturaOkno)
        self.log("Odprto PYTHON okno STRUKTURA - veriga, register, canon, besede, celice, igra, iskanje na enem mestu. Vse lokalno, brez strežnika, strošek 0.")

    def on_drevo(self) -> None:
        self._odpri("DrevoOkno", DrevoOkno)
        self.log("Odprto PYTHON okno DREVO - projekt kot drevo (kot na GitHubu), klik na datoteko prebere vsebino. Brez strežnika, strošek 0.")

    def on_oblak(self) -> None:
        self._odpri("OblakOkno", OblakOkno)
        self.log("Odprto PYTHON okno OBLAK - oblak ključnih besed iz celic znanja; klik na besedo filtrira celice, dvojni klik na celico odpre njeno okno. Brez strežnika, strošek 0.")

    def on_nastavitve(self) -> None:
        self._odpri("NastavitveOkno", NastavitveOkno)
        self.log("Odprto okno NASTAVITVE - tema, pisava, globina drevesa, samodejna preverba, privzeti projekt. Shranjeno lokalno (atma-nastavitve.json), nikoli v git.")


class NastavitveOkno(tk.Frame):
    """Nastavitve aplikacije: tema, velikost pisave, globina drevesa, samodejna preverba, privzeti projekt."""

    def __init__(self, master, project_root, *args, parent=None) -> None:
        super().__init__(parent if parent is not None else master)
        self.configure(bg=barve_od_mastera(master)["bg"])
        self.master_gui = master
        self.project_root = project_root
        self.n = dict(master.nastavitve)
        self.NASLOV = "Atmavictu · nastavitve"
        self.GEOMETRIJA = "560x640"
        self.configure(bg=master.barve["bg"])

        okvir = ttk.LabelFrame(self, text="Nastavitve (shranijo se lokalno v atma-nastavitve.json)")
        okvir.pack(fill="both", expand=True, padx=10, pady=10)

        ttk.Label(okvir, text="Tema:").grid(row=0, column=0, sticky="w", padx=6, pady=6)
        self.tema_var = tk.StringVar(value=self.n.get("tema", "temna"))
        ttk.Radiobutton(okvir, text="temna (igralna)", variable=self.tema_var, value="temna").grid(row=0, column=1, sticky="w")
        ttk.Radiobutton(okvir, text="svetla", variable=self.tema_var, value="svetla").grid(row=0, column=2, sticky="w")

        ttk.Label(okvir, text="Velikost pisave:").grid(row=1, column=0, sticky="w", padx=6, pady=6)
        self.pisava_var = tk.IntVar(value=int(self.n.get("pisava", 10)))
        ttk.Spinbox(okvir, from_=8, to=18, textvariable=self.pisava_var, width=6).grid(row=1, column=1, sticky="w")

        ttk.Label(okvir, text="Globina drevesa:").grid(row=2, column=0, sticky="w", padx=6, pady=6)
        self.globina_var = tk.IntVar(value=int(self.n.get("globinaDrevesa", 12)))
        ttk.Spinbox(okvir, from_=4, to=20, textvariable=self.globina_var, width=6).grid(row=2, column=1, sticky="w")

        self.auto_var = tk.BooleanVar(value=bool(self.n.get("samodejnoPreveri", True)))
        ttk.Checkbutton(okvir, text="samodejno preveri verigo ob zagonu", variable=self.auto_var).grid(row=3, column=0, columnspan=3, sticky="w", padx=6, pady=6)

        ttk.Label(okvir, text="Privzeti projekt:").grid(row=4, column=0, sticky="w", padx=6, pady=6)
        self.projekt_var = tk.StringVar(value=self.n.get("projekt") or project_root)
        ttk.Entry(okvir, textvariable=self.projekt_var, width=44).grid(row=4, column=1, columnspan=2, sticky="w", padx=2)
        ttk.Button(okvir, text="Izberi…", command=self._izberi_projekt).grid(row=4, column=3, padx=4)

        ttk.Label(okvir, text="Način odpiranja oken:").grid(row=6, column=0, sticky="w", padx=6, pady=6)
        self.nacin_var = tk.StringVar(value=self.n.get("nacinOdpiranja", "okno"))
        ttk.Radiobutton(okvir, text="ločeno okno (vsakič)", variable=self.nacin_var, value="okno").grid(row=6, column=1, sticky="w")
        ttk.Radiobutton(okvir, text="zavihek v glavnem oknu", variable=self.nacin_var, value="zavihek").grid(row=6, column=2, sticky="w")

        ttk.Button(okvir, text="Shrani nastavitve", command=self.shrani).grid(row=5, column=0, columnspan=2, sticky="w", padx=6, pady=10)
        self.sporocilo = ttk.Label(okvir, text="")
        self.sporocilo.grid(row=5, column=2, columnspan=2, sticky="w", padx=6)

        # nastavitve IGRE na projektu (nastavitve.json v project_root) - berejo se ob vsakem koraku
        igrisce = ttk.LabelFrame(self, text="Nastavitve igre (projekt: nastavitve.json)")
        igrisce.pack(fill="x", padx=10, pady=10)
        self.igre_n: dict = {}
        try:
            self.igre_n = cli_json("nastavitve", project_root)
        except Exception:
            self.igre_n = {}
        self.igre_vars: dict = {}
        igrisce_kljuci = [
            ("pragZnanja", "prag znanja (z za simbol)"),
            ("vidnoPolje", "vidno polje (Chebyshev)"),
            ("dogodekVerjetnost", "verjetnost dogodka (0..1)"),
            ("hMax", "H_MAX (hrana)"),
            ("maxCelic", "max celic (rojevanje)"),
            ("checkpointK", "checkpoint vsakih K korakov"),
            ("autoIntervalMs", "samodejni korak (ms)"),
            ("vrstic", "vrstic polja"),
            ("stolpcev", "stolpcev polja"),
        ]
        for i, (kljuc, opis) in enumerate(igrisce_kljuci):
            ttk.Label(igrisce, text=opis + ":").grid(row=i, column=0, sticky="w", padx=6, pady=2)
            v = tk.StringVar(value=str(self.igre_n.get(kljuc, "")))
            ttk.Entry(igrisce, textvariable=v, width=10).grid(row=i, column=1, sticky="w", padx=2)
            self.igre_vars[kljuc] = v
        ttk.Button(igrisce, text="Shrani nastavitve igre", command=self.shrani_igre).grid(row=len(igrisce_kljuci), column=0, columnspan=2, sticky="w", padx=6, pady=6)
        self.sporocilo_igre = ttk.Label(igrisce, text="")
        self.sporocilo_igre.grid(row=len(igrisce_kljuci), column=2, sticky="w", padx=6)

    def shrani_igre(self) -> None:
        pari = []
        for kljuc, v in self.igre_vars.items():
            txt = v.get().strip()
            if txt:
                pari.append(f"{kljuc}={txt}")
        try:
            if pari:
                self.igre_n = cli_json("nastavitve", self.project_root, *pari)
            self.sporocilo_igre.configure(text="Shranjeno v nastavitve.json.")
        except Exception as e:
            self.sporocilo_igre.configure(text=f"NAPAKA: {e}")

    def _izberi_projekt(self) -> None:
        izbrano = filedialog.askdirectory(initialdir=self.projekt_var.get() or APP_DIR, title="Izberi privzeti projekt")
        if izbrano:
            self.projekt_var.set(izbrano)

    def shrani(self) -> None:
        self.n["tema"] = self.tema_var.get()
        self.n["pisava"] = int(self.pisava_var.get())
        self.n["globinaDrevesa"] = int(self.globina_var.get())
        self.n["samodejnoPreveri"] = bool(self.auto_var.get())
        self.n["nacinOdpiranja"] = self.nacin_var.get()
        self.n["projekt"] = self.projekt_var.get().strip() or None
        try:
            self.n = validiraj_nastavitve(self.n)
            shrani_nastavitve(self.n)
        except Exception as e:
            self.sporocilo.configure(text=f"NAPAKA: {e}")
            return
        self.master_gui.nastavitve = dict(self.n)
        self.master_gui.barve = nastavi_slog(self.n["tema"])
        self.master_gui.configure(bg=self.master_gui.barve["bg"])
        self.configure(bg=self.master_gui.barve["bg"])
        self.master_gui.log(f"Nastavitve shranjene: tema={self.n['tema']}, pisava={self.n['pisava']}, globina={self.n['globinaDrevesa']}, samodejna preverba={self.n['samodejnoPreveri']}, projekt={self.n['projekt']}")
        self.sporocilo.configure(text="Shranjeno.")


def main() -> None:
    # pythonw nima konzole: vsaka neujeta izjema se zapiše v atma-gui.err.log (lokalno, nikoli v git)
    def _excepthook(t, v, tb):
        with open(os.path.join(APP_DIR, "atma-gui.err.log"), "a", encoding="utf-8") as f:
            f.write("".join(traceback.format_exception(t, v, tb)) + "\n")
        sys.__excepthook__(t, v, tb)
    sys.excepthook = _excepthook
    # Privzeti projekt je mapa aplikacije (kjer je ta skripta), ne trenutna mapa procesa:
    # bližnjica brez nastavljene "Start in" sicer teče iz C:\WINDOWS\System32.
    root = sys.argv[1] if len(sys.argv) > 1 else APP_DIR
    AtmaGui(os.path.abspath(root)).mainloop()


if __name__ == "__main__":
    main()
