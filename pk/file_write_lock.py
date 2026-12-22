import os
from contextlib import contextmanager
from time import monotonic, sleep

if os.name == "nt":
    import msvcrt

    def set_lock(file, locked):
        file.seek(0)
        mode = msvcrt.LK_NBLCK if locked else msvcrt.LK_UNLCK
        msvcrt.locking(file.fileno(), mode, 1)

else:
    import fcntl

    def set_lock(file, locked):
        mode = fcntl.LOCK_EX | fcntl.LOCK_NB if locked else fcntl.LOCK_UN
        fcntl.flock(file.fileno(), mode)


@contextmanager
def file_write_lock(path):
    lock_path = path.with_name(path.name + ".lock")
    with lock_path.open("a+b") as lock_file:
        deadline = monotonic() + 2
        while True:
            try:
                set_lock(lock_file, True)
                break
            except OSError as error:
                if monotonic() >= deadline:
                    raise OSError("Файл занят.") from error
                sleep(0.05)

        try:
            yield
        finally:
            set_lock(lock_file, False)
