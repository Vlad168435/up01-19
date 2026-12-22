import json
import os
from pathlib import Path
from tempfile import NamedTemporaryFile

from file_write_lock import file_write_lock


HISTORY_PATH = Path(__file__).with_name("history.json")


def read_history():
    try:
        with HISTORY_PATH.open(encoding="utf-8-sig") as file:
            entries = json.load(file)
    except FileNotFoundError:
        return []

    if not isinstance(entries, list) or not all(isinstance(item, str) for item in entries):
        raise ValueError("История должна содержать список строк.")
    return entries


def load_history():
    with file_write_lock(HISTORY_PATH):
        return read_history()


def save_history(entries):
    temporary_path = None
    try:
        with NamedTemporaryFile(
            mode="w", encoding="utf-8", dir=HISTORY_PATH.parent,
            prefix="history.", suffix=".tmp", delete=False,
        ) as file:
            temporary_path = Path(file.name)
            json.dump(entries, file, ensure_ascii=False, indent=2)
            file.write("\n")
            file.flush()
            os.fsync(file.fileno())
        temporary_path.replace(HISTORY_PATH)
    finally:
        if temporary_path is not None:
            temporary_path.unlink(missing_ok=True)
    return entries


def append_history(entry):
    with file_write_lock(HISTORY_PATH):
        entries = read_history()
        entries.append(entry)
        return save_history(entries)


def clear_history():
    with file_write_lock(HISTORY_PATH):
        return save_history([])
