import test from "node:test";
import assert from "node:assert/strict";
import {
  facetPairs,
  gemsMetadata,
  gemsOverview,
  gemsUris,
} from "../service/gems.mjs";

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

test("facet pairs keep values beside their counts", () => {
  assert.deepEqual(facetPairs(["tas", 20, "pr", 11]), [
    { value: "tas", count: 20 },
    { value: "pr", count: 11 },
  ]);
  assert.deepEqual(facetPairs(undefined), []);
});

test("metadata search encodes filters and compacts facet counts", async () => {
  let requested = "";
  const fetchImpl = async (url) => {
    requested = url;
    return json({
      total_count: 3,
      facets: { variable_id: ["tas", 3, "pr", 2] },
      primary_facets: ["project", "variable_id"],
    });
  };
  const result = await gemsMetadata(
    {
      project: "waterpark",
      experiment_id: "nextgems",
      variable_id: ["tas", "pr"],
      empty: "",
    },
    { fetchImpl },
  );
  const url = new URL(requested);
  assert.equal(
    url.pathname,
    "/api/freva-nextgen/databrowser/metadata-search/nextgems/uri",
  );
  assert.equal(url.searchParams.get("project"), "waterpark");
  assert.deepEqual(url.searchParams.getAll("variable_id"), ["tas", "pr"]);
  assert.equal(url.searchParams.has("empty"), false);
  assert.deepEqual(result, {
    total: 3,
    facets: {
      variable_id: [
        { value: "tas", count: 3 },
        { value: "pr", count: 2 },
      ],
    },
    primary: ["project", "variable_id"],
  });
});

test("overview returns the provider flavours and their attributes", async () => {
  const result = await gemsOverview({
    fetchImpl: async () =>
      json({
        flavours: ["freva", "nextgems"],
        attributes: { nextgems: ["variable_id"] },
      }),
  });
  assert.deepEqual(result, {
    flavours: ["freva", "nextgems"],
    attributes: { nextgems: ["variable_id"] },
  });
});

test("URI search caps its stream and reports that more rows exist", async () => {
  let requested = "";
  const result = await gemsUris(
    { project: "waterpark", experiment_id: "nextgems" },
    {
      limit: 2,
      fetchImpl: async (url) => {
        requested = url;
        return new Response(
          "https://example.test/a.zarr\nhttps://example.test/b.zarr\nhttps://example.test/c.zarr\n",
        );
      },
    },
  );
  const url = new URL(requested);
  assert.equal(
    url.pathname,
    "/api/freva-nextgen/databrowser/data-search/nextgems/uri",
  );
  assert.equal(url.searchParams.get("project"), "waterpark");
  assert.deepEqual(result, {
    uris: ["https://example.test/a.zarr", "https://example.test/b.zarr"],
    truncated: true,
  });
});

test("URI search does not claim truncation when the stream ends at the cap", async () => {
  const result = await gemsUris(
    { project: "waterpark" },
    {
      limit: 2,
      fetchImpl: async () =>
        new Response(
          "https://example.test/a.zarr\nhttps://example.test/b.zarr\n",
        ),
    },
  );
  assert.deepEqual(result, {
    uris: ["https://example.test/a.zarr", "https://example.test/b.zarr"],
    truncated: false,
  });
});

test("URI search refuses an unfiltered multi-million-row request", async () => {
  let called = false;
  await assert.rejects(
    gemsUris(
      {},
      {
        fetchImpl: async () => {
          called = true;
        },
      },
    ),
    /constrained GEMS search/,
  );
  assert.equal(called, false);
});

test("invalid flavours, limits and HTTP failures are rejected", async () => {
  await assert.rejects(
    gemsMetadata({}, { flavour: "cmip7" }),
    /Unknown GEMS flavour/,
  );
  await assert.rejects(
    gemsUris({ project: "waterpark" }, { limit: 0 }),
    /limit/,
  );
  await assert.rejects(
    gemsUris({ project: "waterpark" }, { limit: 201 }),
    /limit/,
  );
  await assert.rejects(
    gemsUris(
      { project: "waterpark" },
      {
        fetchImpl: async () =>
          new Response("nope", { status: 503, statusText: "Unavailable" }),
      },
    ),
    /GEMS data search failed \(503 Unavailable\)/,
  );
});
