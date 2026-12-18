let currentUserId = null;
let currentAttendanceDate = null;
let workedTodayTimer = null;
let serviceTimer = null;
let lunchTimer = null;

const CLIENT_LIST_KEY = "wecom-cliente-nomi";

function attendanceContextKey() {
  return `wecom-lavoro:${currentUserId}:${currentAttendanceDate}`;
}

function readDayContext() {
  try {
    return JSON.parse(localStorage.getItem(attendanceContextKey()) || "{}");
  } catch (_) {
    return {};
  }
}

function saveDayContext(context) {
  localStorage.setItem(attendanceContextKey(), JSON.stringify(context));
}

function readClientList() {
  try {
    const list = JSON.parse(localStorage.getItem(CLIENT_LIST_KEY) || "[]");
    return Array.isArray(list) ? list : [];
  } catch (_) {
    return [];
  }
}

function writeClientList(list) {
  localStorage.setItem(CLIENT_LIST_KEY, JSON.stringify(list));
  populateClientSuggestions();
  renderClientManager();
}

function saveClientName(name) {
  const normalized = name.trim();
  if (!normalized) return;
  const list = readClientList();
  const existing = list.findIndex((item) =>
    item.toLocaleLowerCase("it") === normalized.toLocaleLowerCase("it")
  );
  if (existing >= 0) list.splice(existing, 1);
  list.unshift(normalized);
  localStorage.setItem(CLIENT_LIST_KEY, JSON.stringify(list.slice(0, 100)));
}

function populateClientSuggestions() {
  const datalist = document.querySelector("#client-options");
  datalist.replaceChildren();
  for (const name of readClientList()) {
    const option = document.createElement("option");
    option.value = name;
    datalist.appendChild(option);
  }
}

function isClientLocation(name) {
  return /^presso\s+il\s+cliente$/i.test(String(name || "").trim());
}

function renderClientManager() {
  const listElement = document.querySelector("#client-manager-list");
  if (!listElement) return;
  listElement.replaceChildren();

  readClientList().forEach((name, index) => {
    const row = document.createElement("div");
    row.className = "client-manager-item";

    const label = document.createElement("span");
    label.className = "client-manager-name";
    label.textContent = name;
    row.appendChild(label);

    const up = document.createElement("button");
    up.type = "button";
    up.textContent = "↑";
    up.setAttribute("aria-label", `Sposta ${name} in alto`);
    up.disabled = index === 0;
    up.addEventListener("click", () => {
      const list = readClientList();
      [list[index - 1], list[index]] = [list[index], list[index - 1]];
      writeClientList(list);
    });
    row.appendChild(up);

    const down = document.createElement("button");
    down.type = "button";
    down.textContent = "↓";
    down.setAttribute("aria-label", `Sposta ${name} in basso`);
    down.disabled = index === readClientList().length - 1;
    down.addEventListener("click", () => {
      const list = readClientList();
      [list[index], list[index + 1]] = [list[index + 1], list[index]];
      writeClientList(list);
    });
    row.appendChild(down);

    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "×";
    remove.setAttribute("aria-label", `Rimuovi ${name}`);
    remove.addEventListener("click", () => {
      const list = readClientList().filter((item) => item !== name);
      writeClientList(list);
    });
    row.appendChild(remove);

    listElement.appendChild(row);
  });
}

function exportWecomBackup() {
  const data = {};
  for (let index = 0; index < localStorage.length; index++) {
    const key = localStorage.key(index);
    if (key && key.startsWith("wecom-")) {
      data[key] = localStorage.getItem(key);
    }
  }
  return {
    text: JSON.stringify({
      app: "wecom-dipendenti",
      exportedAt: new Date().toISOString(),
      data
    }),
    fileName: "portale_timbrature.json"
  };
}

async function shareWecomBackup() {
  const status = document.querySelector("#backup-status");
  const backup = exportWecomBackup();
  const blob = new Blob([backup.text], { type: "application/json;charset=utf-8" });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = backup.fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  status.textContent = "Backup scaricato.";
}

