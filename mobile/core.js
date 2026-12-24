(function (root) {
  const VERSION = "v0.2.3_dev";
  const maximum = 79228162514264337593543950335n;
  const rates = new Map([["базовый", 35n], ["полный", 62n]]);
  const protocol = "dogovor-19/1";
  const pieceLimit = 2000;
  const lineLimit = 300;

  function fitDecimal(coefficient, scale) {
    const digits = coefficient.toString().length;
    let targetScale = Math.min(28, scale, 29 - digits + scale);
    for (; targetScale >= 0; targetScale--) {
      const divisor = 10n ** BigInt(scale - targetScale);
      let rounded = coefficient / divisor;
      const remainder = (coefficient % divisor) * 2n;
      if (remainder > divisor || (remainder === divisor && rounded % 2n === 1n)) rounded++;
      if (rounded <= maximum) return [rounded, targetScale];
    }
    return null;
  }

  function calculate(building, area, plan) {
    const rate = rates.get(plan.trim().toLowerCase());
    const value = area.trim().replace(",", ".");
    if (!building.trim() || !rate || value.length > 120 || !/^\+?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)) return null;
    const [integer, decimals = ""] = value.replace(/^\+/, "").split(".");
    const fittedArea = fitDecimal(BigInt(integer + decimals), decimals.length);
    if (!fittedArea || fittedArea[0] === 0n) return null;
    const [coefficient, scale] = fittedArea;
    const total = coefficient * rate;
    if (total > maximum * 10n ** BigInt(scale)) return null;
    const [rounded, places] = fitDecimal(total, scale);
    const digits = rounded.toString().padStart(places + 1, "0");
    if (!places) return digits;
    const fractional = digits.slice(-places).replace(/0+$/, "");
    return digits.slice(0, -places) + (fractional ? "," + fractional : "");
  }

  function emptyState() {
    return { history: [], journal: [] };
  }

  function isState(value) {
    return value !== null && typeof value === "object" &&
      [value.history, value.journal].every(list => Array.isArray(list) && list.every(line => typeof line === "string"));
  }

  function frames(state, id) {
    if (!isState(state)) throw new Error("Проверьте формат истории и журнала.");
    const blocks = [
      ...state.history.map(text => ["history", text]),
      ...state.journal.map(text => ["journal", text])
    ];
    if (blocks.length > pieceLimit || blocks.some(([,text]) => text.length > lineLimit)) {
      throw new Error("Передача ограничена 2000 строками и 300 знаками в каждой строке.");
    }
    const total = blocks.length;
    return [
      { protocol, id, type: "start", total },
      ...blocks.map(([section, text], index) => ({ protocol, id, type: "piece", number: index + 1, section, text })),
      { protocol, id, type: "end", total }
    ];
  }

  class Receiver {
    constructor() {
      this.session = null;
    }

    read(raw) {
      if (typeof raw !== "string" || raw.length > 2200) return {};
      let packet;
      try { packet = JSON.parse(raw); } catch { return {}; }
      if (!packet || packet.protocol !== protocol || typeof packet.id !== "string" ||
          !/^[a-zA-Z0-9-]{1,48}$/.test(packet.id)) return {};
      if (packet.type === "start" && !this.session) {
        if (!Number.isInteger(packet.total) || packet.total < 0 || packet.total > pieceLimit) return {};
        this.session = { id: packet.id, total: packet.total, pieces: new Map(), ended: false };
      }
      const session = this.session;
      if (!session) return { message: "Ждём начало передачи" };
      if (packet.id !== session.id) return {};
      if (packet.type === "piece") {
        const { number, section, text } = packet;
        if (!Number.isInteger(number) || number < 1 || number > session.total ||
            !["history", "journal"].includes(section) || typeof text !== "string" || text.length > lineLimit) return {};
        const previous = session.pieces.get(number);
        if (previous && (previous.section !== section || previous.text !== text)) return {};
        session.pieces.set(number, { section, text });
      } else if (packet.type === "end" && packet.total === session.total) {
        session.ended = true;
      }
      for (let number = 1; number <= session.total; number++) {
        if (!session.pieces.has(number)) return { message: "Ждём кусок " + number, received: session.pieces.size, total: session.total };
      }
      if (!session.ended) return { message: "Ждём конец передачи", received: session.total, total: session.total };
      const state = emptyState();
      for (let number = 1; number <= session.total; number++) {
        const { section, text } = session.pieces.get(number);
        state[section].push(text);
      }
      return { state, message: "Передача завершена", received: session.total, total: session.total };
    }
  }

  root.Dogovor = { VERSION, calculate, emptyState, isState, frames, Receiver };
})(globalThis);
