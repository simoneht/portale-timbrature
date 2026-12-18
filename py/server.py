import http.server
import json
import mimetypes
import ssl
import sys
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

HOST = "0.0.0.0"
PORT = 8443
ROOT = Path(__file__).resolve().parent
PROJECT_ROOT = ROOT.parent
HTML_ROOT = PROJECT_ROOT / "html"
UPSTREAM = "https://dipendenti.we-com.it"
BACKEND = "https://backend-dipendenti.we-com.it"
REMOTE_TLS = ssl.create_default_context()
CONFIG_FILE = PROJECT_ROOT / "api-config.json"
with CONFIG_FILE.open() as config_stream:
    API_CONFIG = json.load(config_stream)

MOCK_ENTRIES = {}
MOCK_CENTERS = [
    {"id": 1, "name": "Viterbo, Viale Fiume 125 B"},
    {"id": 2, "name": "Smartworking"},
    {"id": 3, "name": "Roma, Viale Caduti nella Guerra di Liberazione 446"},
    {"id": 4, "name": "Roma, Via dei Prefetti, 46/B"},
    {"id": 5, "name": "Giarre (CT), Strada 18, n. 8"},
    {"id": 8, "name": "Viterbo - ASL , Via Enrico Fermi 15"},
    {"id": 9, "name": "Hi. Tech srl - Sede 1"},
    {"id": 10, "name": "Presso il Cliente"},
    {"id": 11, "name": "Roma, Via Kenia, 21"},
]


