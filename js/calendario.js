const CLIENT_LIST_KEY = "wecom-cliente-nomi";
const monthPicker = document.querySelector("#month-picker");
const calendarGrid = document.querySelector("#calendar-grid");
const calendarTitle = document.querySelector("#calendar-title");

let currentUserId = null;
let monthEntries = [];
let detailDate = null;
let monthAbsences = new Map();
let currentEmployeeId = null;
const WORKDAYS_KEY = "wecom-giorni-lavorativi";

function readWorkdays() {
  try {
    const value = JSON.parse(localStorage.getItem(WORKDAYS_KEY));
    return Array.isArray(value) ? value.map(Number) : [1, 2, 3, 4, 5];
  } catch (_) {
    return [1, 2, 3, 4, 5];
  }
}

function readClientList() {
  try {
    const list = JSON.parse(localStorage.getItem(CLIENT_LIST_KEY) || "[]");
    return Array.isArray(list) ? list : [];
  } catch (_) {
    return [];
  }
}

function dayContextKey(date) {
  return `wecom-lavoro:${currentUserId}:${date}`;
}

function readDayContext(date) {
  try {
    return JSON.parse(localStorage.getItem(dayContextKey(date)) || "{}");
  } catch (_) {
    return {};
  }
}

function saveDayContext(date, context) {
  localStorage.setItem(dayContextKey(date), JSON.stringify(context));
}

function easterSunday(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

function isItalianHoliday(date) {
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const fixed = [
    [1, 1], [1, 6], [4, 25], [5, 1], [6, 2],
    [8, 15], [11, 1], [12, 7], [12, 8], [12, 25], [12, 26]
  ];
  if (fixed.some(([fixedMonth, fixedDay]) => month === fixedMonth && day === fixedDay)) {
    return true;
  }

  const easter = easterSunday(date.getFullYear());
  const easterMonday = new Date(easter);
  easterMonday.setDate(easter.getDate() + 1);
  return date.getFullYear() === easter.getFullYear()
    && date.getMonth() === easter.getMonth()
    && date.getDate() === easter.getDate()
    || date.getFullYear() === easterMonday.getFullYear()
      && date.getMonth() === easterMonday.getMonth()
      && date.getDate() === easterMonday.getDate();
}

function formatDuration(totalMinutes) {
  const minutes = Math.max(0, Math.floor(totalMinutes));
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (hours === 0) return `${remainder} min`;
  return `${hours}:${String(remainder).padStart(2, "0")} h`;
}

function entryDate(entry) {
  const value = entry.check_in || entry.check_out;
  if (!value) return "";
  return String(value).slice(0, 10);
}

function isLunchEntry(entry) {
  const motivation = String(entry.cod_motivazione || "");
  const justification = String(entry.giustificativo || "").toLowerCase();
  return motivation === "20" || justification.includes("pausa pranzo");
}

function entriesForDay(date) {
  return monthEntries.filter((entry) => entryDate(entry) === date);
}

function workedData(entries) {
  let minutes = 0;
  let locationName = "";

  for (const entry of entries) {
    if (isLunchEntry(entry)) continue;

    const effectiveHours = Number(entry.ore_effettive);
    const workedHours = Number(entry.worked_hours);
    if (Number.isFinite(effectiveHours) && effectiveHours > 0) {
      minutes += effectiveHours * 60;
    } else if (Number.isFinite(workedHours) && workedHours > 0) {
      minutes += workedHours * 60;
    }

    if (entry.work_center) locationName = entry.work_center;
  }

  return { minutes, locationName };
}

function absenceReason(entries) {
  for (const entry of entries) {
    let reason = "";
    for (const key of ["giustificativo", "motivo", "motivazione", "nome_motivazione", "assenza", "absence_name", "name"]) {
      if (entry[key]) {
        reason = String(entry[key]).trim();
        break;
      }
    }
    if (!reason && Array.isArray(entry.holiday_status_id) && entry.holiday_status_id[1]) {
      reason = String(entry.holiday_status_id[1]).trim();
    }
    if (!reason) continue;

    const lower = reason.toLowerCase();
    const isPresence = lower.includes("presenza") ||
      lower.includes("in servizio") ||
      String(entry.cod_motivazione || "") === "10";
    const isLunch = lower.includes("pausa pranzo") ||
      String(entry.cod_motivazione || "") === "20";
    if (!isPresence && !isLunch) return reason;
  }
  return "";
}

function isClientLocation(name) {
  return /^presso\s+il\s+cliente$/i.test(String(name || "").trim());
}

function calendarLocationName(locationName, context) {
  const name = String(locationName || "").trim();
  if (/^smartworking$/i.test(name)) return "Smart";
  if (isClientLocation(name)) {
    return context.clientName
      ? context.clientName.replace(/\s*\([^)]*\)/g, "").trim()
      : "Presso il cliente";
  }
  return name;
}

