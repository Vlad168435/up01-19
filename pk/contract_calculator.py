import re
from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal, localcontext

from history_store import append_history, clear_history
from request_journal import append_journal


MAX_DECIMAL = Decimal("79228162514264337593543950335")
PACKAGE_RATES = {
    "базовый": Decimal(35),
    "полный": Decimal(62),
}


def fit_decimal(value):
    if value.adjusted() > 28:
        return None

    scale = min(28, max(0, -value.as_tuple().exponent), 28 - value.adjusted())
    with localcontext() as context:
        context.prec = 64
        while scale >= 0:
            rounded = value.quantize(Decimal(1).scaleb(-scale))
            if rounded.scaleb(scale) <= MAX_DECIMAL:
                return rounded
            scale -= 1
    return None


def parse_area(area_text):
    value = area_text.strip().replace(",", ".")
    if not re.fullmatch(r"[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)", value):
        return None
    area = Decimal(value)
    if area <= 0:
        return None
    area = fit_decimal(area)
    return area if area else None


def input_accepted(building, area_text, package):
    area = parse_area(area_text)
    package_key = package.strip().lower()
    rate = PACKAGE_RATES.get(package_key)
    if not building.strip() or area is None or rate is None or rate < 0:
        return None

    with localcontext() as context:
        context.prec = 64
        if rate > 1 and area * rate > MAX_DECIMAL:
            return None
    return area, package_key


def line_total(area, package_key):
    with localcontext() as context:
        context.prec = 64
        return fit_decimal(area * PACKAGE_RATES[package_key])


def show_result(amount):
    number = format(amount, "f")
    if "." in number:
        number = number.rstrip("0").rstrip(".")
    return f"Договор посчитан: {number.replace('.', ',')}"


def show_reject():
    return "Ввод не принят"


@dataclass(frozen=True)
class CalculationResponse:
    message: str
    entries: list[str] | None = None
    journal_error: str = ""


def write_journal(level, entry):
    try:
        append_journal(level, entry)
    except OSError:
        return "Не удалось записать строку в журнал."
    return ""


def register_request(building, area_text, package, employee):
    accepted = input_accepted(building, area_text, package)
    time = datetime.now().strftime("%H:%M")
    prefix = f"{time}, {employee.strip()}, {building}, {area_text}, {package}"
    if accepted is None:
        message = show_reject()
        journal_error = write_journal("ERROR", f"{prefix} — {message}")
        return CalculationResponse(message, journal_error=journal_error)

    area, package_key = accepted
    message = show_result(line_total(area, package_key))
    entry = " ".join(f"{prefix} — {message}".splitlines())
    try:
        entries = append_history(entry)
    except (OSError, ValueError):
        return CalculationResponse("Не удалось сохранить историю")
    journal_error = write_journal("INFO", entry)
    return CalculationResponse(message, entries, journal_error)


def clear_calculations(employee):
    try:
        entries = clear_history()
    except OSError:
        return CalculationResponse("Не удалось очистить историю")
    time = datetime.now().strftime("%H:%M")
    journal_error = write_journal("INFO", f"{time}, {employee.strip()} — История очищена")
    return CalculationResponse("", entries, journal_error)
