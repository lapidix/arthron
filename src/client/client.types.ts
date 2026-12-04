import type { Plugin } from "../types/plugin.types";
import type { ArthronMeta, QueryParams } from "../types/request.types";
import type {
  DescriptionExtractor,
  ResponsePromise,
} from "../types/response.types";

/**
 * The methods arthron knows by name; any other string is sent as written.
 * The standard ones go out uppercased whatever their case — fetch itself
 * only normalizes six of them, so a lowercase "patch" would draw a 405.
 */
export type HttpMethod =
  | "GET"
  | "HEAD"
  | "POST"
  | "PUT"
  | "PATCH"
  | "DELETE"
  | "OPTIONS"
  | "QUERY"
  | (string & {});

/**
 * Per-call options. Public types are interfaces, so a plugin package can add
 * its own options by augmentation (`declare module "arthron"`).
 */
export interface RequestOptions
  extends Omit<RequestInit, "body" | "method" | "headers"> {
  /**
   * Per-call headers: anything fetch's `headers` takes, or a record whose
   * `null`/`undefined` values drop a client default. Not typed with
   * `HeadersInit`: that name exists only in the DOM lib, and a Node project
   * typed with `@types/node` alone does not have it.
   */
  headers?: RequestInit["headers"] | Record<string, string | null | undefined>;
  /**
   * The query string: `null`/`undefined` values are skipped, an array becomes
   * repeated keys (`ids=1&ids=2`), and a `URLSearchParams` is used as is.
   */
  queryParams?: QueryParams;
  /**
   * Values for `{name}` placeholders in the path, each encoded into its own
   * segment: `get("/users/{id}", { pathParams: { id } })`. Interpolating ids
   * into the path string yourself lets "../" or "?" escape the segment.
   */
  pathParams?: Record<string, string | number>;
  /** Settings for plugins on this call only (see `ArthronMeta`). Not sent. */
  meta?: ArthronMeta;
  /** Which non-ok responses reject on this call; overrides the client's `throwOn`. */
  throwOn?: (response: Response) => boolean;
}

/** `request()`'s options: any method, with the same body rules as `post`. */
export interface RequestOptionsWithMethod extends RequestOptions {
  method: HttpMethod;
  body?: unknown;
}

/**
 * Client options. Besides arthron's own keys it takes any fetch option as a
 * default (`credentials`, `cache`, `redirect`, `mode`, …), flat like per-call
 * options; a per-call value wins. Left out: what only makes sense per call —
 * `body`, `method`, `signal` (one client-wide signal, once aborted, would
 * fail every later call) and `window`. `headers` has its own merge rules.
 */
export interface ArthronClientOptions
  extends Omit<
    RequestInit,
    "body" | "method" | "headers" | "signal" | "window"
  > {
  /** Prefix for relative paths. Without it only absolute URLs are accepted. */
  baseURL?: string;
  /**
   * Origins an absolute URL may go to besides `baseURL`'s, as URLs of which
   * only the origin counts: `["https://cdn.example.com"]`. Any other origin
   * is a TypeError, so a path from user input or an API response cannot send
   * requests elsewhere. Config `headers` go to `baseURL`'s origin only, never
   * to these — calls there carry per-call headers alone. Without a
   * `baseURL` this list alone limits absolute URLs, and config `headers`
   * are refused (they would have nowhere to go); with neither, any http(s)
   * URL goes, config headers included.
   */
  allowedOrigins?: readonly string[];
  /**
   * Default headers, sent to baseURL's origin only: anything fetch's
   * `headers` takes, or a record. Per-call headers win, compared
   * case-insensitively; `extend` can drop one with `null`.
   */
  headers?: RequestInit["headers"] | Record<string, string | null | undefined>;
  /**
   * The function requests are sent with: anything with fetch's signature,
   * `(input, init) => Promise<Response>`. Default: the global `fetch`, read
   * per call. Pass a fake in tests, a polyfill, or a framework's fetch
   * (SvelteKit's `event.fetch`). Plugins see it as `requestContext.fetchFn`.
   */
  fetchFn?: typeof fetch;
  /**
   * Plugins, outermost first. One with the pluginName of an earlier one
   * replaces it in place.
   */
  plugins?: readonly Plugin[];
  /**
   * Extracts `ArthronError.description` from a failed response's payload, for
   * an API that puts it somewhere else:
   * `(payload) => (payload as { errors?: { msg?: string }[] }).errors?.[0]?.msg`.
   * Called only for failed responses; if it throws, the error simply has no
   * description. Default: the payload's `message`, else `error` (a string),
   * else `error.message`, else `detail`.
   */
  extractDescription?: DescriptionExtractor;
  /**
   * Which non-ok responses reject with an ArthronError — return `false` to
   * get the Response instead (a 404 that is data, say). An ok response never
   * rejects. Default: every non-ok response except an opaque one
   * (`mode: "no-cors"`) and the 3xx of `redirect: "manual"`.
   */
  throwOn?: (response: Response) => boolean;
}

