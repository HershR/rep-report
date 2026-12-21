import type { z } from "zod";

import type {
  ExerciseSearchPage,
  RemoteExercise,
} from "@/features/exercises/types";
import {
  mapWgerExercise,
  mapWgerSearchResponse,
} from "@/services/wger/mappers";
import {
  wgerExerciseInfoListSchema,
  wgerExerciseInfoSchema,
} from "@/services/wger/schemas";
import type { WgerExerciseSearchRequest } from "@/services/wger/types";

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
 * WGER answered with an HTTP error. `retryAfterSeconds` is its `Retry-After`
 * header, when it sent one (usually with a 429).
 */
export class WgerHttpError extends Error {
  readonly status: number;
  readonly retryAfterSeconds: number | null;

  constructor(status: number, retryAfterSeconds: number | null = null) {
    super(`WGER request failed (${status})`);
    this.name = "WgerHttpError";
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/**
 * WGER answered, but not with the shape the app reads (or not with JSON at
 * all). Asking again gets the same body, so it is never retried; screens show
 * it as a generic error, not as being offline.
 */
export class WgerSchemaError extends Error {
  readonly issues: readonly z.core.$ZodIssue[];

  constructor(issues: readonly z.core.$ZodIssue[] = []) {
    super("The exercise service sent a response the app can't read.");
    this.name = "WgerSchemaError";
    this.issues = issues;
  }
}

/**
 * `Retry-After` in seconds: either delay-seconds or an HTTP date (RFC 9110).
 * Null when absent or unreadable. `now` is injectable for tests.
 */
export function parseRetryAfter(
  value: string | null | undefined,
  now: number = Date.now(),
): number | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  if (/^\d+$/.test(trimmed)) return Number(trimmed);
  // An HTTP date names its weekday and month; without letters it is noise
  // that Date.parse would still read as a year ("-5").
  if (!/[a-z]/i.test(trimmed)) return null;
  const date = Date.parse(trimmed);
  if (Number.isNaN(date)) return null;
  return Math.max(0, Math.ceil((date - now) / 1000));
}

const MAX_RETRIES = 3;
/** Longest wait between attempts, Retry-After included; past it, give up. */
const MAX_RETRY_DELAY_MS = 30_000;

function isTransientHttpError(error: Error): error is WgerHttpError {
  return (
    error instanceof WgerHttpError &&
    (error.status >= 500 || error.status === 429)
  );
}

/**
 * Whether a failed WGER request is worth another try: only a server error
 * (5xx) or rate limiting (429), up to three retries - and a 429 only when its
 * Retry-After is a wait worth sitting through. Any other 4xx and a body the
 * app can't read fail the same way again. Unreachable (offline or timed out)
 * isn't retried either: the retry fails the same way, only later - offline
 * used to mean ~7s of spinner before any message.
 */
export function shouldRetryWgerRequest(
  failureCount: number,
  error: Error,
): boolean {
  if (failureCount >= MAX_RETRIES || !isTransientHttpError(error)) {
    return false;
  }
  const retryAfter = error.retryAfterSeconds;
  return retryAfter === null || retryAfter * 1000 <= MAX_RETRY_DELAY_MS;
}

/**
 * The wait before the next attempt: WGER's Retry-After when it sent one,
 * otherwise TanStack Query's default backoff (1s, 2s, 4s, ...).
 */
export function wgerRetryDelay(failureCount: number, error: Error): number {
  if (error instanceof WgerHttpError && error.retryAfterSeconds !== null) {
    return Math.min(error.retryAfterSeconds * 1000, MAX_RETRY_DELAY_MS);
  }
  return Math.min(1000 * 2 ** failureCount, MAX_RETRY_DELAY_MS);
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

/** The page and page size a search asks for, defaulted. */
function pagePosition(request: WgerExerciseSearchRequest): {
  page: number;
  limit: number;
} {
  return {
    page: request.page && request.page > 0 ? request.page : 1,
    limit:
      request.limit && request.limit > 0 ? request.limit : EXERCISE_PAGE_SIZE,
  };
}

/** The query string of an exercise search - pure, so it is unit-tested. */
export function buildExerciseSearchParams(
  request: WgerExerciseSearchRequest,
): URLSearchParams {
  const { page, limit } = pagePosition(request);

  const params = new URLSearchParams({
    offset: String(toOffset(page, limit)),
    limit: String(limit),
  });

  if (request.query?.trim()) params.set("name__search", request.query.trim());
  appendList(params, LIST_FILTERS.categoryIds, request.categoryIds);
  appendList(params, LIST_FILTERS.equipmentIds, request.equipmentIds);
  appendList(params, LIST_FILTERS.muscleIds, request.muscleIds);
  return params;
}

async function readBody(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch (error) {
    // Not JSON at all (an HTML error page, say). Anything else - the
    // connection dropping mid-body - is handled like any other fetch failure.
    if (error instanceof SyntaxError) throw new WgerSchemaError();
    throw error;
  }
}

async function fetchWger<S extends z.ZodType>(
  url: string,
  schema: S,
  options: WgerRequestOptions = {},
): Promise<z.output<S>> {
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
      throw new WgerHttpError(
        response.status,
        parseRetryAfter(response.headers?.get("retry-after")),
      );
    }

    const parsed = schema.safeParse(await readBody(response));
    if (!parsed.success) throw new WgerSchemaError(parsed.error.issues);
    return parsed.data;
  } catch (error) {
    // The caller gave up on this request; nobody reads the outcome, and it
    // is not a timeout.
    if (signal?.aborted) throw error;
    if (error instanceof Error && error.name === "AbortError") {
      throw new WgerTimeoutError();
    }
    // React Native's fetch rejects with a TypeError ("Network request failed")
    // when there is no connection at all; HTTP and schema errors are thrown
    // above, inside the try, as their own types.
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
  const response = await fetchWger(url, wgerExerciseInfoListSchema, options);
  return mapWgerSearchResponse(response, pagePosition(request));
}

/** Null when WGER has no English name for the exercise (see `mapWgerExercise`). */
export async function getWgerExerciseById(
  exerciseId: number,
  options?: WgerRequestOptions,
): Promise<RemoteExercise | null> {
  const url = `${WGER_BASE_URL}/exerciseinfo/${exerciseId}/`;
  const response = await fetchWger(url, wgerExerciseInfoSchema, options);
  return mapWgerExercise(response);
}
