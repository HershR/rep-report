import type { ExerciseSearchPage } from "@/features/exercises/types";
import {
  mapWgerExerciseToSearchResult,
  mapWgerSearchResponse,
} from "@/services/wger/mappers";
import type {
  WgerApiListResponse,
  WgerExerciseInfo,
  WgerExerciseSearchRequest,
} from "@/services/wger/types";

const WGER_BASE_URL = "https://wger.de/api/v2";
/** Results per search page. */
export const EXERCISE_PAGE_SIZE = 20;
/** Without this a stalled connection never settles and screens sit on their
 *  loading state forever; the error paths already handle a rejection. */
const REQUEST_TIMEOUT_MS = 10_000;

/**
 * WGER couldn't be reached at all - no connection, or no answer in time. Not
 * worth retrying: the next attempt fails the same way, just later. Screens use
 * this to show an offline state instead of a generic error.
 */
export class WgerUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WgerUnavailableError";
  }
}

export class WgerTimeoutError extends WgerUnavailableError {
  constructor() {
    super("The exercise service did not respond. Check your connection.");
    this.name = "WgerTimeoutError";
  }
}

export class WgerOfflineError extends WgerUnavailableError {
  constructor() {
    super("You're offline. Exercise search needs a connection.");
    this.name = "WgerOfflineError";
  }
}

/**
 * Whether a failed WGER request is worth another try. When WGER is unreachable
 * a retry fails the same way, only later - offline used to mean ~7s of spinner
 * before any message - so only other failures (an HTTP error, a bad body) get
 * TanStack Query's usual three attempts.
 */
export function shouldRetryWgerRequest(
  failureCount: number,
  error: Error,
): boolean {
  return !(error instanceof WgerUnavailableError) && failureCount < 3;
}

/**
 * The exercise catalog changes on WGER's schedule, not the user's, so a search
 * or an exercise fetched once stays fresh for the day and stays cached a while
 * after its screen closes - going back to a search doesn't refetch it.
 */
export const WGER_STALE_TIME_MS = 24 * 60 * 60 * 1000;
export const WGER_GC_TIME_MS = 60 * 60 * 1000;

export type WgerRequestOptions = {
  /** Cancels the request, e.g. TanStack Query's signal when the key changes. */
  signal?: AbortSignal;
};

/**
 * How each list filter goes on the wire. WGER's filters don't share one
 * format (verified against the live `/exerciseinfo/` endpoint):
 * - `category__in` takes ONE comma-separated value; repeated keys apply only
 *   the last one.
 * - muscles and equipment are many-to-many filters on the plain key, repeated
 *   per value; `muscles__in` / `equipment__in` answer HTTP 400.
 */
type ListFilterFormat = { key: string; style: "comma" | "repeat" };

const LIST_FILTERS = {
  categoryIds: { key: "category__in", style: "comma" },
  muscleIds: { key: "muscles", style: "repeat" },
  equipmentIds: { key: "equipment", style: "repeat" },
} as const satisfies Record<
  keyof Pick<
    WgerExerciseSearchRequest,
    "categoryIds" | "muscleIds" | "equipmentIds"
  >,
  ListFilterFormat
>;

function toOffset(page: number, limit: number): number {
  return Math.max(0, (page - 1) * limit);
}

function appendList(
  params: URLSearchParams,
  format: ListFilterFormat,
  values?: number[],
) {
  if (!values || values.length === 0) return;
  if (format.style === "comma") {
    params.append(format.key, values.join(","));
    return;
  }
  values.forEach((value) => {
    params.append(format.key, String(value));
  });
}

/** The query string of an exercise search - pure, so it is unit-tested. */
export function buildExerciseSearchParams(
  request: WgerExerciseSearchRequest,
): URLSearchParams {
  const page = request.page && request.page > 0 ? request.page : 1;
  const limit =
    request.limit && request.limit > 0 ? request.limit : EXERCISE_PAGE_SIZE;

  const params = new URLSearchParams({
    offset: String(toOffset(page, limit)),
    limit: String(limit),
    language__code: "en",
  });

  if (request.query?.trim()) params.set("name__search", request.query.trim());
  appendList(params, LIST_FILTERS.categoryIds, request.categoryIds);
  appendList(params, LIST_FILTERS.equipmentIds, request.equipmentIds);
  appendList(params, LIST_FILTERS.muscleIds, request.muscleIds);
  return params;
}

async function fetchJson<T>(
  url: string,
  options: WgerRequestOptions = {},
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const { signal } = options;
  const onCallerAbort = () => controller.abort();
  if (signal?.aborted) controller.abort();
  signal?.addEventListener("abort", onCallerAbort);

  try {
    const response = await fetch(url, {
      method: "GET",
      headers: { accept: "application/json" },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`WGER request failed (${response.status})`);
    }

    return (await response.json()) as T;
  } catch (error) {
    // The caller gave up on this request; nobody reads the outcome, and it
    // is not a timeout.
    if (signal?.aborted) throw error;
    if (error instanceof Error && error.name === "AbortError") {
      throw new WgerTimeoutError();
    }
    // React Native's fetch rejects with a TypeError ("Network request failed")
    // when there is no connection at all; HTTP errors are thrown above, inside
    // the try, as plain Errors.
    if (error instanceof TypeError) {
      throw new WgerOfflineError();
    }
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onCallerAbort);
  }
}

export async function searchWgerExercises(
  request: WgerExerciseSearchRequest,
  options?: WgerRequestOptions,
): Promise<ExerciseSearchPage> {
  const params = buildExerciseSearchParams(request);
  const url = `${WGER_BASE_URL}/exerciseinfo/?${params.toString()}`;
  const response = await fetchJson<WgerApiListResponse<WgerExerciseInfo>>(
    url,
    options,
  );
  return mapWgerSearchResponse(response);
}

export async function getWgerExerciseById(
  exerciseId: number,
  options?: WgerRequestOptions,
) {
  const url = `${WGER_BASE_URL}/exerciseinfo/${exerciseId}/`;
  const response = await fetchJson<WgerExerciseInfo>(url, options);
  return mapWgerExerciseToSearchResult(response);
}
