const APP_VERSION = "v2.2.1";
const STORAGE_KEY = "leveza_weights_v1";

const state = {
  records: {}, // { "YYYY-MM-DD": { weight: 75.3, note: "..." } }
  viewDate: new Date(),
  selectedDate: toDateKey(new Date()),
  activeTab: "tab-calendar",
  chartPeriod: "1m",
  drawerDate: toDateKey(new Date())
};

function toDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) state.records = JSON.parse(raw) || {};
  } catch (_) {
    state.records = {};
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.records));
}

function formatWeight(val) {
  if (typeof val !== "number" || Number.isNaN(val)) return "";
  return val.toFixed(1);
}

function applyDigitMask(currentTenths, rawInput, isBackspace) {
  let tenths = currentTenths;
  if (isBackspace) {
    tenths = Math.floor(tenths / 10);
  } else {
    const digits = rawInput.replace(/\D/g, "");
    if (!digits) return 0;
    tenths = Number(digits.slice(-4));
  }
  return Math.min(9999, Math.max(0, tenths));
}

function setWeightForDate(dateKey, tenthsOrNull) {
  const current = state.records[dateKey] || {};
  if (tenthsOrNull === null || tenthsOrNull === 0) {
    delete current.weight;
    if (!current.note) delete state.records[dateKey];
    else state.records[dateKey] = current;
  } else {
    state.records[dateKey] = { ...current, weight: tenthsOrNull / 10 };
  }
  saveState();
  renderCalendar();
}

function renderCalendar() {
  const grid = document.getElementById("calendar-grid");
  const label = document.getElementById("current-month-label");
  const stats = document.getElementById("month-stats");
  if (!grid || !label) return;

  const year = state.viewDate.getFullYear();
  const month = state.viewDate.getMonth();
  label.textContent = state.viewDate.toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric"
  });

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  grid.innerHTML = "";

  let sum = 0;
  let count = 0;

  for (let i = 0; i < firstDay; i++) {
    const empty = document.createElement("div");
    empty.className = "day-cell empty";
    grid.appendChild(empty);
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const key = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const entry = state.records[key];
    const cell = document.createElement("button");
    cell.type = "button";
    cell.className = "day-cell" + (key === state.selectedDate ? " selected" : "");

    const num = document.createElement("span");
    num.className = "day-num";
    num.textContent = day;
    cell.appendChild(num);

    if (typeof entry?.weight === "number") {
      sum += entry.weight;
      count++;
      const w = document.createElement("span");
      w.className = "day-weight";
      w.textContent = `${formatWeight(entry.weight)}kg`;
      cell.appendChild(w);
    }

    if (entry?.note && entry.note.trim()) {
      const dot = document.createElement("span");
      dot.className = "day-note-dot";
      cell.appendChild(dot);
    }

    cell.addEventListener("click", () => {
      state.selectedDate = key;
      renderCalendar();
      syncDayEditor();
    });
    grid.appendChild(cell);
  }

  if (stats) {
    stats.textContent = count
      ? `Média: ${(sum / count).toFixed(1)} kg • Registros: ${count} dias`
      : "Média: -- kg • Registros: 0 dias";
  }
}

let weightTenths = 0;

function showToast(msg) {
  const toast = document.getElementById("toast");
  if (!toast) return;
  toast.textContent = msg;
  toast.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => toast.classList.add("hidden"), 2800);
}

function getLatestWeight() {
  const keys = Object.keys(state.records)
    .filter((k) => typeof state.records[k]?.weight === "number")
    .sort();
  return keys.length ? state.records[keys[keys.length - 1]].weight : null;
}

function syncDayEditor() {
  const input = document.getElementById("weight-input");
  const label = document.getElementById("selected-date-label");
  const noteBtn = document.getElementById("open-note-btn");
  const dot = document.getElementById("note-indicator");

  const [y, m, d] = state.selectedDate.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  const isToday = state.selectedDate === toDateKey(new Date());
  if (label) {
    label.textContent = `${isToday ? "Hoje • " : ""}${dt.toLocaleDateString("pt-BR")}`;
  }

  const entry = state.records[state.selectedDate];
  const fallback = typeof entry?.weight === "number" ? entry.weight : getLatestWeight();
  weightTenths = typeof entry?.weight === "number"
    ? Math.round(entry.weight * 10)
    : (fallback ? Math.round(fallback * 10) : 0);

  if (input) {
    input.value = typeof entry?.weight === "number" ? formatWeight(entry.weight) : "";
    input.placeholder = fallback ? formatWeight(fallback) : "--.-";
  }

  const hasNote = Boolean(entry?.note && entry.note.trim());
  dot?.classList.toggle("hidden", !hasNote);
  noteBtn?.classList.toggle("has-note", hasNote);
}