async function loadAbsences(year, month) {
  monthAbsences = new Map();
  try {
    const leavesEndpoint = await window.ApiConfig.endpoint("leaves");
    const response = await fetch(`${leavesEndpoint}?offset=0&order_by=date_from+desc`, {
      credentials: "include",
      cache: "no-store"
    });
    if (!response.ok) return;
    const rawText = await response.text();
    let payload = null;
    try {
      payload = JSON.parse(rawText);
    } catch (_) {
      const documentData = new DOMParser().parseFromString(rawText, "text/html");
      const script = documentData.querySelector("#__NEXT_DATA__");
      if (!script) return;
      payload = JSON.parse(script.textContent);
    }
    const leaves = payload?.props?.pageProps?.response ?? payload?.pageProps?.response;
    if (!Array.isArray(leaves)) return;

    for (const item of leaves) {
      if (item.type && item.type !== "leave") continue;
      if (item.state && item.state !== "validate") continue;
      const employeeIds = item.all_employee_ids || [];
      if (currentEmployeeId && !employeeIds.includes(currentEmployeeId)) continue;

      const customName = item.name ? String(item.name).trim() : "";
      const holidayName = Array.isArray(item.holiday_status_id)
        ? String(item.holiday_status_id[1] || "").trim()
        : "";
      const reason = customName || holidayName;
      if (!reason) continue;

      const start = String(item.date_from || "").slice(0, 10);
      const end = String(item.date_to || "").slice(0, 10);
      if (!start || !end) continue;

      let cursor = new Date(`${start}T12:00:00`);
      const last = new Date(`${end}T12:00:00`);
      while (cursor <= last) {
        const date = [
          cursor.getFullYear(),
          String(cursor.getMonth() + 1).padStart(2, "0"),
          String(cursor.getDate()).padStart(2, "0")
        ].join("-");
        if (String(date).startsWith(`${year}-${String(month).padStart(2, "0")}`)) {
          monthAbsences.set(date, reason);
        }
        cursor.setDate(cursor.getDate() + 1);
      }
    }
  } catch (_) {
    monthAbsences = new Map();
  }
}

function populateClientDatalist(datalist) {
  datalist.replaceChildren();
  for (const name of readClientList()) {
    const option = document.createElement("option");
    option.value = name;
    datalist.appendChild(option);
  }
}

function renderDetail(date, entries) {
  const data = workedData(entries);
  const context = readDayContext(date);
  const locationName = entries.length > 0
    ? (isClientLocation(data.locationName) ? "Presso il cliente" : data.locationName)
    : "Presso il cliente";
  if (!isClientLocation(locationName)) return;

  const modal = document.querySelector("#client-modal");
  const title = document.querySelector("#client-modal-title");
  title.textContent = `Cliente del ${date.split("-").reverse().join("/")}`;

  const modalInput = document.querySelector("#calendar-client-name");
  modalInput.value = context.clientName || "";
  populateClientDatalist(document.querySelector("#calendar-client-options"));

  const save = document.querySelector("#calendar-client-save");
  save.onclick = () => {
    const clientName = modalInput.value.trim();
    if (clientName) {
      const list = readClientList();
      const lower = clientName.toLocaleLowerCase("it");
      const existingIndex = list.findIndex((item) =>
        item.toLocaleLowerCase("it") === lower
      );
      if (existingIndex >= 0) list.splice(existingIndex, 1);
      list.unshift(clientName);
      localStorage.setItem(CLIENT_LIST_KEY, JSON.stringify(list.slice(0, 100)));
    }
    saveDayContext(date, {
      locationId: context.locationId || null,
      locationName,
      clientName
    });
    populateClientDatalist(document.querySelector("#calendar-client-options"));
    modal.hidden = true;
    const [savedYear, savedMonth] = date.split("-").map(Number);
    renderCalendar(savedYear, savedMonth);
  };

  modal.hidden = false;
  modalInput.focus();
}

