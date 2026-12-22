from pathlib import Path

from file_write_lock import file_write_lock


JOURNAL_PATH = Path(__file__).with_name("journal.txt")


def append_journal(level, entry):
    line = " ".join(entry.splitlines())
    with file_write_lock(JOURNAL_PATH):
        with JOURNAL_PATH.open("a", encoding="utf-8") as file:
            file.write(f"[{level}] {line}\n")
