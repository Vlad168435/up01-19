import json
import tempfile
import webbrowser
from pathlib import Path

from file_write_lock import file_write_lock
from history_store import HISTORY_PATH, read_history
from request_journal import JOURNAL_PATH


def transfer_to_phone():
    with file_write_lock(HISTORY_PATH), file_write_lock(JOURNAL_PATH):
        history = read_history()
        try:
            journal = JOURNAL_PATH.read_text(encoding="utf-8-sig").splitlines()
        except FileNotFoundError:
            journal = []
    if not history and not journal:
        raise ValueError("Сначала выполните расчёт.")
    if len(history) + len(journal) > 2000 or any(len(line) > 300 for line in history + journal):
        raise ValueError("Передача ограничена 2000 строками и 300 знаками в каждой строке.")

    packet = json.dumps({"history": history, "journal": journal}, ensure_ascii=False)
    packet = packet.replace("<", "\\u003c")
    template = Path(__file__).with_name("qr_sender.html").read_text(encoding="utf-8")
    folder = Path(tempfile.mkdtemp(prefix="dogovor-qr-"))
    page = folder / "transfer.html"
    page.write_text(template.replace("<!--DOGOVOR_RECORDS-->", packet), encoding="utf-8")
    if not webbrowser.open(page.as_uri()):
        raise OSError("Не удалось открыть браузер для передачи.")
