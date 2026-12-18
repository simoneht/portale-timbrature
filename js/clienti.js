const CLIENT_LIST_KEY = "wecom-cliente-nomi";

const listElement = document.querySelector("#client-manager-list");
const addInput = document.querySelector("#new-client-name");
const addButton = document.querySelector("#add-client-button");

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
  writeClientList(list.slice(0, 100));
}

function renderClientManager() {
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
      writeClientList(readClientList().filter((item) => item !== name));
    });
    row.appendChild(remove);

    listElement.appendChild(row);
  });
}

addButton.addEventListener("click", () => {
  saveClientName(addInput.value);
  addInput.value = "";
  addInput.focus();
});

addInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    addButton.click();
  }
});

renderClientManager();
