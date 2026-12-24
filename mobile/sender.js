(function () {
  const $ = id => document.getElementById(id);
  const canvas = $("code");
  const context = canvas.getContext("2d");
  let timer = null;
  let generation = 0;
  qrcode.stringToBytes = value => Array.from(new TextEncoder().encode(value));

  function draw(packet) {
    const qr = qrcode(0, "M");
    qr.addData(JSON.stringify(packet), "Byte");
    qr.make();
    const modules = qr.getModuleCount();
    const cell = 6;
    const quiet = 4;
    canvas.width = canvas.height = (modules + quiet * 2) * cell;
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "#000";
    for (let row = 0; row < modules; row++) {
      for (let col = 0; col < modules; col++) {
        if (qr.isDark(row, col)) context.fillRect((col + quiet) * cell, (row + quiet) * cell, cell, cell);
      }
    }
    const captions = { start: "Начало · кусков " + packet.total, piece: "Кусок " + packet.number, end: "Конец" };
    $("label").textContent = captions[packet.type];
  }

  function stop() {
    generation++;
    clearInterval(timer);
    timer = null;
    $("stop").disabled = true;
    $("qr").hidden = true;
  }

  $("stop").addEventListener("click", () => { stop(); $("status").textContent = "Передача остановлена."; });
  $("sender").addEventListener("submit", async event => {
    event.preventDefault();
    stop();
    const attempt = generation;
    try {
      const desktop = $("desktop-records");
      let history;
      let journal;
      if (desktop) {
        ({ history, journal } = JSON.parse(desktop.textContent));
      } else {
        history = JSON.parse((await $("history-file").files[0].text()).replace(/^\uFEFF/, ""));
        journal = (await $("journal-file").files[0].text()).replace(/^\uFEFF/, "").split(/\r?\n/);
        if (journal.at(-1) === "") journal.pop();
      }
      const id = "qr-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
      const packets = Dogovor.frames({ history, journal }, id);
      if (attempt !== generation) return;
      $("qr").hidden = false;
      $("stop").disabled = false;
      $("status").textContent = "Наведите камеру телефона на QR-код.";
      let index = 0;
      const next = () => {
        try {
          draw(packets[index]);
          index = (index + 1) % packets.length;
        } catch {
          stop();
          $("status").textContent = "Не удалось создать QR-код.";
        }
      };
      next();
      if (!$("qr").hidden) timer = setInterval(next, 2000);
    } catch (error) {
      if (attempt === generation) $("status").textContent = error instanceof SyntaxError
        ? "Файл истории должен содержать список записей в формате JSON." : error.message;
    }
  });
  if ($("desktop-records")) {
    for (const id of ["history-file", "journal-file"]) {
      $(id).required = false;
      $(id).closest("label").hidden = true;
    }
    $("sender").requestSubmit();
  }
})();
