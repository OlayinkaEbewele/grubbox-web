/**
 * The API's error envelope, as one class used on both sides of the
 * backend-for-frontend: route handlers throw it, and the browser helpers
 * rebuild it from the JSON they get back.
 *
 * `message` is written by the API to be shown to people as it is.
 */
export interface ApiErrorBody {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: Record<string, unknown>;

  constructor(status: number, body: ApiErrorBody) {
    super(body.message);
    this.name = "ApiError";
    this.status = status;
    this.code = body.code;
    this.details = body.details ?? {};
  }

  /** Per-field messages from `422 VALIDATION_FAILED`, keyed by field name. */
  get fields(): Record<string, string> {
    const fields = this.details.fields;
    return typeof fields === "object" && fields !== null
      ? (fields as Record<string, string>)
      : {};
  }

  toJSON(): { error: ApiErrorBody } {
    return {
      error: { code: this.code, message: this.message, details: this.details },
    };
  }
}

export const NETWORK_ERROR: ApiErrorBody = {
  code: "NETWORK_ERROR",
  message: "We couldn’t reach Grub Box. Check your connection and try again.",
};

/** Reads an error body, falling back to a generic one for non-JSON failures. */
export function errorFromBody(status: number, body: unknown): ApiError {
  const error = (body as { error?: Partial<ApiErrorBody> } | null)?.error;
  if (error && typeof error.code === "string") {
    return new ApiError(status, {
      code: error.code,
      message: error.message ?? "Something went wrong. Please try again.",
      details: error.details,
    });
  }
  return new ApiError(status, {
    code: status >= 500 ? "SERVER_ERROR" : "REQUEST_FAILED",
    message: "Something went wrong on our side. Please try again.",
  });
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

/** A message for any thrown value, for places that just need to show one. */
export function messageOf(error: unknown): string {
  if (isApiError(error)) return error.message;
  return "Something went wrong. Please try again.";
}
