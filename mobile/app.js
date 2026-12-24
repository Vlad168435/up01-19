(function () {
  const { VERSION, calculate, emptyState } = Dogovor;
  const $ = id => document.getElementById(id);
  let state = emptyState();
  function save(next) { state = next; render(); return true; }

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
    populate("history", state.history);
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
})();
