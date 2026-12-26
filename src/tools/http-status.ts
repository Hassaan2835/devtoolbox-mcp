/**
 * HTTP status code reference: look up a status code by number,
 * or search the catalogue by keyword or class (1xx-5xx).
 *
 * The catalogue covers the codes registered with IANA / defined
 * by RFC 9110 and related RFCs, with a plain-English description
 * and practical guidance for each. A code inside 100-599 that is
 * not assigned still gets an answer: its class is explained and
 * the nearest assigned codes are listed, instead of an error.
 */

export class HttpStatusError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "HttpStatusError";
  }
}

export const HTTP_STATUS_CATEGORIES = [
  "informational",
  "success",
  "redirection",
  "client-error",
  "server-error",
] as const;
export type HttpStatusCategory = (typeof HTTP_STATUS_CATEGORIES)[number];

const CATEGORY_INFO: Record<
  HttpStatusCategory,
  { label: string; range: string; meaning: string }
> = {
  informational: {
    label: "Informational",
    range: "1xx",
    meaning:
      "An interim response: the request was received and the client should continue or wait for the final response.",
  },
  success: {
    label: "Success",
    range: "2xx",
    meaning: "The request was received, understood and accepted.",
  },
  redirection: {
    label: "Redirection",
    range: "3xx",
    meaning:
      "Further action is needed to complete the request, usually following a Location header or using a cached copy.",
  },
  "client-error": {
    label: "Client error",
    range: "4xx",
    meaning:
      "The request cannot be fulfilled because of a problem with the request itself; retrying it unchanged will usually fail again.",
  },
  "server-error": {
    label: "Server error",
    range: "5xx",
    meaning:
      "The server failed to fulfil a valid request; the same request may succeed later.",
  },
};

export interface HttpStatusInfo {
  code: number;
  name: string;
  category: HttpStatusCategory;
  description: string;
  /** Practical advice: when to send it, or what a client should do. */
  guidance: string;
  /** True when a client may sensibly retry the same request later. */
  retryable: boolean;
  /** True when responses are cacheable by default (RFC 9111). */
  cacheableByDefault: boolean;
}

type Entry = [
  code: number,
  name: string,
  description: string,
  guidance: string,
  retryable?: boolean,
  cacheableByDefault?: boolean,
];