async function importWecomBackup(file) {
  const status = document.querySelector("#backup-status");
  try {
    const backup = JSON.parse(await file.text());
    if (backup.app !== "wecom-dipendenti" ||
        !backup.data ||
        typeof backup.data !== "object") {
      throw new Error("File backup non valido.");
    }
    if (!window.confirm("Sostituire i dati locali con questo backup?")) return;

    const keysToRemove = [];
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index);
      if (key && key.startsWith("wecom-")) keysToRemove.push(key);
    }
    for (const key of keysToRemove) localStorage.removeItem(key);

    for (const [key, value] of Object.entries(backup.data)) {
      if (key.startsWith("wecom-") && typeof value === "string") {
        localStorage.setItem(key, value);
      }
    }

    status.textContent = "Backup ripristinato.";
    populateClientSuggestions();
  } catch (error) {
    status.textContent =
      error instanceof Error ? error.message : "Ripristino non riuscito.";
  }
}

function setupActionMenu() {
  const menuButton = document.querySelector("#menu-button");
  const menu = document.querySelector("#action-menu");

  menuButton.addEventListener("click", () => {
    const open = menu.hidden;
    menu.hidden = !open;
    menuButton.setAttribute("aria-expanded", String(open));
  });

  document.addEventListener("click", (event) => {
    if (!menu.hidden && !menu.contains(event.target) && !menuButton.contains(event.target)) {
      menu.hidden = true;
      menuButton.setAttribute("aria-expanded", "false");
    }
  });

  document.querySelector("#export-backup-button").addEventListener("click", shareWecomBackup);
  document.querySelector("#import-backup-button").addEventListener("click", () => {
    document.querySelector("#import-backup-file").click();
  });
  document.querySelector("#import-backup-file").addEventListener("change", (event) => {
    const file = event.target.files && event.target.files[0];
    if (file) importWecomBackup(file);
    event.target.value = "";
  });
}

