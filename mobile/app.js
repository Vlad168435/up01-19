(function () {
  const { VERSION, calculate, emptyState, isState, Receiver } = Dogovor;
  const $ = id => document.getElementById(id);
  const storageKey = "dogovor19-state";
  const camera = $("camera");
  let state = emptyState();
  let storageReadable = true;
  let scan = null;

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

  function stopScan() {
    if (!scan) return;
    clearInterval(scan.timer);
    if (scan.stream) scan.stream.getTracks().forEach(track => track.stop());
    camera.srcObject = null;
    camera.hidden = true;
    scan = null;
  }

  async function startScan() {
    stopScan();
    $("scanner").hidden = false;
    $("receive-status").textContent = "Ждём начало передачи";
    $("progress").textContent = "";
    $("scanner").scrollIntoView({ block: "nearest" });
    if (!navigator.mediaDevices?.getUserMedia || typeof window.jsQR !== "function") {
      $("receive-status").textContent = "Для камеры откройте APK или HTTPS-версию приложения.";
      return;
    }
    const current = { receiver: new Receiver(), stream: null, timer: null };
    scan = current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } } });
      if (scan !== current) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      current.stream = stream;
      camera.srcObject = stream;
      camera.hidden = false;
      await camera.play();
      if (scan !== current) return;
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      current.timer = setInterval(() => {
        if (camera.readyState < 2 || !camera.videoWidth) return;
        const ratio = Math.min(1, 960 / Math.max(camera.videoWidth, camera.videoHeight));
        const width = Math.round(camera.videoWidth * ratio);
        const height = Math.round(camera.videoHeight * ratio);
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
        ctx.drawImage(camera, 0, 0, width, height);
        const code = jsQR(ctx.getImageData(0, 0, width, height).data, width, height, { inversionAttempts: "dontInvert" });
        if (!code) return;
        const update = current.receiver.read(code.data);
        if (update.message) $("receive-status").textContent = update.message;
        if (update.total !== undefined) $("progress").textContent = "Кусков получено: " + update.received + " из " + update.total;
        if (update.state) {
          const saved = save(update.state);
          if (!saved) $("receive-status").textContent = "Приём завершён, но записи не сохранены.";
          stopScan();
        }
      }, 210);
    } catch {
      if (scan !== current) return;
      stopScan();
      $("receive-status").textContent = "Камера недоступна. Разрешите доступ к камере и повторите.";
    }
  }

  $("receive").addEventListener("click", startScan);
  $("stop").addEventListener("click", () => { stopScan(); $("scanner").hidden = true; });
  window.addEventListener("pagehide", stopScan);
})();
