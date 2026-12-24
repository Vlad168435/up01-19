(function (root) {
  const VERSION = "v0.2.0_dev";
  const maximum = 79228162514264337593543950335n;
  const rates = new Map([["базовый", 35n], ["полный", 62n]]);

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

  root.Dogovor = { VERSION, calculate, emptyState, isState };
})(globalThis);
