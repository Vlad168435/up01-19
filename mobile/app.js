(function () {
  const { VERSION, calculate, emptyState, isState } = Dogovor;
  const $ = id => document.getElementById(id);
  const storageKey = "dogovor19-state";
  let state = emptyState();
  let storageReadable = true;

  function showStorageError(message) {
    $("storage-error").textContent = message;
    $("storage-error").hidden = false;
  }

  function restore() {
    try {
      const raw = window.DogovorFile ? DogovorFile.read() : localStorage.getItem(storageKey);
      if (raw === null) return;
      const data = JSON.parse(raw);
      if (!isState(data)) throw new Error();
      state = data;
    } catch {
      storageReadable = false;
      showStorageError("Не удалось открыть сохранённые записи.");
    }
  }

  function save(next) {
    if (!storageReadable) return false;
    try {
      const contents = JSON.stringify(next);
      if (window.DogovorFile) {
        if (!DogovorFile.write(contents)) throw new Error();
      } else {
        localStorage.setItem(storageKey, contents);
      }
      state = next;
      $("storage-error").hidden = true;
      render();
      return true;
    } catch {
      showStorageError("Не удалось сохранить записи на этом устройстве.");
      return false;
    }
  }

  function populate(id, entries) {
    const fragment = document.createDocumentFragment();
    for (const text of entries) {
      const row = document.createElement("li");
      row.textContent = text;
      fragment.append(row);
    }
    $(id).replaceChildren(fragment);
  }

  function render() {
    $("count").textContent = state.history.length;
    $("empty").hidden = state.history.length > 0;
    $("journal-empty").hidden = state.journal.length > 0;
    populate("history", state.history);
    if (!$("journal").hidden) populate("journal-list", state.journal);
  }

  function timeNow() {
    const now = new Date();
    return [now.getHours(), now.getMinutes()].map(part => String(part).padStart(2, "0")).join(":");
  }

  function showResult(message, rejected = false) {
    $("result").textContent = message;
    $("result").hidden = !message;
    $("result").classList.toggle("error", rejected);
  }

  $("version").textContent = VERSION;
  restore();
  render();
  $("form").addEventListener("input", () => showResult(""));
  $("form").addEventListener("submit", event => {
    event.preventDefault();
    const [building, area, plan, employee] = ["building", "area", "plan", "employee"].map(id => $(id).value);
    const total = calculate(building, area, plan);
    const message = total === null ? "Ввод не принят" : "Договор посчитан: " + total;
    const entry = [timeNow(), employee.trim(), building, area, plan].join(", ") + " — " + message;
    const journal = [...state.journal, (total === null ? "[ERROR] " : "[INFO] ") + entry];
    const history = total === null ? state.history : [...state.history, entry];
    if (save({ history, journal })) showResult(message, total === null);
  });
  $("clear").addEventListener("click", () => {
    if (save({ history: [], journal: state.journal })) showResult("");
  });
  $("journal-button").addEventListener("click", () => {
    const open = $("journal").hidden;
    $("journal").hidden = !open;
    $("journal-button").setAttribute("aria-expanded", String(open));
    $("journal-button").textContent = open ? "Скрыть журнал" : "Открыть журнал";
    if (open) populate("journal-list", state.journal);
  });

})();