const ENTRIES: Entry[] = [
  // 1xx Informational
  [100, "Continue", "The server has received the request headers and the client should send the body.", "Sent in reply to an 'Expect: 100-continue' header; the client then sends the request body."],
  [101, "Switching Protocols", "The server agrees to switch protocols, as requested in the Upgrade header.", "Used to upgrade a connection, for example from HTTP/1.1 to WebSocket."],
  [102, "Processing", "The server has received and is processing the request, but no response is available yet.", "A WebDAV interim response that stops the client timing out on long operations."],
  [103, "Early Hints", "Hints (usually Link headers for preloading) sent before the final response is ready.", "Lets the browser start fetching CSS/fonts while the server prepares the page."],

  // 2xx Success
  [200, "OK", "The request succeeded; the response body carries the result.", "The default success response for GET, PUT, PATCH and most POST actions.", false, true],
  [201, "Created", "The request succeeded and a new resource was created.", "Return after creating a resource, with a Location header pointing at it."],
  [202, "Accepted", "The request was accepted for processing but is not finished yet.", "Use for queued/async work; give the client a URL to poll for the result."],
  [203, "Non-Authoritative Information", "The response metadata was modified by a transforming proxy, so it may differ from the origin's.", "Rarely sent by origins; mostly seen from proxies."],
  [204, "No Content", "The request succeeded and there is no response body.", "Use after DELETE or an update that returns nothing; the client keeps its current view.", false, true],
  [205, "Reset Content", "The request succeeded and the client should reset the document view (for example clear a form).", "Rarely used in APIs; mainly for form submissions in browsers."],
  [206, "Partial Content", "The server is returning part of the resource, as requested by a Range header.", "Used for resumable downloads and media streaming; include Content-Range.", false, true],
  [207, "Multi-Status", "The body carries status for multiple operations (WebDAV).", "Each sub-response in the XML body has its own status code."],
  [208, "Already Reported", "Members of a DAV binding were already listed in an earlier part of the response.", "WebDAV only; avoids repeating the same resource in a 207 response."],
  [226, "IM Used", "The response is a delta encoding of the resource (instance manipulation).", "Very rarely used; from the HTTP delta-encoding extension."],

  // 3xx Redirection
  [300, "Multiple Choices", "There are multiple possible responses and the client should choose one.", "List the alternatives in the body; user agents rarely pick automatically.", false, true],
  [301, "Moved Permanently", "The resource has permanently moved to the URL in the Location header.", "Browsers and search engines update their links; use for permanent URL changes. The method may change to GET on redirect.", false, true],
  [302, "Found", "The resource is temporarily at the URL in the Location header.", "Historically browsers change the method to GET; prefer 307 when the method must be preserved."],
  [303, "See Other", "The client should fetch a different URL with a GET request.", "The classic post/redirect/get pattern after a form submission."],
  [304, "Not Modified", "The cached copy is still valid, so no body is sent.", "Sent in reply to If-None-Match / If-Modified-Since conditional requests; saves bandwidth."],
  [305, "Use Proxy", "The resource must be accessed through the proxy in the Location header.", "Deprecated and ignored by browsers for security reasons; do not use."],
  [307, "Temporary Redirect", "The resource is temporarily elsewhere; repeat the request with the same method and body.", "Use instead of 302 when a POST must stay a POST."],
  [308, "Permanent Redirect", "The resource has permanently moved; repeat the request with the same method and body.", "Like 301, but the method and body are guaranteed unchanged. Cacheable by default.", false, true],

  // 4xx Client error
  [400, "Bad Request", "The server cannot process the request because of a client error such as malformed syntax.", "Return for invalid JSON, missing fields or bad parameters, and say what is wrong in the body."],
  [401, "Unauthorized", "Authentication is required and has failed or not been provided.", "Despite the name this means 'unauthenticated'. Include a WWW-Authenticate header; the client should log in and retry."],
  [402, "Payment Required", "Reserved for future use; originally intended for digital payment systems.", "Some APIs use it to mean a paid plan or quota payment is required, but it is not standardised."],
  [403, "Forbidden", "The server understood the request but refuses to fulfil it.", "The client is authenticated (or authentication would not help) but lacks permission; re-logging in will not fix it."],
  [404, "Not Found", "The server cannot find the requested resource.", "Also used to hide resources the client must not know about. Check the URL and ID first.", false, true],
  [405, "Method Not Allowed", "The HTTP method is not supported for this resource.", "Include an Allow header listing the methods that are supported.", false, true],
  [406, "Not Acceptable", "No available representation matches the client's Accept headers.", "The server cannot produce a format/language the client asked for."],
  [407, "Proxy Authentication Required", "The client must authenticate with the proxy first.", "Like 401, but for the proxy; include Proxy-Authenticate."],
  [408, "Request Timeout", "The server timed out waiting for the complete request.", "The client may retry the request on a new connection.", true],
  [409, "Conflict", "The request conflicts with the current state of the resource.", "For example editing a stale version, or creating a duplicate unique value."],
  [410, "Gone", "The resource was permanently deleted and will not return.", "Stronger than 404: search engines drop the URL from their index.", false, true],
  [411, "Length Required", "The server requires a Content-Length header.", "The client should resend the request with the body length declared."],
  [412, "Precondition Failed", "A precondition in the request headers (such as If-Match) evaluated to false.", "Used for optimistic concurrency: someone else changed the resource first."],
  [413, "Content Too Large", "The request body is larger than the server is willing to process.", "Tell the client the size limit; it must send a smaller payload."],
  [414, "URI Too Long", "The request URL is longer than the server is willing to interpret.", "Often a sign of a runaway redirect loop or data stuffed into a query string.", false, true],
  [415, "Unsupported Media Type", "The body's media type (Content-Type) is not supported for this resource.", "Tell the client which formats are accepted, e.g. application/json."],
  [416, "Range Not Satisfiable", "The Range header asks for a part of the resource that does not exist.", "Include Content-Range with the full size, e.g. 'bytes */1234'."],
  [417, "Expectation Failed", "The server cannot meet the Expect header (usually 100-continue).", "The client should retry without the Expect header."],
  [418, "I'm a Teapot", "The server refuses to brew coffee because it is, permanently, a teapot.", "An April Fools' joke from RFC 2324, kept reserved; some APIs use it as an Easter egg."],
  [421, "Misdirected Request", "The request was sent to a server that cannot produce a response for it.", "Seen with HTTP/2 connection reuse across origins; the client may retry on a new connection.", true],
  [422, "Unprocessable Content", "The request is well-formed but semantically invalid.", "The standard choice for validation errors on otherwise valid JSON; list the field errors."],
  [423, "Locked", "The resource is locked (WebDAV).", "Wait for the lock holder to release it, then retry.", true],
  [424, "Failed Dependency", "The request failed because a previous request it depends on failed (WebDAV).", "Fix or retry the earlier request first."],
  [425, "Too Early", "The server is unwilling to process a request that might be replayed.", "Sent for requests in TLS 1.3 0-RTT early data; the client should retry after the handshake.", true],
  [426, "Upgrade Required", "The server refuses the request until the client upgrades to another protocol.", "Include an Upgrade header naming the required protocol, e.g. TLS/1.2."],
  [428, "Precondition Required", "The server requires the request to be conditional (If-Match and friends).", "Prevents lost updates: fetch the resource, then send its ETag with the change."],
  [429, "Too Many Requests", "The client has sent too many requests in a given time (rate limited).", "Back off and retry later; honour the Retry-After header when present.", true],
  [431, "Request Header Fields Too Large", "The request headers are too large for the server to process.", "Often an oversized cookie; the client should shrink its headers."],
  [451, "Unavailable For Legal Reasons", "The resource cannot be served for legal reasons, such as a court order.", "Named after Fahrenheit 451; explain the legal restriction where allowed."],

  // 5xx Server error
  [500, "Internal Server Error", "The server hit an unexpected condition and cannot fulfil the request.", "A generic catch-all: log the real error server-side, return a safe message, and the client may retry.", true],
  [501, "Not Implemented", "The server does not support the functionality required for the request.", "For example an unknown method; this will not fix itself on retry.", false, true],
  [502, "Bad Gateway", "A gateway or proxy received an invalid response from the upstream server.", "Usually the upstream crashed or is misconfigured; retrying may work.", true],
  [503, "Service Unavailable", "The server is temporarily unable to handle the request (overloaded or down for maintenance).", "Send Retry-After so clients know when to come back; safe to retry with backoff.", true],
  [504, "Gateway Timeout", "A gateway or proxy did not receive a timely response from the upstream server.", "The upstream is too slow or hung; retrying may work, but watch for duplicate side effects.", true],
  [505, "HTTP Version Not Supported", "The server does not support the HTTP version used in the request.", "The client should retry with a supported version, e.g. HTTP/1.1."],
  [506, "Variant Also Negotiates", "Transparent content negotiation caused a circular reference.", "A server misconfiguration in content negotiation; very rarely seen."],
  [507, "Insufficient Storage", "The server cannot store the representation needed to complete the request (WebDAV).", "Free space or use a smaller payload, then retry.", true],
  [508, "Loop Detected", "The server detected an infinite loop while processing the request (WebDAV).", "Break the loop (for example a recursive binding) before retrying."],
  [510, "Not Extended", "Further extensions to the request are required for the server to fulfil it.", "From the HTTP Extension Framework; rarely used."],
  [511, "Network Authentication Required", "The client must authenticate to gain network access (captive portal).", "Common on hotel/airport Wi-Fi: open a browser and complete the portal login."],
];