/**
 * The `{name}` placeholders of a path, found as fillPath's
 * `/\{([^{}/]+)\}/g` finds them: at each "{", the text up to the next "}"
 * is a name unless it is empty or holds "{" or "/". The scan goes on after
 * the "}", or, when there was no name, after the "{".
 */
type PathParamNames<
  Path extends string,
  Found extends string = never,
> = Path extends `${string}{${infer Rest}`
  ? Rest extends `${infer Name}}${infer After}`
    ? Name extends "" | `${string}{${string}` | `${string}/${string}`
      ? PathParamNames<Rest, Found>
      : PathParamNames<After, Found | Name>
    : Found
  : Found;

/** The keys of `T` that are not optional. */
type RequiredKeys<T> = {
  [Key in keyof T]-?: Pick<T, Key> extends Required<Pick<T, Key>> ? Key : never;
}[keyof T];

/**
 * Keys of `pathParams` that name no placeholder. A number key names the
 * placeholder it spells (`{ 0: "x" }` fills `{0}`). Optional keys and symbol
 * keys pass: fillPath only sees the string keys that are there.
 */
type UnusedKeys<Path extends string, PathParams> =
  RequiredKeys<PathParams> extends infer Key
    ? Key extends string | number
      ? `${Key}` extends PathParamNames<Path>
        ? never
        : Key
      : never
    : never;

/**
 * Each key without a placeholder, typed as the runtime error's advice.
 * Optional, so that when the values are a union, the error lands on the
 * member that has the key, not on one that lacks it.
 */
type ExtraPathParams<Path extends string, PathParams> = [
  UnusedKeys<Path, PathParams>,
] extends [never]
  ? unknown
  : {
      [Key in UnusedKeys<
        Path,
        PathParams
      >]?: `path ${Path} has no {${Key}} — add the placeholder or drop the value`;
    };

/**
 * What a call adds to `RequestOptions` for `pathParams`: every placeholder
 * of a literal path, nothing else. Nothing (`unknown`) when the path is not
 * one literal — `string`, a template with a `${string}` hole, a union — or
 * when the values have no known keys (a `Record<string, …>`).
 *
 * `Path` arrives as `` `${Path}` ``: a forwarded `(path, requestOptions)`
 * then meets the same type it came with, which TypeScript 5.0–5.4 need.
 * Exported so that a declaration file can name a method's type.
 */
export type PathParamsOption<Path extends string, PathParams> = [
  PathParams,
] extends [never]
  ? // Never taken: this is where TypeScript infers PathParams from the call.
    { pathParams?: PathParams }
  : [Path] extends [never]
    ? unknown
    : true extends (
          PathParams extends unknown
            ? string extends keyof PathParams
              ? true
              : false
            : never
        )
      ? unknown
      : // A record with no keys fits Record<Path, 0> only when Path names
        // no key of its own: a template with a `${string}` hole.
        Record<never, 0> extends Record<Path, 0>
        ? unknown
        : [{ [Member in Path]: Exclude<Path, Member> }[Path]] extends [never]
          ? {
              pathParams?: {
                [Name in PathParamNames<Path>]: string | number;
              } & ExtraPathParams<Path, PathParams>;
            }
          : unknown;