setupActionMenu();
populateClientSuggestions();

    async function loadSession() {
      const endpoint = await window.ApiConfig.endpoint("auth", "session");
      return fetch(endpoint, { credentials: "include", cache: "no-store" });
    }

    loadSession()
      .then(async (response) => {
        if (!response.ok) throw new Error("Sessione remota non disponibile");
        return response.json();
      })
      .then((session) => {
        if (!session || !session.uid) {
          throw new Error("Sessione non valida");
        }
        localStorage.setItem("portale-cached-session", JSON.stringify(session));
        currentUserId = session.uid;
        const displayName = (session.display_name || "utente")
          .replace(/\s*\(Ut Portale\)\s*$/i, "")
          .trim();
        document.querySelector("#welcome").textContent = displayName;

        const companyName = (session.company_name || "")
          .trim()
          .toLowerCase();
        const companyLogo = document.querySelector("#company-logo");
        if (companyName === "hi. tech srl") {
          companyLogo.src = "/img/logo-hitech.png";
          companyLogo.alt = "Hi. Tech";
          companyLogo.hidden = false;
        } else {
          companyLogo.removeAttribute("src");
          companyLogo.hidden = true;
        }

        loadAttendance(session.uid);
      })
      .catch(() => {
        let cached = null;
        try {
          cached = JSON.parse(localStorage.getItem("portale-cached-session") || "null");
        } catch (_) {}
        if (!cached || !cached.uid) {
          window.location.replace("/");
          return;
        }
        currentUserId = cached.uid;
        const displayName = (cached.display_name || "utente")
          .replace(/\s*\(Ut Portale\)\s*$/i, "")
          .trim();
        document.querySelector("#welcome").textContent = displayName;
        const companyName = (cached.company_name || "").trim().toLowerCase();
        const companyLogo = document.querySelector("#company-logo");
        if (companyName === "hi. tech srl") {
          companyLogo.src = "/img/logo-hitech.png";
          companyLogo.alt = "Hi. Tech";
          companyLogo.hidden = false;
        } else {
          companyLogo.removeAttribute("src");
          companyLogo.hidden = true;
        }
        loadAttendance(cached.uid);
      });

    async function loadAttendance(userId) {
      const today = new Date();
      const date = [
        today.getFullYear(),
        String(today.getMonth() + 1).padStart(2, "0"),
        String(today.getDate()).padStart(2, "0")
      ].join("-");
      currentAttendanceDate = date;

      try {
        const presencesEndpoint = await window.ApiConfig.endpoint("presences");
        const response = await fetch(presencesEndpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          cache: "no-store",
          body: JSON.stringify({
            utente: userId,
            data_checkin: date
          })
        });
        if (!response.ok) throw new Error("Presenze non disponibili");
        const entries = await response.json();
        localStorage.setItem(
          `portale-presenze:${userId}:${date}`,
          JSON.stringify(entries)
        );
        renderAttendance(Array.isArray(entries) ? entries : []);
      } catch (_) {
        let cachedEntries = null;
        try {
          cachedEntries = JSON.parse(
            localStorage.getItem(`portale-presenze:${userId}:${date}`) || "null"
          );
        } catch (_) {}
        if (Array.isArray(cachedEntries)) {
          renderAttendance(cachedEntries);
        } else {
          clearLiveTimers();
          document.querySelector("#worked-today-row").hidden = true;
          document.querySelector("#lunch-row").hidden = true;
          document.querySelector("#checkin-form").hidden = true;
          document.querySelector("#attendance-actions").hidden = true;
          document.querySelector("#lunch-end-actions").hidden = true;
          document.querySelector("#work-context").hidden = true;
          document.querySelector("#service-row").hidden = false;
          document.querySelector("#worked-label").textContent = "Stato";
          document.querySelector("#worked-time").textContent = "Fuori servizio";
        }
      }
    }

    function parseApiTime(value) {
      if (!value) return null;
      const parsed = new Date(value);
      return Number.isNaN(parsed.getTime()) ? null : parsed;
    }

    function formatDuration(totalMinutes) {
      const minutes = Math.max(0, Math.floor(totalMinutes));
      const hours = Math.floor(minutes / 60);
      const remainder = minutes % 60;
      if (hours === 0) return `${remainder} min`;
      return `${hours}:${String(remainder).padStart(2, "0")} h`;
    }

    function clearLiveTimers() {
      if (workedTodayTimer) clearInterval(workedTodayTimer);
      if (serviceTimer) clearInterval(serviceTimer);
      if (lunchTimer) clearInterval(lunchTimer);
      workedTodayTimer = null;
      serviceTimer = null;
      lunchTimer = null;
    }

    function startServiceTimer(entries) {
      if (serviceTimer) clearInterval(serviceTimer);
      const update = () => {
        document.querySelector("#worked-time").textContent =
          formatDuration(calculateWorkedMinutes(entries, new Date()));
      };
      update();
      serviceTimer = setInterval(update, 1000);
    }

    function startLunchTimer(checkIn) {
      if (lunchTimer) clearInterval(lunchTimer);
      const update = () => {
        const elapsed = (new Date() - checkIn) / 60000;
        document.querySelector("#lunch-time").textContent =
          formatDuration(elapsed);
      };
      update();
      lunchTimer = setInterval(update, 1000);
    }

    function calculateWorkedMinutes(entries, now) {
      let minutes = 0;

      for (const entry of entries) {
        const motivation = String(entry.cod_motivazione || "");
        const justification = String(entry.giustificativo || "").toLowerCase();
        const isLunch = motivation === "20" || justification.includes("pausa pranzo");
        if (isLunch) continue;

        const checkIn = parseApiTime(entry.check_in);
        const checkOut = parseApiTime(entry.check_out);
        if (checkIn && checkOut && checkOut >= checkIn) {
          minutes += (checkOut - checkIn) / 60000;
        } else if (checkIn && !checkOut) {
          const activeLunch = entries.some((item) => {
            const itemMotivation = String(item.cod_motivazione || "");
            const itemText = String(item.giustificativo || "").toLowerCase();
            return (itemMotivation === "20" || itemText.includes("pausa pranzo")) &&
              !item.check_out;
          });
          if (!activeLunch && checkIn <= now) {
            minutes += (now - checkIn) / 60000;
          }
        }
      }

      return Math.max(0, minutes);
    }

    function startWorkedTodayTimer(entries) {
      if (workedTodayTimer) clearInterval(workedTodayTimer);
      if (!Array.isArray(entries) || entries.length === 0) return;

      const update = () => {
        document.querySelector("#worked-today").textContent =
          formatDuration(calculateWorkedMinutes(entries, new Date()));
      };
      update();
      workedTodayTimer = setInterval(update, 60000);
    }

    async function setupWorkContext(currentLocationName) {
      const workContext = document.querySelector("#work-context");
      const select = document.querySelector("#current-work-center");
      const clientContext = document.querySelector("#client-context");
      const clientInput = document.querySelector("#client-name");
      const saveButton = document.querySelector("#save-context-button");
      workContext.hidden = false;
      select.disabled = true;
      select.onchange = null;

      populateClientSuggestions();
      if (select.options.length === 0) {
        try {
          const centersEndpoint = await window.ApiConfig.endpoint("centers");
          const response = await fetch(centersEndpoint, {
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            cache: "no-store"
          });
          if (!response.ok) throw new Error();
          const centers = await response.json();
          const sorted = [...centers].sort((a, b) =>
            (a.name || "").localeCompare(b.name || "", "it", { sensitivity: "base" })
          );
          for (const center of sorted) {
            const option = document.createElement("option");
            option.value = String(center.id);
            option.textContent = center.name;
            select.appendChild(option);
          }
        } catch (_) {
          workContext.hidden = true;
          return;
        }
      }

      const dayContext = readDayContext();
      let selectedName = currentLocationName || dayContext.locationName;
      if (currentLocationName && !isClientLocation(currentLocationName) &&
          dayContext.clientName) {
        saveDayContext({
          locationId: null,
          locationName: currentLocationName,
          clientName: ""
        });
        dayContext.clientName = "";
        dayContext.locationName = currentLocationName;
      }
      let selectedOption = [...select.options].find((option) =>
        option.textContent === selectedName
      );
      if (selectedOption) select.value = selectedOption.value;

      selectedName = select.options[select.selectedIndex]?.textContent || selectedName;
      clientInput.value = dayContext.clientName || "";
      clientContext.hidden = !isClientLocation(selectedName);
      saveButton.disabled = !clientInput.value.trim();

      clientInput.oninput = () => {
        saveButton.disabled = !clientInput.value.trim();
      };

      select.onchange = () => {
        const name = select.options[select.selectedIndex]?.textContent || "";
        clientContext.hidden = !isClientLocation(name);
      };

      saveButton.onclick = () => {
        const name = select.options[select.selectedIndex]?.textContent || "";
        const clientName = clientInput.value.trim();
        if (isClientLocation(name) && clientName) saveClientName(clientName);
        const context = {
          locationId: Number(select.value),
          locationName: name,
          clientName: isClientLocation(name) ? clientName : ""
        };
        saveDayContext(context);
        clientContext.hidden = !isClientLocation(name);
        populateClientSuggestions();
      };
    }

    function renderAttendance(entries) {
      const now = new Date();
      let workedMinutes = 0;
      let activeLunch = null;
      let isCurrentlyInService = false;
      let lunchAlreadyTaken = false;
      let currentLocationName = "";
      document.querySelector("#worked-today-row").hidden = true;

      if (entries.length === 0) {
        clearLiveTimers();
        document.querySelector("#worked-today-row").hidden = true;
        document.querySelector("#service-row").hidden = false;
        document.querySelector("#worked-label").textContent = "Stato";
        document.querySelector("#worked-time").textContent = "Fuori servizio";
        document.querySelector("#lunch-row").hidden = true;
        showCheckInForm();
        document.querySelector("#attendance-actions").hidden = true;
        document.querySelector("#lunch-end-actions").hidden = true;
        document.querySelector("#work-context").hidden = true;
        return;
      }

      const plannedAbsences = entries
        .map((entry) => {
          let motivation = String(entry.giustificativo || "").trim();
          if (!motivation) {
            for (const key of ["motivo", "motivazione", "nome_motivazione", "assenza", "absence_name", "name"]) {
              if (entry[key]) {
                motivation = String(entry[key]).trim();
                break;
              }
            }
          }
          if (!motivation && Array.isArray(entry.holiday_status_id) && entry.holiday_status_id[1]) {
            motivation = String(entry.holiday_status_id[1]).trim();
          }
          if (!motivation) return "";

          const lower = motivation.toLowerCase();
          const isPresence = lower.includes("presenza") ||
            lower.includes("in servizio") ||
            String(entry.cod_motivazione || "") === "10";
          const isLunch = lower.includes("pausa pranzo") ||
            String(entry.cod_motivazione || "") === "20";
          const hasWorkTime = entry.check_in || entry.check_out;
          return !isPresence && !isLunch && !hasWorkTime ? motivation : "";
        })
        .filter(Boolean);

      if (plannedAbsences.length > 0) {
        clearLiveTimers();
        document.querySelector("#service-row").hidden = true;
        document.querySelector("#worked-today-row").hidden = true;
        document.querySelector("#worked-time").textContent = plannedAbsences[0];
        document.querySelector("#lunch-row").hidden = true;
        document.querySelector("#checkin-form").hidden = true;
        document.querySelector("#attendance-actions").hidden = true;
        document.querySelector("#lunch-end-actions").hidden = true;
        document.querySelector("#work-context").hidden = true;
        return;
      }

      const sortedEntries = [...entries].sort((a, b) =>
        parseApiTime(a.check_in || 0) - parseApiTime(b.check_in || 0)
      );
      const latestEntry = sortedEntries[sortedEntries.length - 1];
      isCurrentlyInService = Boolean(
        latestEntry && latestEntry.check_in && !latestEntry.check_out
      );
      currentLocationName = String(latestEntry && latestEntry.work_center || "");

      for (const entry of entries) {
        const motivation = String(entry.cod_motivazione || "");
        const justification = String(entry.giustificativo || "").toLowerCase();
        const isLunch = motivation === "20" || justification.includes("pausa pranzo");
        if (isLunch) lunchAlreadyTaken = true;

        const checkIn = parseApiTime(entry.check_in);
        const checkOut = parseApiTime(entry.check_out);

        if (isLunch) {
          if (checkIn && !checkOut) {
            activeLunch = checkIn;
          }
          continue;
        }

        if (checkIn && checkOut && checkOut >= checkIn) {
          workedMinutes += (checkOut - checkIn) / 60000;
        } else if (checkIn && !checkOut && checkIn <= now) {
          workedMinutes += Math.max(0, (now - checkIn) / 60000);
        }
      }

      const latestOpenWork = [...sortedEntries].reverse().find((entry) => {
        const reason = String(entry.cod_motivazione || "");
        const justification = String(entry.giustificativo || "").toLowerCase();
        const isLunch = reason === "20" || justification.includes("pausa pranzo");
        return !isLunch && entry.check_in && !entry.check_out;
      });

      const serviceRow = document.querySelector("#service-row");
      const workedTodayRow = document.querySelector("#worked-today-row");

      if (isCurrentlyInService && activeLunch) {
        if (serviceTimer) clearInterval(serviceTimer);
        serviceTimer = null;
        serviceRow.hidden = true;
        workedTodayRow.hidden = false;
        document.querySelector("#worked-today").textContent =
          formatDuration(calculateWorkedMinutes(entries, now));
        startWorkedTodayTimer(entries);
        startLunchTimer(activeLunch);
      } else if (isCurrentlyInService) {
        if (lunchTimer) clearInterval(lunchTimer);
        if (workedTodayTimer) clearInterval(workedTodayTimer);
        lunchTimer = null;
        workedTodayTimer = null;
        serviceRow.hidden = false;
        workedTodayRow.hidden = true;
        document.querySelector("#worked-label").textContent = "In servizio da";
        startServiceTimer(entries);
      } else {
        clearLiveTimers();
        serviceRow.hidden = false;
        document.querySelector("#worked-label").textContent = "Stato";
        document.querySelector("#worked-time").textContent = "Fuori servizio";
        if (workedMinutes > 0) {
          document.querySelector("#worked-today").textContent =
            formatDuration(workedMinutes);
          workedTodayRow.hidden = false;
        } else {
          workedTodayRow.hidden = true;
        }
      }
      document.querySelector("#worked-time").dataset.locationName = currentLocationName;

      const lunchRow = document.querySelector("#lunch-row");
      if (activeLunch) {
        document.querySelector("#lunch-time").textContent =
          formatDuration((now - activeLunch) / 60000);
        lunchRow.hidden = false;
      } else {
        lunchRow.hidden = true;
      }
      document.querySelector("#checkin-form").hidden = true;

      const actions = document.querySelector("#attendance-actions");
      const lunchEndActions = document.querySelector("#lunch-end-actions");
      const lunchButton = document.querySelector("#lunch-button");
      const checkoutButton = document.querySelector("#checkout-button");
      if (isCurrentlyInService) {
        document.querySelector("#worked-today-row").hidden = true;
        setupWorkContext(currentLocationName);
        if (activeLunch) {
          actions.hidden = true;
          lunchEndActions.hidden = false;
        } else {
          actions.hidden = false;
          lunchEndActions.hidden = true;
          lunchButton.dataset.mode = "start";
          lunchButton.textContent = "Pausa pranzo";
          lunchButton.disabled = lunchAlreadyTaken;
        }
        checkoutButton.disabled = false;
      } else {
        actions.hidden = true;
        lunchEndActions.hidden = true;
        document.querySelector("#work-context").hidden = true;
        showCheckInForm();
      }
    }

    async function showCheckInForm() {
      const form = document.querySelector("#checkin-form");
      form.hidden = false;
      populateClientSuggestions();

      const select = document.querySelector("#work-center");
      const otherSelect = document.querySelector("#other-work-center");
      const button = document.querySelector("#checkin-button");
      select.replaceChildren(new Option("Seleziona una sede di lavoro", ""));
      otherSelect.replaceChildren(new Option("Seleziona una sede", ""));
      document.querySelector("#other-center-container").hidden = true;
      document.querySelector("#checkin-client-context").hidden = true;
      button.disabled = true;
      button.textContent = "Inserisci timbratura di ingresso";

      try {
        const centersEndpoint = await window.ApiConfig.endpoint("centers");
        const response = await fetch(centersEndpoint, {
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          cache: "no-store"
        });
        if (!response.ok) throw new Error("Centri di lavoro non disponibili.");

        const centers = await response.json();
        const priority = (center) => {
          const name = (center.name || "").trim();
          if (/^presso\s+il\s+cliente$/i.test(name) || center.id === 10) return 0;
          if (/^smartworking$/i.test(name) || center.id === 2) return 1;
          if (/^hi\.\s*tech\b.*sede/i.test(name) || center.id === 9) return 2;
          return 3;
        };
        const sorted = [...centers].sort((a, b) => {
          const aPriority = priority(a);
          const bPriority = priority(b);
          if (aPriority !== bPriority) return aPriority - bPriority;
          if (aPriority === 3) {
            return (a.name || "").localeCompare(b.name || "", "it", { sensitivity: "base" });
          }
          return 0;
        });

        for (const center of sorted.filter((center) => priority(center) < 3)) {
          const option = document.createElement("option");
          option.value = String(center.id);
          option.textContent = center.name;
          select.appendChild(option);
        }

        const otherCenters = sorted.filter((center) => priority(center) === 3);
        if (otherCenters.length > 0) {
          const otherOption = document.createElement("option");
          otherOption.value = "other";
          otherOption.textContent = "Altre";
          select.appendChild(otherOption);

          for (const center of otherCenters) {
            const option = document.createElement("option");
            option.value = String(center.id);
            option.textContent = center.name;
            otherSelect.appendChild(option);
          }
        }

        select.onchange = () => {
          const isOther = select.value === "other";
          document.querySelector("#other-center-container").hidden = !isOther;
          otherSelect.required = isOther;
          otherSelect.value = "";
          button.disabled = isOther || !select.value;
          const selectedName = select.options[select.selectedIndex]?.textContent || "";
          document.querySelector("#checkin-client-context").hidden =
            !isClientLocation(selectedName);
          document.querySelector("#checkin-client-name").value =
            readDayContext().clientName || "";
        };

        otherSelect.onchange = () => {
          button.disabled = !otherSelect.value;
          const selectedName =
            otherSelect.options[otherSelect.selectedIndex]?.textContent || "";
          document.querySelector("#checkin-client-context").hidden =
            !isClientLocation(selectedName);
          document.querySelector("#checkin-client-name").value =
            readDayContext().clientName || "";
        };
      } catch (error) {
        document.querySelector("#checkin-error").textContent =
          error instanceof Error ? error.message : "Centri di lavoro non disponibili.";
      }
    }

    async function insertAttendance({ reasonId, actionLabel }) {
      const button = actionLabel === "lunch"
        ? document.querySelector("#lunch-button")
        : document.querySelector("#checkout-button");
      const error = document.querySelector("#attendance-error");
      error.textContent = "";
      button.disabled = true;
      const originalText = button.textContent;
      button.textContent = "Inserimento in corso...";

      try {
        const centersEndpoint = await window.ApiConfig.endpoint("centers");
        const centersResponse = await fetch(centersEndpoint, {
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          cache: "no-store"
        });
        if (!centersResponse.ok) throw new Error("Sede di lavoro non disponibile.");
        const centers = await centersResponse.json();

        const workedTime = document.querySelector("#worked-time");
        const currentLocationName = workedTime.dataset.locationName || "";
        const center = centers.find((item) =>
          item.name === currentLocationName
        );
        if (!center) throw new Error("Sede di lavoro non disponibile.");

        const now = new Date();
        const timestamp = [
          now.getFullYear(),
          String(now.getMonth() + 1).padStart(2, "0"),
          String(now.getDate()).padStart(2, "0"),
          String(now.getHours()).padStart(2, "0"),
          String(now.getMinutes()).padStart(2, "0")
        ].join("");

        const insertEndpoint = await window.ApiConfig.endpoint("insertPresence");
        const response = await fetch(insertEndpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            user_id: currentUserId,
            location_id: center.id,
            reason_id: String(reasonId),
            dataora: timestamp,
            tipo: "checkout"
          })
        });
        if (!response.ok) throw new Error("Timbratura non registrata.");
        await loadAttendance(currentUserId);
      } catch (cause) {
        error.textContent =
          cause instanceof Error ? cause.message : "Timbratura non registrata.";
        button.disabled = false;
        button.textContent = originalText;
      }
    }

    document.querySelector("#lunch-button").addEventListener("click", () => {
      insertAttendance({ reasonId: "20", actionLabel: "lunch" });
    });

    document.querySelector("#end-lunch-button").addEventListener("click", () => {
      insertAttendance({ reasonId: "10", actionLabel: "lunch" });
    });

    document.querySelector("#checkout-button").addEventListener("click", () => {
      insertAttendance({ reasonId: "100", actionLabel: "checkout" });
    });

    document.querySelector("#checkin-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const select = document.querySelector("#work-center");
      const otherSelect = document.querySelector("#other-work-center");
      const button = document.querySelector("#checkin-button");
      const error = document.querySelector("#checkin-error");
      error.textContent = "";

      if (!select.value) {
        error.textContent = "Seleziona una sede di lavoro.";
        return;
      }
      const locationId = select.value === "other" ? otherSelect.value : select.value;
      if (!locationId) {
        error.textContent = "Seleziona una sede.";
        return;
      }
      const locationName = select.value === "other"
        ? otherSelect.options[otherSelect.selectedIndex]?.textContent || ""
        : select.options[select.selectedIndex]?.textContent || "";
      const clientName = document.querySelector("#checkin-client-name").value.trim();
      if (isClientLocation(locationName) && clientName) saveClientName(clientName);
      saveDayContext({
        locationId: Number(locationId),
        locationName,
        clientName: isClientLocation(locationName) ? clientName : ""
      });
      if (!currentUserId) {
        error.textContent = "Sessione non disponibile.";
        return;
      }

      const now = new Date();
      const timestamp = [
        now.getFullYear(),
        String(now.getMonth() + 1).padStart(2, "0"),
        String(now.getDate()).padStart(2, "0"),
        String(now.getHours()).padStart(2, "0"),
        String(now.getMinutes()).padStart(2, "0")
      ].join("");

      button.disabled = true;
      button.textContent = "Inserimento in corso...";
      try {
        const insertEndpoint = await window.ApiConfig.endpoint("insertPresence");
        const response = await fetch(insertEndpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            user_id: currentUserId,
            location_id: Number(locationId),
            reason_id: "10",
            dataora: timestamp,
            tipo: "checkin"
          })
        });
        if (!response.ok) throw new Error("Timbratura non registrata.");
        await loadAttendance(currentUserId);
      } catch (cause) {
        error.textContent =
          cause instanceof Error ? cause.message : "Timbratura non registrata.";
        button.disabled = false;
        button.textContent = "Inserisci timbratura di ingresso";
      }
    });

    document.querySelector("#logout-button").addEventListener("click", async () => {
      const button = document.querySelector("#logout-button");
      button.disabled = true;
      try {
        const csrfEndpoint = await window.ApiConfig.endpoint("auth", "csrf");
        const csrfResponse = await fetch(csrfEndpoint, {
          credentials: "include",
          cache: "no-store"
        });
        const { csrfToken } = await csrfResponse.json();
        const signoutEndpoint = await window.ApiConfig.endpoint("auth", "signout");
        await fetch(signoutEndpoint, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          credentials: "include",
          body: new URLSearchParams({
            csrfToken,
            callbackUrl: "/",
            json: "true"
          })
        });
      } finally {
        localStorage.removeItem("portale-auth-email");
        localStorage.removeItem("portale-auth-password");
        localStorage.removeItem("portale-cached-session");
        window.location.replace("/");
      }
    });
