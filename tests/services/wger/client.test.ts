import {
  buildExerciseSearchParams,
  getWgerExerciseById,
  parseRetryAfter,
  searchWgerExercises,
  shouldRetryWgerRequest,
  WgerHttpError,
  WgerOfflineError,
  WgerSchemaError,
  WgerTimeoutError,
  WgerUnavailableError,
  wgerRetryDelay,
} from "@/services/wger/client";
import type { WgerExerciseInfoList } from "@/services/wger/types";

import exerciseInfo73 from "./fixtures/exerciseinfo-73.json";
import exerciseInfoPage from "./fixtures/exerciseinfo-page.json";

const EMPTY_PAGE: WgerExerciseInfoList = {
  count: 0,
  results: [],
};

type FetchMock = jest.Mock<Promise<Response>, [string, RequestInit?]>;

function jsonResponse(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(headers),
    json: async () => body,
  } as Response;
}

/** A body that isn't JSON at all, e.g. a proxy's HTML error page. */
function htmlResponse(): Response {
  return {
    ok: true,
    status: 200,
    headers: new Headers(),
    json: async () => JSON.parse("<html>"),
  } as Response;
}

let fetchMock: FetchMock;
const originalFetch = global.fetch;

beforeEach(() => {
  fetchMock = jest.fn<Promise<Response>, [string, RequestInit?]>(async () =>
    jsonResponse(EMPTY_PAGE),
  );
  global.fetch = fetchMock as unknown as typeof fetch;
});

afterEach(() => {
  global.fetch = originalFetch;
  jest.useRealTimers();
});

function requestedUrl(): URL {
  expect(fetchMock).toHaveBeenCalledTimes(1);
  return new URL(fetchMock.mock.calls[0][0]);
}

