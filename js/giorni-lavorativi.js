const WORKDAYS_KEY = "wecom-giorni-lavorativi";
const defaultWorkdays = [1, 2, 3, 4, 5];
const inputs = document.querySelectorAll("#workdays-list input");

function readWorkdays() {
  try {
    const value = JSON.parse(localStorage.getItem(WORKDAYS_KEY));
    return Array.isArray(value) ? value.map(Number) : defaultWorkdays;
  } catch (_) {
    return defaultWorkdays;
  }
}

function saveWorkdays() {
  const selected = [...inputs]
    .filter((input) => input.checked)
    .map((input) => Number(input.value));
  localStorage.setItem(WORKDAYS_KEY, JSON.stringify(selected));
}

const workdays = readWorkdays();
for (const input of inputs) {
  input.checked = workdays.includes(Number(input.value));
  input.addEventListener("change", saveWorkdays);
}
