const form = document.querySelector("#login-form");
const email = document.querySelector("#email");
const password = document.querySelector("#password");
const error = document.querySelector("#error");
const submit = document.querySelector("#submit");
const showPassword = document.querySelector("#show-password");
const AUTH_EMAIL_KEY = "portale-auth-email";
const AUTH_PASSWORD_KEY = "portale-auth-password";
const CACHED_SESSION_KEY = "portale-cached-session";

async function performLogin(loginEmail, loginPassword, silent = false) {
  if (!silent) {
    submit.disabled = true;
    submit.textContent = "Accesso in corso...";
  }

  try {
    await window.ApiConfig.load();
    const csrfEndpoint = await window.ApiConfig.endpoint("auth", "csrf");
    const callbackEndpoint = await window.ApiConfig.endpoint("auth", "callback");
    const callbackUrl = await window.ApiConfig.callbackUrl();
    const csrfResponse = await fetch(csrfEndpoint, {
      credentials: "include",
      cache: "no-store"
    });
    if (!csrfResponse.ok) throw new Error("Impossibile inizializzare l'accesso.");

    const { csrfToken } = await csrfResponse.json();
    const body = new URLSearchParams({
      email: loginEmail,
      password: loginPassword,
      callbackUrl,
      csrfToken,
      json: "true"
    });

    const loginResponse = await fetch(callbackEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      credentials: "include",
      body
    });

    if (!loginResponse.ok) {
      if (loginResponse.status === 401 || loginResponse.status === 403) {
        localStorage.removeItem(AUTH_EMAIL_KEY);
        localStorage.removeItem(AUTH_PASSWORD_KEY);
        localStorage.removeItem(CACHED_SESSION_KEY);
      }
      localStorage.removeItem(AUTH_EMAIL_KEY);
      localStorage.removeItem(AUTH_PASSWORD_KEY);
      localStorage.removeItem(CACHED_SESSION_KEY);
      throw new Error("Credenziali non accettate.");
    }
    const result = await loginResponse.json();

    if (result.url && result.url.includes("dipendenti.we-com.it")) {
      localStorage.setItem(AUTH_EMAIL_KEY, loginEmail);
      localStorage.setItem(AUTH_PASSWORD_KEY, loginPassword);
      window.location.assign(window.appUrl("html/dashboard.html"));
      return true;
    }

    throw new Error("Credenziali non accettate.");
  } catch (cause) {
    const cachedSession = localStorage.getItem(CACHED_SESSION_KEY);
    if (silent && cachedSession) {
      window.location.assign(window.appUrl("html/dashboard.html"));
      return true;
    }
    if (!silent) {
      error.textContent =
        cause instanceof Error ? cause.message : "Accesso non riuscito.";
    }
    return false;
  } finally {
    if (!silent) {
      submit.disabled = false;
      submit.textContent = "Accedi";
    }
  }
}

showPassword.addEventListener("click", () => {
  const visible = password.type === "text";
  password.type = visible ? "password" : "text";
  showPassword.textContent = visible ? "Mostra" : "Nascondi";
  showPassword.setAttribute("aria-label", visible ? "Mostra password" : "Nascondi password");
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  error.textContent = "";

  if (!email.value.trim() || !password.value) {
    error.textContent = "Inserisci email e password.";
    return;
  }

  await performLogin(email.value.trim(), password.value);
});

const savedEmail = localStorage.getItem(AUTH_EMAIL_KEY);
const savedPassword = localStorage.getItem(AUTH_PASSWORD_KEY);
if (savedEmail && savedPassword) {
  performLogin(savedEmail, savedPassword, true);
}