class Handler(http.server.BaseHTTPRequestHandler):
    server_version = "WeComLocal/1.0"

    def send_json(self, status, payload, headers=None):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        if headers:
            for name, value in headers.items():
                self.send_header(name, value)
        self.end_headers()
        self.wfile.write(body)

    def mock_response(self):
        if not API_CONFIG.get("mockEnabled"):
            return False

        if self.path.startswith("/api/auth/csrf"):
            self.send_json(200, {"csrfToken": "mock-csrf-token"}, {
                "Set-Cookie": "__Host-next-auth.csrf-token=mock-csrf-token; Path=/; HttpOnly; Secure; SameSite=Lax"
            })
            return True

        if self.path.startswith("/api/auth/session"):
            self.send_json(200, {
                "user": {},
                "expires": "2099-12-31T23:59:59.000Z",
                "uid": 372,
                "employee_id": 656,
                "wecom_user_type": "employee",
                "display_name": "Simone Vitari (Ut Portale)",
                "company_name": "Hi. Tech Srl"
            })
            return True

        if self.path.startswith("/api/auth/callback/credentials"):
            length = int(self.headers.get("Content-Length", "0"))
            body = self.rfile.read(length).decode("utf-8") if length else ""
            if "email=" not in body or "password=" not in body:
                self.send_json(401, {"error": "Credenziali non accettate"})
                return True
            self.send_json(200, {"url": f"https://{API_CONFIG['real']['host']}/"}, {
                "Set-Cookie": "__Secure-next-auth.session-token=mock-session; Path=/; HttpOnly; Secure; SameSite=Lax"
            })
            return True

        if self.path.startswith("/api/auth/signout"):
            self.send_json(200, {"url": "/"})
            return True

        if self.path.startswith("/api/dati/centriLavoro"):
            self.send_json(200, MOCK_CENTERS)
            return True

        if self.path.startswith("/api/presenze/get"):
            length = int(self.headers.get("Content-Length", "0"))
            body = json.loads(self.rfile.read(length).decode("utf-8")) if length else {}
            key = str(body.get("data_checkin", ""))
            entries = MOCK_ENTRIES.get(key, [])
            self.send_json(200, entries)
            return True

        if self.path.startswith("/presenze/InsertPresenza") or self.path.startswith("/backend/"):
            length = int(self.headers.get("Content-Length", "0"))
            body = json.loads(self.rfile.read(length).decode("utf-8")) if length else {}
            timestamp = str(body.get("dataora", ""))
            date_key = f"{timestamp[0:4]}-{timestamp[4:6]}-{timestamp[6:8]}"
            center = next((item for item in MOCK_CENTERS if item["id"] == body.get("location_id")), None)
            center_name = center["name"] if center else ""
            reason = str(body.get("reason_id", "10"))
            tipo = str(body.get("tipo", "checkin"))
            entries = MOCK_ENTRIES.setdefault(date_key, [])

            if tipo == "checkin":
                entries.append({
                    "check_in": f"{date_key}T{timestamp[8:10]}:{timestamp[10:12]}:00Z",
                    "check_out": None,
                    "worked_hours": 0,
                    "work_center": center_name,
                    "giustificativo": "Presenza (In servizio)",
                    "ore_effettive": 0,
                    "cod_motivazione": reason,
                    "is_overtime": False,
                    "overtime_state": None
                })
            else:
                if reason == "20":
                    entries.append({
                        "check_in": f"{date_key}T{timestamp[8:10]}:{timestamp[10:12]}:00Z",
                        "check_out": None,
                        "worked_hours": 0,
                        "work_center": center_name,
                        "giustificativo": "Pausa Pranzo",
                        "ore_effettive": 0,
                        "cod_motivazione": "20",
                        "is_overtime": False,
                        "overtime_state": None
                    })
                elif reason == "10" and entries:
                    lunch = next((entry for entry in reversed(entries) if entry.get("cod_motivazione") == "20"), None)
                    if lunch:
                        lunch["check_out"] = f"{date_key}T{timestamp[8:10]}:{timestamp[10:12]}:00Z"
                    entries.append({
                        "check_in": f"{date_key}T{timestamp[8:10]}:{timestamp[10:12]}:00Z",
                        "check_out": None,
                        "worked_hours": 0,
                        "work_center": entries[0].get("work_center", "") if entries else center_name,
                        "giustificativo": "Presenza (In servizio)",
                        "ore_effettive": 0,
                        "cod_motivazione": "10",
                        "is_overtime": False,
                        "overtime_state": None
                    })
                else:
                    for entry in entries:
                        if entry.get("check_out") is None:
                            entry["check_out"] = f"{date_key}T{timestamp[8:10]}:{timestamp[10:12]}:00Z"

            self.send_json(200, {"ok": True})
            return True

        if "/leaves.json" in self.path:
            self.send_json(200, {
                "pageProps": {
                    "response": [
                        {
                            "id": 6871,
                            "name": "Visita medica",
                            "holiday_status_id": [29, "ROL - Permessi (H)"],
                            "date_from": "2026-12-15 08:00:00",
                            "date_to": "2026-12-15 17:00:00",
                            "state": "validate",
                            "all_employee_ids": [656],
                            "type": "leave"
                        }
                    ]
                }
            })
            return True

        return False

    def send_proxy_headers(self, response, body):
        self.send_response(response.status)
        for name, value in response.headers.items():
            lower = name.lower()
            if lower in ("content-length", "transfer-encoding", "connection", "content-security-policy"):
                continue
            if lower == "set-cookie":
                continue
            self.send_header(name, value)
        for cookie in response.headers.get_all("Set-Cookie", []):
            parts = [part.strip() for part in cookie.split(";")]
            cleaned = []
            for part in parts:
                if part.lower().startswith("domain="):
                    continue
                cleaned.append(part)
            self.send_header("Set-Cookie", "; ".join(cleaned))
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()

    def proxy(self):
        if self.mock_response():
            return

        length = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(length) if length else None
        headers = {}
        for name in ("Cookie", "User-Agent", "Accept", "Content-Type", "X-CSRF-Token"):
            value = self.headers.get(name)
            if value:
                headers[name] = value

        insert_path = API_CONFIG["api"]["insertPresence"]
        is_backend = (
            self.path.startswith("/backend/")
            or self.path.startswith(insert_path)
        )
        upstream = (
            f"https://{API_CONFIG['real']['backendHost']}"
            if is_backend
            else f"https://{API_CONFIG['real']['host']}"
        )
        upstream_path = (
            self.path[len("/backend"):]
            if self.path.startswith("/backend/")
            else self.path
        )
        request = Request(
            upstream + upstream_path,
            data=body,
            headers=headers,
            method=self.command,
        )

        try:
            response = urlopen(request, context=REMOTE_TLS, timeout=20)
            body = response.read()
            self.send_proxy_headers(response, body)
            self.wfile.write(body)
        except HTTPError as exc:
            body = exc.read()
            self.send_proxy_headers(exc, body)
            self.wfile.write(body)
        except URLError as exc:
            body = ("Errore di connessione al server remoto: " + str(exc.reason)).encode()
            self.send_response(502)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

    def route(self):
        if (
            self.path.startswith("/api/")
            or self.path.startswith("/backend/")
            or self.path.startswith("/_next/")
            or self.path.startswith("/leaves")
        ):
            self.proxy()
            return

        route = self.path.split("?", 1)[0]
        if route == "/":
            file_path = PROJECT_ROOT / "index.html"
        elif route == "/dashboard":
            file_path = HTML_ROOT / "dashboard.html"
        elif route in (
            "/calendario.html",
            "/clienti.html",
            "/giorni-lavorativi.html",
        ):
            file_path = HTML_ROOT / route.lstrip("/")
        else:
            file_path = (PROJECT_ROOT / route.lstrip("/")).resolve()
            if PROJECT_ROOT not in file_path.parents and file_path != PROJECT_ROOT:
                self.send_error(403)
                return
        if not file_path.is_file():
            self.send_error(404)
            return

        content = file_path.read_bytes()
        mime_type = mimetypes.guess_type(file_path.name)[0] or "application/octet-stream"
        self.send_response(200)
        self.send_header("Content-Type", mime_type)
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(content)

    do_GET = route
    do_HEAD = route
    do_POST = proxy
    do_PUT = proxy
    do_PATCH = proxy
    do_DELETE = proxy

    def log_message(self, format, *args):
        print(format % args)


if __name__ == "__main__":
    cert = PROJECT_ROOT / "crt" / "cert.pem"
    key = PROJECT_ROOT / "crt" / "key.pem"
    if not cert.is_file() or not key.is_file():
        print("Mancano cert.pem e key.pem. Generali prima con openssl.")
        sys.exit(1)

    httpd = http.server.ThreadingHTTPServer((HOST, PORT), Handler)
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.load_cert_chain(cert, key)
    httpd.socket = context.wrap_socket(httpd.socket, server_side=True)
    print(f"Pagina HTTPS locale: https://<IP-LAN>:{PORT}")
    httpd.serve_forever()