function bindDayEditor() {
  const input = document.getElementById("weight-input");
  const inc = document.getElementById("weight-inc");
  const dec = document.getElementById("weight-dec");

  input?.addEventListener("keydown", (e) => {
    if (e.key === "Backspace") {
      e.preventDefault();
      weightTenths = applyDigitMask(weightTenths, "", true);
      input.value = weightTenths ? (weightTenths / 10).toFixed(1) : "";
      setWeightForDate(state.selectedDate, weightTenths || null);
      syncDayEditor();
    }
  });

  input?.addEventListener("input", () => {
    weightTenths = applyDigitMask(weightTenths, input.value, false);
    input.value = weightTenths ? (weightTenths / 10).toFixed(1) : "";
    setWeightForDate(state.selectedDate, weightTenths || null);
  });

  const step = (delta) => {
    const base = weightTenths || (getLatestWeight() ? Math.round(getLatestWeight() * 10) : 700);
    weightTenths = Math.min(9999, Math.max(0, base + delta));
    setWeightForDate(state.selectedDate, weightTenths || null);
    syncDayEditor();
  };

  inc?.addEventListener("click", () => step(1));
  dec?.addEventListener("click", () => step(-1));
}

function bindNotesModal() {
  const modal = document.getElementById("note-modal");
  const openBtn = document.getElementById("open-note-btn");
  const saveBtn = document.getElementById("save-note-btn");
  const textarea = document.getElementById("note-textarea");
  const dateLabel = document.getElementById("note-modal-date");

  openBtn?.addEventListener("click", () => {
    const entry = state.records[state.selectedDate] || {};
    if (textarea) textarea.value = entry.note || "";
    if (dateLabel) dateLabel.textContent = state.selectedDate.split("-").reverse().join("/");
    modal?.classList.remove("hidden");
  });

  saveBtn?.addEventListener("click", () => {
    const text = (textarea?.value || "").trim();
    const cur = state.records[state.selectedDate] || {};
    if (text) state.records[state.selectedDate] = { ...cur, note: text };
    else {
      delete cur.note;
      if (typeof cur.weight === "number") state.records[state.selectedDate] = cur;
      else delete state.records[state.selectedDate];
    }
    saveState();
    renderCalendar();
    syncDayEditor();
    modal?.classList.add("hidden");
    showToast("Observação salva");
  });

  modal?.addEventListener("click", (e) => {
    if (e.target === modal || e.target.closest('[data-close="note-modal"]')) {
      modal.classList.add("hidden");
    }
  });
}

function parseImportText(raw) {
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const parsed = {};
  for (const line of lines) {
    // Aceita DD/MM/YYYY seguido de espaços/tab e peso com 0+ decimais (. ou ,)
    const m = line.match(/^(\d{2}\/\d{2}\/\d{4})[\t ]+(\d{1,3}(?:[.,]\d+)?)$/);
    if (!m) return null;
    const [, dateBr, wRaw] = m;
    const [dd, mm, yyyy] = dateBr.split("/");
    const weight = Number(wRaw.replace(",", "."));
    if (Number.isNaN(weight) || weight <= 0 || weight > 999.9) return null;
    const key = `${yyyy}-${mm}-${dd}`;
    const rounded = Math.round(weight * 10) / 10;
    parsed[key] = { ...(state.records[key] || {}), weight: rounded };
  }
  return Object.keys(parsed).length ? parsed : null;
}