export function categoryForCode(code: number): HttpStatusCategory {
  if (code < 200) return "informational";
  if (code < 300) return "success";
  if (code < 400) return "redirection";
  if (code < 500) return "client-error";
  return "server-error";
}

export const HTTP_STATUSES: HttpStatusInfo[] = ENTRIES.map(
  ([code, name, description, guidance, retryable, cacheableByDefault]) => ({
    code,
    name,
    category: categoryForCode(code),
    description,
    guidance,
    retryable: retryable ?? false,
    cacheableByDefault: cacheableByDefault ?? false,
  }),
);

export interface HttpStatusLookup {
  code: number;
  /** The catalogue entry, or null when the code is unassigned. */
  status: HttpStatusInfo | null;
  category: HttpStatusCategory;
  /** Closest assigned codes below/above, for unassigned codes. */
  nearest: HttpStatusInfo[];
}

function assertValidCode(code: number): void {
  if (!Number.isInteger(code) || code < 100 || code > 599) {
    throw new HttpStatusError(
      `Invalid HTTP status code "${code}": status codes are whole numbers from 100 to 599.`,
    );
  }
}

/**
 * Look up one status code. Unassigned codes inside 100-599 are
 * not an error: status is null and nearest holds the closest
 * assigned codes on either side.
 */
