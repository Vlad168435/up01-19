import os
import tkinter as tk
from tkinter import messagebox, ttk

from contract_calculator import clear_calculations, register_request
from history_store import load_history
from qr_transfer import transfer_to_phone

TITLE = "Эксплуатация зданий «Договор»"


class MainWindow(tk.Tk):
    def __init__(self):
        super().__init__()
        self.title("Договор")
        self.minsize(570, 560)
        width, height = 760, 652
        x = max(0, (self.winfo_screenwidth() - width) // 2)
        y = max(0, (self.winfo_screenheight() - height) // 2)
        self.geometry(f"{width}x{height}+{x}+{y}")
        self.result = tk.StringVar()
        style = ttk.Style(self)
        style.configure("Form.TEntry", padding=(7, 5))
        style.configure("Main.TButton", padding=(14, 6))
        form = ttk.Frame(self, padding=(24, 21))
        form.pack(fill="both", expand=True)
        form.columnconfigure(1, weight=1)
        ttk.Label(form, text=TITLE, font=("Segoe UI", 19)).grid(
            row=0, column=0, columnspan=3, sticky="w", pady=(0, 20)
        )
        self.building = tk.StringVar()
        self.area = tk.StringVar()
        self.package = tk.StringVar()
        fields = [
            ("Здание", self.building),
            ("Площадь", self.area),
            ("Пакет", self.package),
        ]
        self.employee = tk.StringVar()
        fields.append(("Сотрудник", self.employee))
        for row, (label, variable) in enumerate(fields, start=1):
            ttk.Label(form, text=label).grid(row=row, column=0, sticky="w", padx=(0, 15))
            entry = ttk.Entry(form, textvariable=variable, style="Form.TEntry")
            entry.grid(row=row, column=1, sticky="ew", pady=4)
            if row <= 3:
                variable.trace_add("write", self.clear_result)
            if row == 1:
                entry.focus_set()

        ttk.Label(form, text="м²").grid(row=2, column=2, sticky="w", padx=(8, 0))
        ttk.Label(form, text="Пакеты: базовый или полный").grid(
            row=5, column=1, sticky="w", pady=(1, 7)
        )
        buttons = ttk.Frame(form)
        buttons.grid(row=6, column=0, columnspan=3, sticky="w", pady=(7, 0))
        self.calculate_button = ttk.Button(
            buttons, text="Рассчитать", command=self.calculate, style="Main.TButton"
        )
        self.calculate_button.pack(side="left")
        self.clear_button = ttk.Button(
            buttons, text="Очистить", command=self.clear_history, style="Main.TButton"
        )
        self.clear_button.pack(side="left", padx=(8, 0))
        ttk.Button(buttons, text="Передать на телефон", command=self.transfer,
                   style="Main.TButton").pack(side="left", padx=(8, 0))
        self.bind("<Return>", self.calculate)
        ttk.Label(form, textvariable=self.result, font=("Segoe UI", 13)).grid(
            row=7, column=0, columnspan=3, sticky="w", pady=(13, 5)
        )
        self.journal_error = tk.StringVar()
        ttk.Label(form, textvariable=self.journal_error, foreground="#9d2424").grid(
            row=8, column=0, columnspan=3, sticky="w"
        )
        self.entries = []
        self.history_status = tk.StringVar()
        history_frame = ttk.LabelFrame(form, text="История запросов", padding=8)
        history_frame.grid(row=9, column=0, columnspan=3, sticky="nsew", pady=(12, 0))
        form.rowconfigure(9, weight=1)
        history_frame.columnconfigure(0, weight=1)
        history_frame.rowconfigure(0, weight=1)
        self.history_text = tk.Text(
            history_frame, height=6, wrap="word", state="disabled", font=("Segoe UI", 10),
            padx=6, pady=4,
        )
        scroll = ttk.Scrollbar(history_frame, orient="vertical", command=self.history_text.yview)
        self.history_text.configure(yscrollcommand=scroll.set)
        self.history_text.grid(row=0, column=0, sticky="nsew")
        scroll.grid(row=0, column=1, sticky="ns")
        ttk.Label(history_frame, textvariable=self.history_status).grid(row=1, column=0, sticky="w")
        self.restore_history()

    def clear_result(self, *_):
        self.result.set("")

    def restore_history(self):
        try:
            entries = load_history()
        except (OSError, ValueError):
            self.history_status.set("Не удалось открыть историю")
            return

        self.display_history(entries)
        if not entries:
            self.employee.set(os.environ.get("USERNAME", "").strip())

    def calculate(self, event=None):
        response = register_request(
            self.building.get(),
            self.area.get(),
            self.package.get(),
            self.employee.get(),
        )
        self.show_response(response, scroll_to_end=True)

    def show_response(self, response, scroll_to_end=False):
        self.result.set(response.message)
        self.journal_error.set(response.journal_error)
        if response.entries is not None:
            self.display_history(response.entries, scroll_to_end=scroll_to_end)

    def display_history(self, entries, scroll_to_end=False):
        self.entries = entries
        self.history_text.configure(state="normal")
        self.history_text.delete("1.0", "end")
        if entries:
            self.history_text.insert("1.0", "\n".join(entries))
        self.history_text.configure(state="disabled")
        self.history_text.see("end" if scroll_to_end else "1.0")
        self.history_status.set("" if entries else "История пуста")

    def clear_history(self):
        self.show_response(clear_calculations(self.employee.get()))

    def transfer(self):
        try:
            transfer_to_phone()
        except (OSError, ValueError) as error:
            messagebox.showerror("Передача на телефон", str(error), parent=self)


if __name__ == "__main__":
    MainWindow().mainloop()