/**
 * The methods take `path` as `` `${Path}` | (string & {}) ``: TypeScript
 * fills `Path` from a string literal, and with `never` from a `string`, so
 * only a literal path checks `pathParams`. A template that holds a type
 * parameter (`` `/${R}/{id}` ``) fills `Path` with itself, and the check
 * cannot be decided before `R` is: pass such a path `as string`.
 */
export interface ArthronClient {
  get<
    Path extends string = never,
    PathParams extends Record<string, string | number> = Record<
      string,
      string | number
    >,
  >(
    path: `${Path}` | (string & {}),
    requestOptions?: RequestOptions & PathParamsOption<`${Path}`, PathParams>,
  ): ResponsePromise;
  delete<
    Path extends string = never,
    PathParams extends Record<string, string | number> = Record<
      string,
      string | number
    >,
  >(
    path: `${Path}` | (string & {}),
    requestOptions?: RequestOptions & PathParamsOption<`${Path}`, PathParams>,
  ): ResponsePromise;
  head<
    Path extends string = never,
    PathParams extends Record<string, string | number> = Record<
      string,
      string | number
    >,
  >(
    path: `${Path}` | (string & {}),
    requestOptions?: RequestOptions & PathParamsOption<`${Path}`, PathParams>,
  ): ResponsePromise;
  post<
    Path extends string = never,
    PathParams extends Record<string, string | number> = Record<
      string,
      string | number
    >,
  >(
    path: `${Path}` | (string & {}),
    body?: unknown,
    requestOptions?: RequestOptions & PathParamsOption<`${Path}`, PathParams>,
  ): ResponsePromise;
  put<
    Path extends string = never,
    PathParams extends Record<string, string | number> = Record<
      string,
      string | number
    >,
  >(
    path: `${Path}` | (string & {}),
    body?: unknown,
    requestOptions?: RequestOptions & PathParamsOption<`${Path}`, PathParams>,
  ): ResponsePromise;
  patch<
    Path extends string = never,
    PathParams extends Record<string, string | number> = Record<
      string,
      string | number
    >,
  >(
    path: `${Path}` | (string & {}),
    body?: unknown,
    requestOptions?: RequestOptions & PathParamsOption<`${Path}`, PathParams>,
  ): ResponsePromise;
  /** RFC 10008 QUERY: safe and idempotent like GET, but the query travels in the body. */
  query<
    Path extends string = never,
    PathParams extends Record<string, string | number> = Record<
      string,
      string | number
    >,
  >(
    path: `${Path}` | (string & {}),
    body?: unknown,
    requestOptions?: RequestOptions & PathParamsOption<`${Path}`, PathParams>,
  ): ResponsePromise;
  /** Any method — the extension point for verbs without their own helper. */
  request<
    Path extends string = never,
    PathParams extends Record<string, string | number> = Record<
      string,
      string | number
    >,
  >(
    path: `${Path}` | (string & {}),
    requestOptions: RequestOptionsWithMethod &
      PathParamsOption<`${Path}`, PathParams>,
  ): ResponsePromise;
  /**
   * New client with these plugins added: a plugin replaces the one with its
   * pluginName in place; other names append. The receiver is untouched.
   */
  use(...plugins: Plugin[]): ArthronClient;
  /** New client with these options shallow-merged, headers merged, plugins added as `use` adds them. */
  extend(clientOptions: Partial<ArthronClientOptions>): ArthronClient;
  /** New client without the plugins of these pluginNames. The receiver is untouched. */
  without(...pluginNames: string[]): ArthronClient;
}

/** `ArthronClientOptions` after `resolveClientOptions`: headers as one record, plugins de-duplicated by pluginName. Internal. */
export type ResolvedClientOptions = Omit<
  ArthronClientOptions,
  "headers" | "plugins"
> & {
  headers: Record<string, string>;
  plugins: readonly Plugin[];
};
