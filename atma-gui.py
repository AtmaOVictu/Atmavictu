#!/usr/bin/env python3
# Atmavictu - vstopno in kontrolno okno (python tkinter). Edina datoteka za zagon je atma-app.cmd.
# Vse logika ostane v TypeScript jedru (node build/src); to okno samo preverja, zaganja in odpira.
import json
import os
import subprocess
import sys
import tkinter as tk
import webbrowser
from tkinter import filedialog, messagebox, ttk

APP_DIR = os.path.dirname(os.path.abspath(__file__))
CLI = os.path.join(APP_DIR, "build", "src", "atmaCli.js")
SERVER = os.path.join(APP_DIR, "build", "src", "workbenchApiServer.js")
EXE = os.path.join(APP_DIR, "src-tauri", "target", "release", "atmavictu.exe")
PORT = 4173
URL = f"http://127.0.0.1:{PORT}/"


def run_verify(project_root: str) -> tuple[bool, str]:
    """Preveri verigo projekta prek TS jedra. Vrne (ok, izpis)."""
    if not os.path.exists(CLI):
        return False, "manjka build - najprej: npm install && npm test"
    proc = subprocess.run(
        ["node", CLI, "verify", project_root],
        capture_output=True, text=True, cwd=APP_DIR,
    )
    out = (proc.stdout + proc.stderr).strip()
    return ("VERIFY: PASS" in out), out


def start_api(project_root: str) -> subprocess.Popen | None:
    """Zazeni lokalni API strežnik (127.0.0.1). Vrne proces ali None."""
    if not os.path.exists(SERVER):
        return None
    extra = os.path.join(APP_DIR, "canon")
    args = ["node", SERVER, project_root, str(PORT)]
    if os.path.isdir(extra):
        args.append(extra)
    return subprocess.Popen(args, cwd=APP_DIR, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


class AtmaGui(tk.Tk):
    def __init__(self, project_root: str) -> None:
        super().__init__()
        self.title("Atmavictu")
        self.project_root = project_root
        self.api_proc: subprocess.Popen | None = None

        tk.Label(self, text="Atmavictu - lokalna aplikacija", font=("TkDefaultFont", 14, "bold")).pack(pady=(10, 2))
        tk.Label(self, text=f"projekt: {project_root}", wraplength=520).pack(pady=2)

        bar = ttk.Frame(self)
        bar.pack(pady=8)
        ttk.Button(bar, text="Preveri verigo", command=self.on_verify).grid(row=0, column=0, padx=4)
        ttk.Button(bar, text="Zaženi aplikacijo", command=self.on_start).grid(row=0, column=1, padx=4)
        ttk.Button(bar, text="Izberi projekt…", command=self.on_pick).grid(row=0, column=2, padx=4)
        ttk.Button(bar, text="Odpri mapo", command=self.on_open_dir).grid(row=0, column=3, padx=4)

        self.status = tk.Text(self, height=14, width=72, state="disabled")
        self.status.pack(padx=10, pady=6, fill="both", expand=True)
        self.log("Pripravljen. Veriga se preveri ob zagonu aplikacije.")

        ok, out = run_verify(self.project_root)
        self.log(("VERIGA OK: " if ok else "POZOR: ") + (out.splitlines()[-1] if out else ""))
        if not ok:
            self.log(out)

    def log(self, line: str) -> None:
        self.status.configure(state="normal")
        self.status.insert("end", line + "\n")
        self.status.see("end")
        self.status.configure(state="disabled")

    def on_verify(self) -> None:
        ok, out = run_verify(self.project_root)
        self.log(("Veriga je preverjena: vse je v redu." if ok else "POZOR: preverba ni uspela.") )
        if not ok:
            self.log(out)

    def on_pick(self) -> None:
        chosen = filedialog.askdirectory(initialdir=self.project_root, title="Izberi mapo projekta")
        if chosen:
            self.project_root = chosen
            self.log(f"projekt: {chosen}")

    def on_open_dir(self) -> None:
        os.startfile(self.project_root)  # type: ignore[attr-defined]

    def on_start(self) -> None:
        if self.api_proc is None:
            self.api_proc = start_api(self.project_root)
            self.log(f"API teče na {URL}" if self.api_proc else "API ni uspelo zagnati (manjka build?).")
        if os.path.exists(EXE):
            subprocess.Popen([EXE], cwd=APP_DIR)
            self.log("Namizna aplikacija (exe) zagnana.")
        else:
            webbrowser.open(URL)
            self.log(f"Odprt brskalnik: {URL}")


def main() -> None:
    root = sys.argv[1] if len(sys.argv) > 1 else os.getcwd()
    app = AtmaGui(os.path.abspath(root))
    app.mainloop()


if __name__ == "__main__":
    main()