describe("searchWgerExercises URL", () => {
  // Review A2: `language__code` is ignored by /exerciseinfo/, so it isn't
  // sent; non-English exercises are dropped by the mapper instead.
  test("defaults to page 1, limit 20, and sends nothing else", async () => {
    await searchWgerExercises({});
    const url = requestedUrl();
    expect(url.origin + url.pathname).toBe(
      "https://wger.de/api/v2/exerciseinfo/",
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      offset: "0",
      limit: "20",
    });
  });

  test("turns page and limit into an offset and trims the query", async () => {
    await searchWgerExercises({ query: "  bench press ", page: 3, limit: 10 });
    const params = requestedUrl().searchParams;
    expect(params.get("offset")).toBe("20");
    expect(params.get("limit")).toBe("10");
    expect(params.get("name__search")).toBe("bench press");
  });

  test("ignores a blank query and non-positive page/limit", async () => {
    await searchWgerExercises({ query: "   ", page: 0, limit: -5 });
    const params = requestedUrl().searchParams;
    expect(params.has("name__search")).toBe(false);
    expect(params.get("offset")).toBe("0");
    expect(params.get("limit")).toBe("20");
  });

  test("sends a GET asking for JSON", async () => {
    await searchWgerExercises({});
    const init = fetchMock.mock.calls[0][1];
    expect(init?.method).toBe("GET");
    expect(init?.headers).toEqual({ accept: "application/json" });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  // Review H1: WGER's `__in` lookups take ONE comma-separated value; repeated
  // keys mean only the last one is applied. `muscles`/`equipment` are many-to-
  // many filters that accept repeated keys, and `equipment__in`/`muscles__in`
  // are not filters WGER's exerciseinfo endpoint understands at all.
  test("sends multiple categories as one comma-separated category__in (review H1)", async () => {
    await searchWgerExercises({ categoryIds: [10, 11] });
    const params = requestedUrl().searchParams;
    expect(params.getAll("category__in")).toEqual(["10,11"]);
  });

  test("sends muscles as repeated `muscles` keys (review H1)", async () => {
    await searchWgerExercises({ muscleIds: [4, 1] });
    const params = requestedUrl().searchParams;
    expect(params.getAll("muscles")).toEqual(["4", "1"]);
    expect(params.has("muscles__in")).toBe(false);
  });

  test("sends equipment as repeated `equipment` keys (review H1)", async () => {
    await searchWgerExercises({ equipmentIds: [3, 1] });
    const params = requestedUrl().searchParams;
    expect(params.getAll("equipment")).toEqual(["3", "1"]);
    expect(params.has("equipment__in")).toBe(false);
  });

  test("a single category is sent as category__in", async () => {
    await searchWgerExercises({ categoryIds: [10] });
    expect(requestedUrl().searchParams.getAll("category__in")).toEqual(["10"]);
  });

  test("combines every filter in one request (review H1)", async () => {
    await searchWgerExercises({
      query: "press",
      categoryIds: [11, 13],
      muscleIds: [2],
      equipmentIds: [1, 3],
    });
    const params = requestedUrl().searchParams;
    expect(params.get("name__search")).toBe("press");
    expect(params.getAll("category__in")).toEqual(["11,13"]);
    expect(params.getAll("muscles")).toEqual(["2"]);
    expect(params.getAll("equipment")).toEqual(["1", "3"]);
    expect(params.has("muscles__in")).toBe(false);
    expect(params.has("equipment__in")).toBe(false);
  });

  test("empty filter lists add no params", async () => {
    await searchWgerExercises({
      categoryIds: [],
      muscleIds: [],
      equipmentIds: [],
    });
    const params = requestedUrl().searchParams;
    expect([...params.keys()].sort()).toEqual(["limit", "offset"]);
  });
});

describe("buildExerciseSearchParams", () => {
  test("is the same query string the client sends", async () => {
    const request = {
      query: "row",
      page: 2,
      categoryIds: [12],
      muscleIds: [4, 1],
    };
    await searchWgerExercises(request);
    expect(requestedUrl().search.slice(1)).toBe(
      buildExerciseSearchParams(request).toString(),
    );
  });
});

describe("responses", () => {
  test("maps the response into a search page, paging from the requested page and count (A7)", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        count: 45,
        next: null,
        previous: null,
        results: [{ id: 7, translations: [{ language: 2, name: "Squat" }] }],
      }),
    );
    const page = await searchWgerExercises({ page: 2 });
    expect(page.total).toBe(45);
    // Offset 20 + limit 20 < 45, whatever `next` says.
    expect(page.nextPage).toBe(3);
    expect(page.items.map((item) => item.name)).toEqual(["Squat"]);
  });

  test("the last page has no next page", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ ...EMPTY_PAGE, count: 45 }));
    const page = await searchWgerExercises({ page: 3 });
    expect(page.nextPage).toBeNull();
  });

  test("getWgerExerciseById requests the detail URL", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        id: 42,
        translations: [{ language: 2, name: "Deadlift" }],
      }),
    );
    const exercise = await getWgerExerciseById(42);
    expect(requestedUrl().href).toBe("https://wger.de/api/v2/exerciseinfo/42/");
    expect(exercise?.wgerExerciseId).toBe(42);
  });

  test("an exercise with no English name is null, not another language's (A2)", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        id: 42,
        translations: [{ language: 4, name: "Kreuzheben" }],
      }),
    );
    await expect(getWgerExerciseById(42)).resolves.toBeNull();
  });

  test("an HTTP error is a WgerHttpError with its status, not an offline error (A5)", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({}, 503));
    const result = searchWgerExercises({});
    await expect(result).rejects.toThrow("WGER request failed (503)");
    await expect(result).rejects.toBeInstanceOf(WgerHttpError);
    await expect(result).rejects.toMatchObject({
      status: 503,
      retryAfterSeconds: null,
    });
    await expect(result).rejects.not.toBeInstanceOf(WgerUnavailableError);
  });

  test("a 429 carries its Retry-After in seconds (A5)", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({}, 429, { "Retry-After": "7" }),
    );
    await expect(searchWgerExercises({})).rejects.toMatchObject({
      status: 429,
      retryAfterSeconds: 7,
    });
  });

  test("a network TypeError becomes WgerOfflineError", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Network request failed"));
    const result = searchWgerExercises({});
    await expect(result).rejects.toBeInstanceOf(WgerOfflineError);
    await expect(result).rejects.toBeInstanceOf(WgerUnavailableError);
  });

  test("a request with no answer after 10 s aborts with WgerTimeoutError", async () => {
    jest.useFakeTimers();
    fetchMock.mockImplementationOnce(
      (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            const error = new Error("Aborted");
            error.name = "AbortError";
            reject(error);
          });
        }),
    );
    const result = searchWgerExercises({});
    const assertion = expect(result).rejects.toBeInstanceOf(WgerTimeoutError);

    jest.advanceTimersByTime(9_999);
    expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(false);
    jest.advanceTimersByTime(1);
    expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(true);
    await assertion;
  });

  test("a caller's abort cancels the request and is not reported as a timeout", async () => {
    fetchMock.mockImplementationOnce(
      (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            const error = new Error("Aborted");
            error.name = "AbortError";
            reject(error);
          });
        }),
    );
    const caller = new AbortController();
    const result = searchWgerExercises({}, { signal: caller.signal });
    caller.abort();
    await expect(result).rejects.toThrow("Aborted");
    await expect(result).rejects.not.toBeInstanceOf(WgerTimeoutError);
    expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(true);
  });

  test("the timeout is cleared once a response arrives", async () => {
    jest.useFakeTimers();
    await searchWgerExercises({});
    expect(jest.getTimerCount()).toBe(0);
  });
});

