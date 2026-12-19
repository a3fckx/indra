// Read-only access to a Freva Data Browser (the GEMS instance by default).
// Searches are always explicit: metadata calls return facet counts; URI calls
// stop after the requested number of lines instead of draining a multi-million
// row response.

const API = "https://gems.dkrz.de/api/freva-nextgen/databrowser";
const FLAVOURS = new Set([
  "freva",
  "cmip6",
  "cmip5",
  "cordex",
  "user",
  "nextgems",
]);
const MAX_URIS = 200;

function checkFlavour(flavour) {
  if (!FLAVOURS.has(flavour)) {
    throw new Error("Unknown GEMS flavour: " + flavour);
  }
}

function filterParams(filters) {
  if (!filters || typeof filters !== "object" || Array.isArray(filters)) {
    throw new TypeError("GEMS filters must be an object");
  }
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (!/^[a-z][a-z0-9_-]*$/i.test(key)) {
      throw new Error("Invalid GEMS filter: " + key);
    }
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item === undefined || item === null || item === "") continue;
      if (!["string", "number", "boolean"].includes(typeof item)) {
        throw new TypeError(
          "GEMS filter values must be strings, numbers or booleans",
        );
      }
      params.append(key, String(item));
    }
  }
  return params;
}

// Freva returns facets as [name, count, name, count, ...]. Keep names and counts
// together so callers cannot accidentally pair the wrong values.
export function facetPairs(flat) {
  const pairs = [];
  for (let i = 0; i + 1 < (flat?.length || 0); i += 2) {
    pairs.push({ value: String(flat[i]), count: Number(flat[i + 1]) });
  }
  return pairs;
}

function queryUrl(kind, flavour, filters) {
  const query = filterParams(filters).toString();
  return `${API}/${kind}/${flavour}/uri${query ? "?" + query : ""}`;
}

async function checked(response, what) {
  if (!response.ok) {
    throw new Error(
      `GEMS ${what} failed (${response.status} ${response.statusText || "request failed"})`,
    );
  }
  return response;
}

export async function gemsOverview({ fetchImpl = fetch, signal } = {}) {
  const response = await checked(
    await fetchImpl(`${API}/overview`, {
      signal,
      headers: { accept: "application/json" },
    }),
    "overview",
  );
  const data = await response.json();
  return { flavours: data.flavours || [], attributes: data.attributes || {} };
}

// Counts and facet values for a constrained search. This does not return files
// or download any climate data.
export async function gemsMetadata(
  filters = {},
  { flavour = "nextgems", fetchImpl = fetch, signal } = {},
) {
  checkFlavour(flavour);
  const response = await checked(
    await fetchImpl(queryUrl("metadata-search", flavour, filters), {
      signal,
      headers: { accept: "application/json" },
    }),
    "metadata search",
  );
  const data = await response.json();
  return {
    total: Number(data.total_count) || 0,
    facets: Object.fromEntries(
      Object.entries(data.facets || {}).map(([key, values]) => [
        key,
        facetPairs(values),
      ]),
    ),
    primary: data.primary_facets || [],
  };
}

// Resolve a search to at most `limit` provider URIs. At least one facet is
// required: an unfiltered GEMS search has more than eleven million objects.
// The stream is cancelled as soon as the cap is known to be exceeded.
export async function gemsUris(
  filters = {},
  { flavour = "nextgems", limit = 20, fetchImpl = fetch, signal } = {},
) {
  checkFlavour(flavour);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_URIS) {
    throw new Error(`GEMS URI limit must be an integer from 1 to ${MAX_URIS}`);
  }
  const params = filterParams(filters);
  if ([...params.keys()].length === 0) {
    throw new Error(
      "A constrained GEMS search is required before listing URIs",
    );
  }
  const response = await checked(
    await fetchImpl(`${API}/data-search/${flavour}/uri?${params}`, {
      signal,
      headers: { accept: "text/plain" },
    }),
    "data search",
  );
  if (!response.body) throw new Error("GEMS data search returned no body");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const uris = [];
  let buffer = "";
  let truncated = false;

  try {
    while (uris.length <= limit) {
      const { value, done } = await reader.read();
      if (done) {
        buffer += decoder.decode();
        break;
      }
      buffer += decoder.decode(value, { stream: true });
      let newline;
      while ((newline = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        if (!line) continue;
        if (uris.length < limit) uris.push(line);
        else {
          truncated = true;
          break;
        }
      }
      if (truncated) break;
    }
    if (!truncated && buffer.trim()) {
      if (uris.length < limit) uris.push(buffer.trim());
      else truncated = true;
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  return { uris, truncated };
}