function bindAppTab() {
  const verEl = document.getElementById("app-version-label");
  const statusEl = document.getElementById("update-status-text");
  const btn = document.getElementById("btn-update-app");
  if (verEl) verEl.textContent = `Versão ${APP_VERSION} • Dados salvos localmente`;

  btn?.addEventListener("click", async () => {
    if (statusEl) statusEl.textContent = "Verificando atualizações...";
    try {
      if ("serviceWorker" in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          await reg.update();
          if (reg.waiting) {
            reg.waiting.postMessage({ type: "SKIP_WAITING" });
          }
        }
      }
      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      showToast("Atualizando app...");
      setTimeout(() => window.location.reload(), 500);
    } catch (_) {
      if (statusEl) statusEl.textContent = "Não deu para checar agora; recarregando...";
      window.location.reload();
    }
  });

	const applyUpdate = async () => {
    if (statusEl) statusEl.textContent = "Aplicando atualização...";
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      const worker = pendingWorker || reg?.waiting;
      if (worker) {
        worker.postMessage({ type: "SKIP_WAITING" });
        return;
      }
      if (reg) await reg.update();
      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      window.location.reload();
    } catch (_) {
      window.location.reload();
    }
  };

  btn?.addEventListener("click", applyUpdate);
  document.getElementById("btn-apply-update")?.addEventListener("click", applyUpdate);
}

function renderRecords() {
  const list = document.getElementById("records-list");
  const empty = document.getElementById("records-empty");
  if (!list) return;

  const keys = Object.keys(state.records)
    .filter((k) => typeof state.records[k]?.weight === "number")
    .sort();

  list.innerHTML = "";
  empty?.classList.toggle("hidden", keys.length > 0);

  keys.forEach((key) => {
    const li = document.createElement("li");
    li.className = "record-item";
    const brDate = key.split("-").reverse().join("/");
    li.innerHTML = `<span>${brDate}</span><strong>${formatWeight(state.records[key].weight)} kg</strong>`;
    li.addEventListener("click", () => {
      state.selectedDate = key;
      openDrawer(key);
    });
    list.appendChild(li);
  });
}

let drawerTenths = 0;

function openDrawer(dateKey) {
  state.drawerDate = dateKey;
  const drawer = document.getElementById("add-drawer");
  const label = document.getElementById("drawer-date-label");
  const input = document.getElementById("drawer-weight-input");
  const entry = state.records[dateKey];

  if (label) label.textContent = dateKey.split("-").reverse().join("/");
  drawerTenths = typeof entry?.weight === "number" ? Math.round(entry.weight * 10) : 0;
  if (input) input.value = drawerTenths ? (drawerTenths / 10).toFixed(1) : "";
  drawer?.classList.remove("hidden");
}

function shiftDrawerDate(days) {
  const [y, m, d] = state.drawerDate.split("-").map(Number);
  const next = new Date(y, m - 1, d + days);
  openDrawer(toDateKey(next));
}