export function lookupHttpStatus(code: number): HttpStatusLookup {
  assertValidCode(code);
  const status = HTTP_STATUSES.find((entry) => entry.code === code) ?? null;
  const nearest: HttpStatusInfo[] = [];
  if (status === null) {
    const below = [...HTTP_STATUSES].reverse().find((e) => e.code < code);
    const above = HTTP_STATUSES.find((e) => e.code > code);
    if (below) nearest.push(below);
    if (above) nearest.push(above);
  }
  return { code, status, category: categoryForCode(code), nearest };
}

export interface HttpStatusSearchOptions {
  /** Keyword matched against code, name, description and guidance. */
  query?: string;
  category?: HttpStatusCategory | "all";
}

/**
 * Search the catalogue. With no query and no category, every
 * code is returned. Query words must all match (AND), so
 * "permanent redirect" narrows instead of widening.
 */
export function searchHttpStatuses(
  options: HttpStatusSearchOptions = {},
): HttpStatusInfo[] {
  const category = options.category ?? "all";
  if (category !== "all" && !HTTP_STATUS_CATEGORIES.includes(category)) {
    throw new HttpStatusError(
      `Invalid category "${category}": use ${HTTP_STATUS_CATEGORIES.join(", ")} or all.`,
    );
  }
  const words = (options.query ?? "")
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word !== "");
  return HTTP_STATUSES.filter((entry) => {
    if (category !== "all" && entry.category !== category) return false;
    if (words.length === 0) return true;
    const haystack =
      `${entry.code} ${entry.name} ${entry.description} ${entry.guidance}`.toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}

function traits(status: HttpStatusInfo): string {
  const parts: string[] = [];
  parts.push(status.retryable ? "retryable" : "not normally retryable");
  if (status.cacheableByDefault) parts.push("cacheable by default");
  return parts.join(", ");
}

/** Human-readable detail for one lookup, assigned or not. */
export function formatHttpStatusLookup(lookup: HttpStatusLookup): string {
  const info = CATEGORY_INFO[lookup.category];
  if (lookup.status === null) {
    const nearest = lookup.nearest
      .map((entry) => `${entry.code} ${entry.name}`)
      .join(" and ");
    return [
      `${lookup.code} is not an assigned HTTP status code.`,
      `Class: ${info.range} ${info.label} — ${info.meaning}`,
      nearest ? `Nearest assigned codes: ${nearest}.` : "",
      "Avoid inventing codes: use an assigned code, or an unassigned code in the right class only inside a private API.",
    ]
      .filter((line) => line !== "")
      .join("\n");
  }
  const status = lookup.status;
  return [
    `${status.code} ${status.name}`,
    `Class: ${info.range} ${info.label} (${traits(status)})`,
    status.description,
    `Guidance: ${status.guidance}`,
  ].join("\n");
}

/** One line per code, grouped under a count header. */
export function formatHttpStatusSearch(
  results: HttpStatusInfo[],
  options: HttpStatusSearchOptions = {},
): string {
  if (results.length === 0) {
    const what = options.query
      ? ` matching "${options.query}"`
      : options.category && options.category !== "all"
        ? ` in category "${options.category}"`
        : "";
    return `No HTTP status codes${what}. Try a shorter keyword, or search a class such as client-error.`;
  }
  const lines = results.map(
    (entry) => `${entry.code} ${entry.name} — ${entry.description}`,
  );
  return [`${results.length} HTTP status code(s):`, ...lines].join("\n");
}
