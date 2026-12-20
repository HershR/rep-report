import {
  buildExerciseSearchParams,
  getWgerExerciseById,
  searchWgerExercises,
  WgerOfflineError,
  WgerTimeoutError,
  WgerUnavailableError,
} from "@/services/wger/client";
import type {
  WgerApiListResponse,
  WgerExerciseInfo,
} from "@/services/wger/types";

const EMPTY_PAGE: WgerApiListResponse<WgerExerciseInfo> = {
  count: 0,
  next: null,
  previous: null,
  results: [],
};

type FetchMock = jest.Mock<Promise<Response>, [string, RequestInit?]>;

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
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
  test("defaults to page 1, limit 20, English", async () => {
    await searchWgerExercises({});
    const url = requestedUrl();
    expect(url.origin + url.pathname).toBe(
      "https://wger.de/api/v2/exerciseinfo/",
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      offset: "0",
      limit: "20",
      language__code: "en",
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
    expect([...params.keys()].sort()).toEqual([
      "language__code",
      "limit",
      "offset",
    ]);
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
  test("maps the response into a search page", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        count: 45,
        next: "https://wger.de/api/v2/exerciseinfo/?limit=20&offset=40",
        previous: "https://wger.de/api/v2/exerciseinfo/?limit=20",
        results: [{ id: 7, name: "Squat" }],
      }),
    );
    const page = await searchWgerExercises({ page: 2 });
    expect(page.total).toBe(45);
    expect(page.nextPage).toBe(3);
    expect(page.previousPage).toBe(1);
    expect(page.items.map((item) => item.name)).toEqual(["Squat"]);
  });

  test("getWgerExerciseById requests the detail URL", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ id: 42, name: "Deadlift" }));
    const exercise = await getWgerExerciseById(42);
    expect(requestedUrl().href).toBe("https://wger.de/api/v2/exerciseinfo/42/");
    expect(exercise.wgerExerciseId).toBe(42);
  });

  test("an HTTP error is a plain Error, not an offline error", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({}, 503));
    const result = searchWgerExercises({});
    await expect(result).rejects.toThrow("WGER request failed (503)");
    await expect(result).rejects.not.toBeInstanceOf(WgerUnavailableError);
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