function bindRecordsAndDrawer() {
	const importModal = document.getElementById("import-modal");
  const promptArea = document.getElementById("import-prompt-text");
  const responseArea = document.getElementById("import-response-textarea");

  document.getElementById("btn-import")?.addEventListener("click", () => {
    if (responseArea) responseArea.value = "";
    importModal?.classList.remove("hidden");
  });

  importModal?.addEventListener("click", (e) => {
    if (e.target === importModal || e.target.closest('[data-close="import-modal"]')) {
      importModal.classList.add("hidden");
    }
  });

  document.getElementById("copy-prompt-btn")?.addEventListener("click", async () => {
    if (!promptArea) return;
    try {
      await navigator.clipboard?.writeText(promptArea.value);
      showToast("Instruções copiadas");
    } catch (_) {
      promptArea.focus();
      promptArea.select();
      document.execCommand?.("copy");
      showToast("Selecione e copie o texto");
    }
  });

  document.getElementById("paste-import-btn")?.addEventListener("click", () => {
    const text = (responseArea?.value || "").trim();
    if (!text) {
      showToast("Cole a resposta da IA no campo antes de prosseguir.");
      responseArea?.focus();
      return;
    }

    const parsed = parseImportText(text);
    if (!parsed) {
      showToast("Formato inválido. Confira DD/MM/YYYY peso.");
      return;
    }

    state.records = { ...state.records, ...parsed };
    saveState();
    renderCalendar();
    renderRecords();
    syncDayEditor();
    importModal?.classList.add("hidden");
    showToast(`${Object.keys(parsed).length} registros importados`);
  });

  document.getElementById("btn-export")?.addEventListener("click", () => {
    const lines = Object.keys(state.records)
      .filter((k) => typeof state.records[k]?.weight === "number")
      .sort()
      .map((k) => `${k.split("-").reverse().join("/")} ${formatWeight(state.records[k].weight)}`);
    const blob = new Blob([lines.join("\n") + "\n"], { type: "text/plain;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "pesos-leveza.txt";
    a.click();
    URL.revokeObjectURL(a.href);
  });

  document.getElementById("btn-add-record")?.addEventListener("click", () => {
    openDrawer(toDateKey(new Date()));
  });

  const dInput = document.getElementById("drawer-weight-input");
  dInput?.addEventListener("input", () => {
    drawerTenths = applyDigitMask(drawerTenths, dInput.value, false);
    dInput.value = drawerTenths ? (drawerTenths / 10).toFixed(1) : "";
    setWeightForDate(state.drawerDate, drawerTenths || null);
    renderRecords();
  });

  document.getElementById("drawer-weight-inc")?.addEventListener("click", () => {
    drawerTenths = Math.min(9999, (drawerTenths || 700) + 1);
    if (dInput) dInput.value = (drawerTenths / 10).toFixed(1);
    setWeightForDate(state.drawerDate, drawerTenths);
    renderRecords();
  });

  document.getElementById("drawer-weight-dec")?.addEventListener("click", () => {
    drawerTenths = Math.max(0, (drawerTenths || 700) - 1);
    if (dInput) dInput.value = drawerTenths ? (drawerTenths / 10).toFixed(1) : "";
    setWeightForDate(state.drawerDate, drawerTenths || null);
    renderRecords();
  });

  document.getElementById("drawer-prev-day")?.addEventListener("click", () => shiftDrawerDate(-1));
  document.getElementById("drawer-next-day")?.addEventListener("click", () => shiftDrawerDate(1));
  document.getElementById("close-drawer-btn")?.addEventListener("click", () => {
    document.getElementById("add-drawer")?.classList.add("hidden");
    syncDayEditor();
  });
}

function bindNavigation() {
  document.getElementById("prev-month")?.addEventListener("click", () => {
    state.viewDate = new Date(state.viewDate.getFullYear(), state.viewDate.getMonth() - 1, 1);
    renderCalendar();
  });
  document.getElementById("next-month")?.addEventListener("click", () => {
    state.viewDate = new Date(state.viewDate.getFullYear(), state.viewDate.getMonth() + 1, 1);
    renderCalendar();
  });

  document.querySelectorAll(".bottom-nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.target;
      document.querySelectorAll(".bottom-nav-btn").forEach((b) => b.classList.toggle("active", b === btn));
      document.querySelectorAll(".tab-view").forEach((s) => s.classList.toggle("active", s.id === target));
      if (target === "tab-records") renderRecords();
      if (target === "tab-calendar") { renderCalendar(); syncDayEditor(); }
      if (target === "tab-charts" && typeof renderChart === "function") renderChart();
    });
  });
}

function parseKeyToDate(key) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function getPeriodBounds(period) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  let start;
  let end;
  let labelMode = "month";

  if (period === "1m") {
    start = new Date(today);
    start.setDate(start.getDate() - 31);
    end = new Date(today);
    end.setDate(end.getDate() + 15);
    labelMode = "day1_15";
  } else if (period === "3m") {
    start = new Date(today.getFullYear(), today.getMonth() - 3, 1);
    end = new Date(today.getFullYear(), today.getMonth() + 1, today.getDate());
    labelMode = "day1_15";
  } else if (period === "6m") {
    start = new Date(today.getFullYear(), today.getMonth() - 5, 1);
    end = new Date(today.getFullYear(), today.getMonth() + 1, today.getDate());
  } else if (period === "12m") {
    start = new Date(today.getFullYear(), today.getMonth() - 11, 1);
    end = new Date(today.getFullYear(), today.getMonth() + 1, today.getDate());
  } else {
    start = new Date(today.getFullYear(), today.getMonth() - 23, 1);
    end = new Date(today.getFullYear(), today.getMonth() + 3, today.getDate());
  }

  return { start, end, today, labelMode };
}

function computeLinearRegression(points) {
  const n = points.length;
  if (n < 2) return null;

  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;

  for (const p of points) {
    sumX += p.x;
    sumY += p.y;
    sumXY += p.x * p.y;
    sumXX += p.x * p.x;
  }

  const denom = n * sumXX - sumX * sumX;
  if (denom === 0) return { slope: 0, intercept: sumY / n };

  const slope = (n * sumXY - sumX * sumY) / denom;
  const intercept = (sumY - slope * sumX) / n;
  return { slope, intercept };
}

function getYStep(range) {
  if (range <= 1.2) return 0.1;
  if (range <= 4) return 0.5;
  return 1;
}