function renderCalendar(year, month) {
  calendarGrid.replaceChildren();
  const monthName = new Intl.DateTimeFormat("it-IT", {
    month: "long",
    year: "numeric"
  }).format(new Date(year, month - 1, 1));
  calendarTitle.textContent = monthName.charAt(0).toUpperCase() + monthName.slice(1);

  const firstDay = new Date(year, month - 1, 1);
  const offset = (firstDay.getDay() + 6) % 7;
  for (let i = 0; i < offset; i++) {
    const empty = document.createElement("div");
    empty.className = "calendar-day empty";
    calendarGrid.appendChild(empty);
  }

  const daysInMonth = new Date(year, month, 0).getDate();
  for (let day = 1; day <= daysInMonth; day++) {
    const dateObject = new Date(year, month - 1, day);
    const date = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const entries = entriesForDay(date);
    const data = workedData(entries);
    const context = readDayContext(date);
    const worked = entries.length > 0 && data.minutes > 0;
    const locationName = data.locationName
      ? data.locationName
      : context.locationName;
    if (worked && data.locationName && !isClientLocation(data.locationName)) {
      if (context.locationName && isClientLocation(context.locationName) || context.clientName) {
        saveDayContext(date, {
          locationId: context.locationId || null,
          locationName: data.locationName,
          clientName: ""
        });
        context.clientName = "";
        context.locationName = data.locationName;
      }
    }
    const absence = worked
      ? ""
      : monthAbsences.get(date) || absenceReason(entries);
    const isRestDay = dateObject.getDay() === 0 ||
      dateObject.getDay() === 6 ||
      isItalianHoliday(dateObject);
    const isNonWorkingWeekday = !isRestDay &&
      !worked &&
      !absence &&
      !readWorkdays().includes(dateObject.getDay());
    const isPlannable = !isRestDay &&
      !worked &&
      !absence &&
      readWorkdays().includes(dateObject.getDay()) &&
      entries.length === 0;

    const card = document.createElement("button");
    card.type = "button";
    card.className = "calendar-day";
    if (isRestDay) {
      card.classList.add("rest-day");
    }
    if (worked) card.classList.add("worked");
    if (absence) card.classList.add("absence");
    if (isNonWorkingWeekday) card.classList.add("nonworking");
    if (isPlannable) card.classList.add("planned-client");

    const number = document.createElement("span");
    number.className = "calendar-day-number";
    number.textContent = String(day);
    card.appendChild(number);

    if (isPlannable) {
      if (context.locationName && isClientLocation(context.locationName)) {
        const plannedLocation = document.createElement("span");
        plannedLocation.className = "calendar-work-location";
        plannedLocation.textContent = context.clientName
          ? context.clientName.replace(/\s*\([^)]*\)/g, "").trim()
          : "Presso il cliente";
        card.appendChild(plannedLocation);
      }
      card.addEventListener("click", () => renderDetail(date, entries));
    }

    if (worked) {
      const duration = document.createElement("span");
      duration.className = "calendar-work-duration";
      duration.textContent = formatDuration(data.minutes);
      card.appendChild(duration);

      const location = document.createElement("span");
      location.className = "calendar-work-location";
      location.textContent = calendarLocationName(locationName, context);
      card.appendChild(location);

      card.addEventListener("click", () => renderDetail(date, entries));
    } else if (absence) {
      const reason = document.createElement("span");
      reason.className = "calendar-absence-reason";
      reason.textContent = absence;
      card.appendChild(reason);
    }

    calendarGrid.appendChild(card);
  }
}

async function loadMonth() {
  if (!currentUserId || !monthPicker.value) return;
  const [year, month] = monthPicker.value.split("-").map(Number);
  try {
    await loadAbsences(year, month);
    const presencesEndpoint = await window.ApiConfig.endpoint("presences");
    const response = await fetch(presencesEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      cache: "no-store",
      body: JSON.stringify({
        utente: currentUserId,
        data_checkin: `${year}-${String(month).padStart(2, "0")}`
      })
    });
    monthEntries = response.ok ? await response.json() : [];
    if (!Array.isArray(monthEntries)) monthEntries = [];
    renderCalendar(year, month);
  } catch (_) {
    monthEntries = [];
    renderCalendar(year, month);
  }
}

async function loadCalendarSession() {
  const sessionEndpoint = await window.ApiConfig.endpoint("auth", "session");
  return fetch(sessionEndpoint, { credentials: "include", cache: "no-store" });
}

loadCalendarSession()
  .then((response) => response.ok ? response.json() : null)
  .then((session) => {
    if (!session || !session.uid) {
      window.location.replace(window.appUrl("index.html"));
      return;
    }
    currentUserId = session.uid;
    const displayName = String(session.display_name || "")
      .replace(/\s*\(Ut portale\)\s*$/i, "")
      .trim();
    document.querySelector("#calendar-user-name").textContent = displayName;
    currentEmployeeId = session.employee_id || null;
    const now = new Date();
    monthPicker.value =
      `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    loadMonth();
  })
  .catch(() => window.location.replace(window.appUrl("index.html")));

monthPicker.addEventListener("change", loadMonth);

function moveMonth(offset) {
  if (!monthPicker.value) return;
  const [year, month] = monthPicker.value.split("-").map(Number);
  const nextDate = new Date(year, month - 1 + offset, 1);
  monthPicker.value =
    `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, "0")}`;
  loadMonth();
}

document.querySelector("#previous-month").addEventListener("click", () => {
  moveMonth(-1);
});

document.querySelector("#next-month").addEventListener("click", () => {
  moveMonth(1);
});

document.querySelector("#client-modal-close").addEventListener("click", () => {
  document.querySelector("#client-modal").hidden = true;
});

document.querySelector("#client-modal").addEventListener("click", (event) => {
  if (event.target === event.currentTarget) {
    event.currentTarget.hidden = true;
  }
});