describe("response validation (A3)", () => {
  test("a real exerciseinfo page parses and maps, extra fields and all", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(exerciseInfoPage));
    const page = await searchWgerExercises({ query: "bench", limit: 2 });
    expect(page.total).toBe(exerciseInfoPage.count);
    expect(page.nextPage).toBe(2);
    expect(page.items[0]).toMatchObject({
      wgerExerciseId: 73,
      name: "Bench Press",
      category: "Chest",
      equipment: ["Barbell", "Bench"],
      primaryMuscles: ["Chest"],
      trackingType: "weight_reps",
    });
  });

  test("a real exerciseinfo detail parses and maps", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(exerciseInfo73));
    const exercise = await getWgerExerciseById(73);
    expect(exercise?.name).toBe("Bench Press");
    expect(exercise?.imageUrl).toMatch(/^https:\/\/wger\.de\/media\//);
  });

  test.each([
    ["a page without results", { count: 1, next: null, previous: null }],
    ["results that aren't a list", { ...EMPTY_PAGE, results: {} }],
    ["an exercise without an id", { ...EMPTY_PAGE, results: [{ name: "X" }] }],
    [
      "a muscle that is neither an object nor an id",
      { ...EMPTY_PAGE, results: [{ id: 1, muscles: ["Chest"] }] },
    ],
    [
      "an image without a URL",
      { ...EMPTY_PAGE, results: [{ id: 1, images: [{ is_main: true }] }] },
    ],
    ["a count that isn't a number", { ...EMPTY_PAGE, count: "12" }],
  ])("%s is a WgerSchemaError", async (_label, body) => {
    fetchMock.mockResolvedValueOnce(jsonResponse(body));
    const result = searchWgerExercises({});
    await expect(result).rejects.toBeInstanceOf(WgerSchemaError);
    await expect(result).rejects.not.toBeInstanceOf(WgerUnavailableError);
    await expect(result).rejects.toMatchObject({
      issues: expect.arrayContaining([expect.anything()]),
    });
  });

  test("a detail of the wrong shape is a WgerSchemaError", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ id: "73" }));
    await expect(getWgerExerciseById(73)).rejects.toBeInstanceOf(
      WgerSchemaError,
    );
  });

  test("a body that isn't JSON is a WgerSchemaError, not offline", async () => {
    fetchMock.mockResolvedValueOnce(htmlResponse());
    const result = searchWgerExercises({});
    await expect(result).rejects.toBeInstanceOf(WgerSchemaError);
    await expect(result).rejects.not.toBeInstanceOf(WgerOfflineError);
  });

  test("absent optional fields and nulls the mappers tolerate still parse", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        count: null,
        next: null,
        previous: null,
        results: [
          {
            id: 5,
            category: null,
            muscles: null,
            translations: [{ language: 2, name: "Plank", description: null }],
          },
        ],
      }),
    );
    const page = await searchWgerExercises({});
    expect(page.total).toBe(0);
    expect(page.items[0]).toMatchObject({ name: "Plank", primaryMuscles: [] });
  });
});