function renderChart() {
  const canvas = document.getElementById("weight-chart");
  const empty = document.getElementById("chart-empty");
  const projText = document.getElementById("projection-text");
  if (!canvas) return;

  const { start, end, today, labelMode } = getPeriodBounds(state.chartPeriod);
  const msPerDay = 86400000;

  const allPoints = Object.keys(state.records)
    .filter((k) => typeof state.records[k]?.weight === "number")
    .sort()
    .map((k) => {
      const date = parseKeyToDate(k);
      return {
        key: k,
        date,
        x: (date - start) / msPerDay,
        y: state.records[k].weight
      };
    })
    .filter((p) => p.date >= start && p.date <= today);

  if (allPoints.length < 2) {
    canvas.classList.add("hidden");
    empty?.classList.remove("hidden");
    if (projText) projText.textContent = "--";
    return;
  }

  canvas.classList.remove("hidden");
  empty?.classList.add("hidden");

  const reg = computeLinearRegression(allPoints);
  const firstPoint = allPoints[0];
  const lastPoint = allPoints[allPoints.length - 1];
  const endX = (end - start) / msPerDay;

  const trendStartY = reg.slope * firstPoint.x + reg.intercept;
  const trendLastY = reg.slope * lastPoint.x + reg.intercept;
  const projectedWeight = Math.max(
    0,
    Math.round((reg.slope * endX + reg.intercept) * 10) / 10
  );

  if (projText) {
    const formattedDate = end.toLocaleDateString("pt-BR", {
      day: "numeric",
      month: "long",
      year: "numeric"
    });
    projText.textContent = `${formattedDate} - Projeção: ${projectedWeight.toFixed(1)}kg`;
  }

  const values = allPoints
    .map((p) => p.y)
    .concat([trendStartY, projectedWeight]);
  const minY = Math.floor(Math.min(...values));
  const maxY = Math.ceil(Math.max(...values));
  const yStep = getYStep(maxY - minY);

  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(rect.width || 320, 280);
  const height = 240;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  canvas.style.height = `${height}px`;

  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, width, height);

  const pad = { top: 18, right: 16, bottom: 30, left: 44 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const toCanvasX = (x) => pad.left + (x / endX) * plotW;
  const toCanvasY = (y) => pad.top + ((maxY - y) / Math.max(maxY - minY, 0.1)) * plotH;

  // Linhas horizontais e eixo Y
  ctx.font = "11px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let v = minY; v <= maxY + 0.001; v += yStep) {
    const y = toCanvasY(v);
    ctx.strokeStyle = "#F4D6DE";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(width - pad.right, y);
    ctx.stroke();

    ctx.fillStyle = "#8C6D75";
    ctx.fillText(v.toFixed(yStep === 1 ? 0 : 1), pad.left - 6, y);
  }

  // Ticks do eixo X
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#8C6D75";

  const cursor = new Date(start.getFullYear(), start.getMonth(), 1);
  while (cursor <= end) {
    if (labelMode === "day1_15") {
      [1, 15].forEach((dayNum) => {
        const tickDate = new Date(cursor.getFullYear(), cursor.getMonth(), dayNum);
        if (tickDate >= start && tickDate <= end) {
          const x = toCanvasX((tickDate - start) / msPerDay);
          ctx.strokeStyle = "#E8BFC9";
          ctx.beginPath();
          ctx.moveTo(x, height - pad.bottom);
          ctx.lineTo(x, height - pad.bottom + 5);
          ctx.stroke();
          ctx.fillText(`${dayNum}`, x, height - pad.bottom + 8);
        }
      });
    } else {
      if (cursor >= start && cursor <= end) {
        const x = toCanvasX((cursor - start) / msPerDay);
        ctx.strokeStyle = "#E8BFC9";
        ctx.beginPath();
        ctx.moveTo(x, height - pad.bottom);
        ctx.lineTo(x, height - pad.bottom + 5);
        ctx.stroke();
        ctx.fillText(`${cursor.getMonth() + 1}`, x, height - pad.bottom + 8);
      }
    }
    cursor.setMonth(cursor.getMonth() + 1);
  }

  // Linha de dados reais
  ctx.strokeStyle = "#E07A96";
  ctx.lineWidth = 2.5;
  ctx.lineJoin = "round";
  ctx.beginPath();
  allPoints.forEach((p, idx) => {
    const cx = toCanvasX(p.x);
    const cy = toCanvasY(p.y);
    if (idx === 0) ctx.moveTo(cx, cy);
    else ctx.lineTo(cx, cy);
  });
  ctx.stroke();

  // Trendline (histórico)
  ctx.save();
  ctx.setLineDash([6, 5]);
  ctx.strokeStyle = "rgba(184, 132, 148, 0.75)";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(toCanvasX(firstPoint.x), toCanvasY(trendStartY));
  ctx.lineTo(toCanvasX(lastPoint.x), toCanvasY(trendLastY));
  ctx.stroke();

  // Trendline (projeção até o fim do período)
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = "#B88494";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(toCanvasX(lastPoint.x), toCanvasY(trendLastY));
  ctx.lineTo(toCanvasX(endX), toCanvasY(projectedWeight));
  ctx.stroke();
  ctx.restore();

  // Pontos registrados
  ctx.fillStyle = "#D45D7E";
  allPoints.forEach((p) => {
    ctx.beginPath();
    ctx.arc(toCanvasX(p.x), toCanvasY(p.y), 3.2, 0, Math.PI * 2);
    ctx.fill();
  });

  // Ponto projetado
  ctx.fillStyle = "#FFFFFF";
  ctx.strokeStyle = "#B88494";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(toCanvasX(endX), toCanvasY(projectedWeight), 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function bindCharts() {
  document.querySelectorAll(".period-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".period-btn").forEach((b) => b.classList.toggle("active", b === btn));
      state.chartPeriod = btn.dataset.period;
      renderChart();
    });
  });

  window.addEventListener("resize", () => {
    const active = document.getElementById("tab-charts")?.classList.contains("active");
    if (active) renderChart();
  });
}

