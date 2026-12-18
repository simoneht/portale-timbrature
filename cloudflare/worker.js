const PAGES_BASE = "https://simoneht.github.io/portale-timbrature";
const APP_HOST = "dipendenti.we-com.it";
const BACKEND_HOST = "backend-dipendenti.we-com.it";

const STRIPPED_REQUEST_HEADERS = [
  "host",
  "cf-connecting-ip",
  "cf-ipcountry",
  "cf-ray",
  "cf-visitor",
  "x-forwarded-proto",
  "x-real-ip"
];

function resolveUpstream(pathname, search) {
  if (pathname.startsWith("/presenze/")) {
    return {
      isApi: true,
      host: BACKEND_HOST,
      url: `https://${BACKEND_HOST}${pathname}${search}`
    };
  }

  if (
    pathname.startsWith("/api/") ||
    pathname.startsWith("/_next/") ||
    pathname === "/leaves" ||
    pathname.startsWith("/leaves/")
  ) {
    return {
      isApi: true,
      host: APP_HOST,
      url: `https://${APP_HOST}${pathname}${search}`
    };
  }

  return {
    isApi: false,
    host: "simoneht.github.io",
    url: `${PAGES_BASE}${pathname}${search}`
  };
}

function buildApiHeaders(requestHeaders, targetHost) {
  const headers = new Headers(requestHeaders);
  for (const name of STRIPPED_REQUEST_HEADERS) {
    headers.delete(name);
  }
  headers.set("origin", `https://${targetHost}`);
  headers.set("referer", `https://${targetHost}/`);
  return headers;
}

function rewriteApiResponseHeaders(upstreamHeaders, workerOrigin) {
  const headers = new Headers(upstreamHeaders);
  headers.delete("set-cookie");

  const cookies = typeof upstreamHeaders.getSetCookie === "function"
    ? upstreamHeaders.getSetCookie()
    : [];
  for (const cookie of cookies) {
    const rewritten = cookie
      .replace(/;\s*domain=[^;]*/gi, "")
      .replace(/;\s*samesite=strict/gi, "; SameSite=Lax");
    headers.append("Set-Cookie", rewritten);
  }

  const location = headers.get("location");
  if (location) {
    headers.set(
      "location",
      location
        .replace(`https://${APP_HOST}`, workerOrigin)
        .replace(`https://${BACKEND_HOST}`, workerOrigin)
    );
  }

  return headers;
}

export default {
  async fetch(request, env) {
    const requestUrl = new URL(request.url);
    const target = resolveUpstream(requestUrl.pathname, requestUrl.search);

    if (!target.isApi) {
      if (env && env.ASSETS) {
        return env.ASSETS.fetch(request);
      }
      const staticResponse = await fetch(target.url, {
        method: request.method,
        redirect: "follow",
        cf: { cacheTtl: 0 }
      });
      return new Response(staticResponse.body, {
        status: staticResponse.status,
        statusText: staticResponse.statusText,
        headers: staticResponse.headers
      });
    }

    const init = {
      method: request.method,
      headers: buildApiHeaders(request.headers, target.host),
      redirect: "manual",
      cf: { cacheTtl: 0 }
    };
    if (request.method !== "GET" && request.method !== "HEAD") {
      init.body = request.body;
    }

    const upstream = await fetch(target.url, init);
    const responseHeaders = rewriteApiResponseHeaders(upstream.headers, requestUrl.origin);

    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders
    });
  }
};