describe("parseRetryAfter", () => {
  const NOW = Date.parse("2026-12-20T12:00:00Z");

  test("reads delay-seconds", () => {
    expect(parseRetryAfter("0")).toBe(0);
    expect(parseRetryAfter(" 120 ")).toBe(120);
  });

  test("reads an HTTP date as seconds from now, never negative", () => {
    expect(parseRetryAfter("Sun, 20 Dec 2026 12:00:30 GMT", NOW)).toBe(30);
    expect(parseRetryAfter("Sun, 20 Dec 2026 11:00:00 GMT", NOW)).toBe(0);
  });

  test("absent or unreadable is null", () => {
    expect(parseRetryAfter(null)).toBeNull();
    expect(parseRetryAfter("")).toBeNull();
    expect(parseRetryAfter("soon")).toBeNull();
    expect(parseRetryAfter("-5")).toBeNull();
  });
});

describe("shouldRetryWgerRequest (A5)", () => {
  test.each([500, 502, 503, 504, 429])("retries HTTP %i", (status) => {
    expect(shouldRetryWgerRequest(0, new WgerHttpError(status))).toBe(true);
  });

  test.each([400, 401, 403, 404, 410, 422])(
    "never retries HTTP %i",
    (status) => {
      expect(shouldRetryWgerRequest(0, new WgerHttpError(status))).toBe(false);
    },
  );

  test("never retries a response the app can't read", () => {
    expect(shouldRetryWgerRequest(0, new WgerSchemaError())).toBe(false);
  });

  test("never retries when WGER is unreachable: it fails the same way, later", () => {
    expect(shouldRetryWgerRequest(0, new WgerOfflineError())).toBe(false);
    expect(shouldRetryWgerRequest(0, new WgerTimeoutError())).toBe(false);
  });

  test("never retries an unknown error", () => {
    expect(shouldRetryWgerRequest(0, new Error("boom"))).toBe(false);
  });

  test("stops after three retries", () => {
    const error = new WgerHttpError(503);
    expect([0, 1, 2, 3].map((n) => shouldRetryWgerRequest(n, error))).toEqual([
      true,
      true,
      true,
      false,
    ]);
  });

  test("a 429 is retried only when its Retry-After is worth waiting for", () => {
    expect(shouldRetryWgerRequest(0, new WgerHttpError(429, 30))).toBe(true);
    expect(shouldRetryWgerRequest(0, new WgerHttpError(429, 31))).toBe(false);
  });
});

describe("wgerRetryDelay (A5)", () => {
  test("honours Retry-After", () => {
    expect(wgerRetryDelay(0, new WgerHttpError(429, 5))).toBe(5_000);
    expect(wgerRetryDelay(2, new WgerHttpError(503, 0))).toBe(0);
  });

  test("otherwise backs off like TanStack Query's default", () => {
    const error = new WgerHttpError(503);
    expect([0, 1, 2, 5].map((n) => wgerRetryDelay(n, error))).toEqual([
      1_000, 2_000, 4_000, 30_000,
    ]);
  });
});