document.addEventListener("DOMContentLoaded", () => {
  loadState();
  bindNavigation();
  bindDayEditor();
  bindNotesModal();
  bindRecordsAndDrawer();
  bindCharts();
  renderCalendar();
  syncDayEditor();

	if ("serviceWorker" in navigator) {
		window.addEventListener("load", async () => {
			try {
				const reg = await navigator.serviceWorker.register("./sw.js");
				reg.addEventListener("updatefound", () => {
					const worker = reg.installing;
					worker?.addEventListener("statechange", () => {
						if (worker.state === "installed" && navigator.serviceWorker.controller) {
							showToast("Nova versão disponível! Reabra o app.");
						}
					});
				});
			} catch (_) {
				// ignora em contextos sem suporte
			}
		});
	}
});

let pendingWorker = null;
let hasNewVersion = false;

function setUpdateAvailableState(versionHint) {
  hasNewVersion = true;
  const banner = document.getElementById("update-banner");
  const statusEl = document.getElementById("update-status-text");
  const navBtn = document.querySelector('.bottom-nav-btn[data-target="tab-app"]');

  banner?.classList.remove("hidden");
  navBtn?.classList.add("has-update");
  if (statusEl) {
    statusEl.textContent = versionHint
      ? `Nova versão pronta (${versionHint}). Toque em Atualizar app.`
      : "Nova versão pronta. Toque em Atualizar app.";
  }
}

function registerServiceWorkerWatcher() {
  if (!("serviceWorker" in navigator)) return;

  window.addEventListener("load", async () => {
    try {
      const reg = await navigator.serviceWorker.register("./sw.js", {
        updateViaCache: "none"
      });

      const checkWaiting = () => {
        if (reg.waiting && navigator.serviceWorker.controller) {
          pendingWorker = reg.waiting;
          setUpdateAvailableState();
        }
      };

      checkWaiting();

      reg.addEventListener("updatefound", () => {
        const installing = reg.installing;
        installing?.addEventListener("statechange", () => {
          if (installing.state === "installed" && navigator.serviceWorker.controller) {
            pendingWorker = installing;
            setUpdateAvailableState();
            showToast("Nova versão disponível na aba App");
          }
        });
      });

      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") {
          reg.update().catch(() => {});
        }
      });

      navigator.serviceWorker.addEventListener("message", (event) => {
        if (event.data?.type === "SW_UPDATED") {
          setUpdateAvailableState(event.data.cacheName);
        }
      });

      let refreshing = false;
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (refreshing) return;
        refreshing = true;
        window.location.reload();
      });
    } catch (_) {
      // ignora em contextos sem suporte
    }
  });
}