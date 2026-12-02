/**
 * Sprinkler & Rain Dashboard
 * Plain vanilla JS, no external libraries.
 */
"use strict";

(function () {
  // Application State
  const state = {
    current: null,
    daily: [],
    chartDays: 14,
    tableLimit: "all"
  };

  // Helper: Format a finite number with decimals or return null
  function formatNumber(val, decimals) {
    const places = typeof decimals === "number" ? decimals : 2;
    if (typeof val !== "number" || !Number.isFinite(val)) {
      return null;
    }
    return val.toFixed(places);
  }

  // Helper: Create safe em-dash element
  function createEmDash() {
    const span = document.createElement("span");
    span.className = "em-dash";
    span.setAttribute("aria-label", "no data");
    span.setAttribute("title", "no data");
    span.textContent = "—";
    return span;
  }

  // Helper: Parse YYYY-MM-DD as local calendar date without timezone shift
  function parseLocalDate(str) {
    if (!str || typeof str !== "string") return null;
    const parts = str.split("-");
    if (parts.length !== 3) return null;
    const y = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10) - 1;
    const d = parseInt(parts[2], 10);
    if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) {
      return null;
    }
    const dateObj = new Date(y, m, d);
    if (
      dateObj.getFullYear() !== y ||
      dateObj.getMonth() !== m ||
      dateObj.getDate() !== d
    ) {
      return null;
    }
    return dateObj;
  }

  // Helper: Format date as "Tue, Dec 1, 2026"
  function formatFullDate(dateObj) {
    if (!dateObj || isNaN(dateObj.getTime())) return "—";
    const formatter = new Intl.DateTimeFormat("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric"
    });
    return formatter.format(dateObj);
  }

  // Helper: Format short date for chart X-axis like "Dec 1"
  function formatChartDate(dateObj) {
    if (!dateObj || isNaN(dateObj.getTime())) return "";
    const formatter = new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric"
    });
    return formatter.format(dateObj);
  }

  // Helper: Set a numeric metric card value or em-dash
  function setMetricValue(id, rawVal, decimals) {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = "";
    const formatted = formatNumber(rawVal, decimals);
    if (formatted !== null) {
      el.textContent = formatted;
    } else {
      el.appendChild(createEmDash());
    }
  }

  // 1. Fetch & Render Current Conditions
  async function loadCurrentConditions() {
    const errorEl = document.getElementById("current-error");
    try {
      const url = "data/current.json?v=" + Date.now();
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error("HTTP " + res.status + " " + res.statusText);
      }
      const data = await res.json();
      if (!data || typeof data !== "object" || Array.isArray(data)) {
        throw new Error("Unexpected data format for current conditions.");
      }
      state.current = data;
      renderCurrentConditions(data);
    } catch (err) {
      if (errorEl) {
        errorEl.textContent = "Failed to load current conditions: " + err.message;
        errorEl.hidden = false;
      }
      const lastUpdatedEl = document.getElementById("last-updated");
      if (lastUpdatedEl) {
        lastUpdatedEl.textContent = "Last updated: —";
      }
      const staleBadge = document.getElementById("stale-badge");
      if (staleBadge) {
        staleBadge.hidden = true;
      }
      const skipBadge = document.getElementById("cur-skip-badge");
      if (skipBadge) {
        skipBadge.className = "status-pill status-pill-neutral";
        skipBadge.textContent = "No data";
      }
      const skipReason = document.getElementById("cur-skip-reason");
      if (skipReason) {
        skipReason.textContent = "";
        skipReason.appendChild(createEmDash());
      }
    }
  }

  function renderCurrentConditions(data) {
    const lastUpdatedEl = document.getElementById("last-updated");
    const staleBadge = document.getElementById("stale-badge");

    staleBadge.hidden = true;

    if (typeof data.updated_at === "string" && data.updated_at.trim() !== "") {
      try {
        const updateDate = new Date(data.updated_at);
        if (!isNaN(updateDate.getTime())) {
          const formatter = new Intl.DateTimeFormat("en-US", {
            timeZone: "America/New_York",
            weekday: "short",
            month: "short",
            day: "numeric",
            year: "numeric",
            hour: "numeric",
            minute: "2-digit",
            timeZoneName: "short"
          });
          lastUpdatedEl.textContent = "Last updated: " + formatter.format(updateDate);

          const ageMs = Date.now() - updateDate.getTime();
          const thirtySixHoursMs = 36 * 60 * 60 * 1000;
          staleBadge.hidden = !(ageMs > thirtySixHoursMs);
        } else {
          lastUpdatedEl.textContent = "Last updated: —";
        }
      } catch (e) {
        lastUpdatedEl.textContent = "Last updated: " + data.updated_at;
      }
    } else {
      lastUpdatedEl.textContent = "Last updated: —";
    }

    setMetricValue("cur-rain", data.acurite_rain_today_in, 2);
    setMetricValue("cur-temp", data.temp_f, 1);
    setMetricValue("cur-humidity", data.humidity_pct, 0);
    setMetricValue("cur-wind", data.wind_mph, 1);
    setMetricValue("cur-pressure", data.pressure_inhg, 2);

    // Skip status card
    const skipBadge = document.getElementById("cur-skip-badge");
    const skipReason = document.getElementById("cur-skip-reason");
    skipBadge.className = "status-pill";

    if (data.skip_active === true) {
      skipBadge.classList.add("status-pill-skipping");
      skipBadge.textContent = "Skipping";
    } else if (data.skip_active === false) {
      skipBadge.classList.add("status-pill-running");
      skipBadge.textContent = "Running normally";
    } else {
      skipBadge.classList.add("status-pill-neutral");
      skipBadge.textContent = "No data";
    }

    skipReason.textContent = "";
    if (typeof data.skip_reason === "string" && data.skip_reason.trim() !== "") {
      skipReason.textContent = data.skip_reason;
    } else {
      skipReason.appendChild(createEmDash());
    }
  }

  // 2. Fetch & Handle Daily Records
  async function loadDailyData() {
    const errorEl = document.getElementById("daily-error");
    try {
      const url = "data/daily.json?v=" + Date.now();
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error("HTTP " + res.status + " " + res.statusText);
      }
      const data = await res.json();
      if (!Array.isArray(data)) {
        throw new Error("Expected daily data to be a JSON array.");
      }
      state.daily = data;
      renderChart();
      renderTable();
    } catch (err) {
      if (errorEl) {
        errorEl.textContent = "Failed to load historical daily log: " + err.message;
        errorEl.hidden = false;
      }
      const chartContainer = document.getElementById("chart-viewport");
      if (chartContainer) {
        chartContainer.innerHTML = "";
        const p = document.createElement("p");
        p.className = "table-placeholder";
        p.textContent = "Could not load chart data.";
        chartContainer.appendChild(p);
      }
      const tbody = document.getElementById("daily-tbody");
      if (tbody) {
        tbody.innerHTML = "";
        const tr = document.createElement("tr");
        const td = document.createElement("td");
        td.colSpan = 7;
        td.className = "table-placeholder";
        td.textContent = "Could not load data.";
        tr.appendChild(td);
        tbody.appendChild(tr);
      }
    }
  }

  // 3. Render Inline SVG Grouped Bar Chart
  function renderChart() {
    const container = document.getElementById("chart-viewport");
    if (!container) return;
    container.innerHTML = "";

    const daysCount = state.chartDays;
    // Take newest N days and reverse so oldest is on left, newest on right
    const sliced = state.daily.slice(0, daysCount).reverse();

    if (sliced.length === 0) {
      const p = document.createElement("p");
      p.className = "table-placeholder";
      p.textContent = "No data available for the selected range.";
      container.appendChild(p);
      return;
    }

    // Responsive SVG coordinate space so text remains crisp on 360px phones and desktop
    const measuredWidth = container.clientWidth || 720;
    const width = Math.max(300, Math.min(820, Math.round(measuredWidth)));
    const height = width < 480 ? 250 : 300;
    const padLeft = 42;
    const padRight = 22;
    const padTop = 30;
    const padBottom = 34;
    const chartW = width - padLeft - padRight;
    const chartH = height - padTop - padBottom;

    // Find maximum rainfall value
    let maxVal = 0.20;
    sliced.forEach((d) => {
      [d.acurite_rain_in, d.nearby_station_rain_in, d.kpie_in].forEach((v) => {
        if (typeof v === "number" && Number.isFinite(v) && v > maxVal) {
          maxVal = v;
        }
      });
    });

    maxVal = Math.ceil((maxVal + 0.05) * 10) / 10;
    if (maxVal < 0.20) maxVal = 0.20;

    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", "0 0 " + width + " " + height);
    svg.setAttribute("class", "chart-svg");
    svg.setAttribute("role", "img");
    svg.setAttribute(
      "aria-label",
      "Grouped rainfall bar chart for the last " + sliced.length + " days comparing AcuRite, nearby personal weather station, and KPIE airport."
    );

    function getY(val) {
      return padTop + chartH - (val / maxVal) * chartH;
    }

    // Horizontal grid ticks (4 intervals)
    const tickCount = 4;
    for (let i = 0; i <= tickCount; i++) {
      const tickVal = (maxVal / tickCount) * i;
      const yPos = getY(tickVal);

      const line = document.createElementNS(svgNS, "line");
      line.setAttribute("x1", padLeft);
      line.setAttribute("x2", width - padRight);
      line.setAttribute("y1", yPos);
      line.setAttribute("y2", yPos);
      line.setAttribute("class", "grid-line");
      svg.appendChild(line);

      const label = document.createElementNS(svgNS, "text");
      label.setAttribute("x", padLeft - 6);
      label.setAttribute("y", yPos + 4);
      label.setAttribute("class", "axis-text");
      label.setAttribute("text-anchor", "end");
      label.textContent = tickVal.toFixed(2);
      svg.appendChild(label);
    }

    // Dashed threshold line at 0.10 in (label placed above plot area so it never overlaps bars)
    if (0.10 <= maxVal) {
      const skipY = getY(0.10);
      const skipLine = document.createElementNS(svgNS, "line");
      skipLine.setAttribute("x1", padLeft);
      skipLine.setAttribute("x2", width - padRight);
      skipLine.setAttribute("y1", skipY);
      skipLine.setAttribute("y2", skipY);
      skipLine.setAttribute("class", "skip-line");
      svg.appendChild(skipLine);

      const keyLine = document.createElementNS(svgNS, "line");
      keyLine.setAttribute("x1", padLeft);
      keyLine.setAttribute("x2", padLeft + 18);
      keyLine.setAttribute("y1", 11);
      keyLine.setAttribute("y2", 11);
      keyLine.setAttribute("class", "skip-line");
      svg.appendChild(keyLine);

      const skipLabel = document.createElementNS(svgNS, "text");
      skipLabel.setAttribute("x", padLeft + 24);
      skipLabel.setAttribute("y", 15);
      skipLabel.setAttribute("class", "axis-text-skip");
      skipLabel.setAttribute("text-anchor", "start");
      skipLabel.textContent = "0.10 in skip threshold (AcuRite only)";
      svg.appendChild(skipLabel);
    }

    // Grouped Bars
    const groupCount = sliced.length;
    const groupSlot = chartW / groupCount;
    const barGap = groupSlot > 18 ? 1 : 0;
    const barWidth = Math.max(2, Math.min(12, (groupSlot - 4 - barGap * 2) / 3));
    const groupTotalW = barWidth * 3 + barGap * 2;

    // Width-aware label thinning aligned from newest date so labels never overlap
    const maxLabels = Math.max(2, Math.floor(chartW / 56));
    const labelStep = Math.max(1, Math.ceil(groupCount / maxLabels));

    function appendBar(x, val, color, tooltipText) {
      if (typeof val !== "number" || !Number.isFinite(val) || val < 0) {
        return;
      }
      const rawH = (val / maxVal) * chartH;
      const barH = val === 0 ? 1.5 : Math.max(1.5, rawH);
      const rect = document.createElementNS(svgNS, "rect");
      rect.setAttribute("x", x);
      rect.setAttribute("y", padTop + chartH - barH);
      rect.setAttribute("width", barWidth);
      rect.setAttribute("height", barH);
      rect.setAttribute("fill", color);
      rect.setAttribute("class", "chart-bar");
      const title = document.createElementNS(svgNS, "title");
      title.textContent = tooltipText;
      rect.appendChild(title);
      svg.appendChild(rect);
    }

    sliced.forEach((item, idx) => {
      const groupCenterX = padLeft + idx * groupSlot + groupSlot / 2;
      const groupStartX = groupCenterX - groupTotalW / 2;
      const dateObj = parseLocalDate(item.date);
      const dateText = formatChartDate(dateObj);
      const dateLabelForTip = item.date || "Unknown date";

      appendBar(
        groupStartX,
        item.acurite_rain_in,
        "#4da3ff",
        dateLabelForTip + ": AcuRite " + (formatNumber(item.acurite_rain_in, 2) || "—") + " in"
      );

      appendBar(
        groupStartX + barWidth + barGap,
        item.nearby_station_rain_in,
        "#2dd4bf",
        dateLabelForTip + ": Nearby personal weather station (<1 mi) " + (formatNumber(item.nearby_station_rain_in, 2) || "—") + " in"
      );

      appendBar(
        groupStartX + (barWidth + barGap) * 2,
        item.kpie_in,
        "#fbbf24",
        dateLabelForTip + ": KPIE airport " + (formatNumber(item.kpie_in, 2) || "—") + " in"
      );

      // X-axis date labels (aligned to newest date, evenly spaced)
      if ((groupCount - 1 - idx) % labelStep === 0 && dateText) {
        const xLabel = document.createElementNS(svgNS, "text");
        xLabel.setAttribute("x", groupCenterX);
        xLabel.setAttribute("y", padTop + chartH + 20);
        xLabel.setAttribute("class", "axis-text");
        xLabel.setAttribute("text-anchor", "middle");
        xLabel.textContent = dateText;
        svg.appendChild(xLabel);
      }
    });

    container.appendChild(svg);
  }

  // 4. Render Day-by-Day Table
  function renderTable() {
    const tbody = document.getElementById("daily-tbody");
    if (!tbody) return;
    tbody.innerHTML = "";

    let items = state.daily;
    if (state.tableLimit !== "all") {
      const limit = parseInt(state.tableLimit, 10);
      if (Number.isFinite(limit) && limit > 0) {
        items = state.daily.slice(0, limit);
      }
    }

    if (items.length === 0) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 7;
      td.className = "table-placeholder";
      td.textContent = "No log records found.";
      tr.appendChild(td);
      tbody.appendChild(tr);
      return;
    }

    items.forEach((row) => {
      if (!row || typeof row !== "object") return;
      const tr = document.createElement("tr");

      // Skip trigger highlight rule: AcuRite > 0.10 in
      const isSkipTrigger =
        typeof row.acurite_rain_in === "number" &&
        Number.isFinite(row.acurite_rain_in) &&
        row.acurite_rain_in > 0.10;
      if (isSkipTrigger) {
        tr.classList.add("row-skip-trigger");
      }

      // Column 1: Date (local calendar date parse without timezone shift)
      const tdDate = document.createElement("td");
      tdDate.className = "col-date";
      tdDate.setAttribute("data-label", "Date");
      const dateObj = parseLocalDate(row.date);
      const timeEl = document.createElement("time");
      if (typeof row.date === "string" && row.date) {
        timeEl.setAttribute("datetime", row.date);
      }
      timeEl.textContent = formatFullDate(dateObj);
      tdDate.appendChild(timeEl);
      tr.appendChild(tdDate);

      // Column 2: AcuRite rain
      const tdAcurite = document.createElement("td");
      tdAcurite.className = "col-num";
      tdAcurite.setAttribute("data-label", "AcuRite Rain");
      const acuriteFmt = formatNumber(row.acurite_rain_in, 2);
      if (acuriteFmt !== null) {
        tdAcurite.textContent = acuriteFmt + " in";
      } else {
        tdAcurite.appendChild(createEmDash());
      }
      tr.appendChild(tdAcurite);

      // Column 3: Nearby personal weather station (<1 mi)
      const tdNearby = document.createElement("td");
      tdNearby.className = "col-num";
      tdNearby.setAttribute("data-label", "Nearby personal weather station (<1 mi)");
      const nearbyFmt = formatNumber(row.nearby_station_rain_in, 2);
      if (nearbyFmt !== null) {
        tdNearby.textContent = nearbyFmt + " in";
      } else {
        tdNearby.appendChild(createEmDash());
      }
      tr.appendChild(tdNearby);

      // Column 4: KPIE / KCLW / KTPA airports
      const tdAirports = document.createElement("td");
      tdAirports.className = "col-airport";
      tdAirports.setAttribute("data-label", "KPIE / KCLW / KTPA airports");
      const kpie = formatNumber(row.kpie_in, 2) || "—";
      const kclw = formatNumber(row.kclw_in, 2) || "—";
      const ktpa = formatNumber(row.ktpa_in, 2) || "—";
      tdAirports.textContent = kpie + " / " + kclw + " / " + ktpa;
      tr.appendChild(tdAirports);

      // Column 5: Pump ran
      const tdPump = document.createElement("td");
      tdPump.className = "col-pump";
      tdPump.setAttribute("data-label", "Pump Ran");
      if (row.pump_ran === true) {
        tdPump.textContent = "Yes";
      } else if (row.pump_ran === false) {
        tdPump.textContent = "No";
      } else {
        tdPump.appendChild(createEmDash());
      }
      tr.appendChild(tdPump);

      // Column 6: Minutes
      const tdMinutes = document.createElement("td");
      tdMinutes.className = "col-num";
      tdMinutes.setAttribute("data-label", "Minutes");
      if (typeof row.pump_minutes === "number" && Number.isFinite(row.pump_minutes)) {
        tdMinutes.textContent = String(row.pump_minutes);
      } else {
        tdMinutes.appendChild(createEmDash());
      }
      tr.appendChild(tdMinutes);

      // Column 7: Skipped & Reason
      const tdSkip = document.createElement("td");
      tdSkip.className = "col-skip";
      tdSkip.setAttribute("data-label", "Skipped & Reason");

      const badgeSpan = document.createElement("span");
      badgeSpan.className = "cell-skip-badge";

      if (row.skipped === true) {
        badgeSpan.classList.add("badge-skipped");
        badgeSpan.textContent = "Skipped";
      } else if (row.skipped === false) {
        badgeSpan.classList.add("badge-not-skipped");
        badgeSpan.textContent = "Not skipped";
      } else {
        badgeSpan.classList.add("badge-no-data");
        badgeSpan.appendChild(createEmDash());
      }
      tdSkip.appendChild(badgeSpan);

      if (typeof row.skip_reason === "string" && row.skip_reason.trim() !== "") {
        const reasonSpan = document.createElement("span");
        reasonSpan.className = "reason-text";
        reasonSpan.textContent = row.skip_reason;
        tdSkip.appendChild(reasonSpan);
      }

      if (typeof row.notes === "string" && row.notes.trim() !== "") {
        const notesSpan = document.createElement("span");
        notesSpan.className = "notes-text";
        notesSpan.textContent = row.notes;
        tdSkip.appendChild(notesSpan);
      }

      tr.appendChild(tdSkip);
      tbody.appendChild(tr);
    });
  }

  // 5. Event Listeners & UI Controls
  function setupControls() {
    // Chart Segment Buttons (7 / 14 / 30)
    const chartBtns = document.querySelectorAll(".segmented-control .segment-btn");
    chartBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        chartBtns.forEach((b) => {
          b.classList.remove("active");
          b.setAttribute("aria-pressed", "false");
        });
        btn.classList.add("active");
        btn.setAttribute("aria-pressed", "true");
        state.chartDays = parseInt(btn.getAttribute("data-days"), 10) || 14;
        renderChart();
      });
    });

    // Table Filter Buttons (All / 30 / 14 / 7)
    const tableBtns = document.querySelectorAll(".table-filter-btn");
    tableBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        tableBtns.forEach((b) => {
          b.classList.remove("active");
          b.setAttribute("aria-pressed", "false");
        });
        btn.classList.add("active");
        btn.setAttribute("aria-pressed", "true");
        state.tableLimit = btn.getAttribute("data-limit") || "all";
        renderTable();
      });
    });

    // Resize redraw (debounced) to keep SVG text and label density responsive
    let resizeTimer = null;
    window.addEventListener("resize", () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (state.daily.length > 0) {
          renderChart();
        }
      }, 150);
    });
  }

  // Initial Run
  document.addEventListener("DOMContentLoaded", () => {
    setupControls();
    loadCurrentConditions();
    loadDailyData();
  });
})();
