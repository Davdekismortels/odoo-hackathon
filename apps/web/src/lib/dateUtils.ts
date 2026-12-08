export const STOP_DATE_MIN = "2000-01-01";
export const STOP_DATE_MAX = "2099-12-31";
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Normalizes an ISO timestamp or YYYY-MM-DD date string into YYYY-MM-DD for <input type="date">.
 */
export function toDateInputValue(value?: string | null): string {
  if (!value) return "";
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    const candidate = trimmed.slice(0, 10);
    return ISO_DATE_RE.test(candidate) ? candidate : "";
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toISOString().slice(0, 10);
}

/**
 * Validates stop arrival and departure dates before calling the API.
 */
export function validateStopDates(arrivalDate: string, departureDate: string): string | null {
  if (!arrivalDate || !departureDate) {
    return "Please select both arrival and departure dates.";
  }
  if (!ISO_DATE_RE.test(arrivalDate) || !ISO_DATE_RE.test(departureDate)) {
    return "Dates must be in YYYY-MM-DD format.";
  }
  if (arrivalDate < STOP_DATE_MIN || arrivalDate > STOP_DATE_MAX) {
    return `Arrival date must be between ${STOP_DATE_MIN} and ${STOP_DATE_MAX}.`;
  }
  if (departureDate < STOP_DATE_MIN || departureDate > STOP_DATE_MAX) {
    return `Departure date must be between ${STOP_DATE_MIN} and ${STOP_DATE_MAX}.`;
  }
  if (departureDate < arrivalDate) {
    return "Departure date must be on or after arrival date.";
  }
  return null;
}

/**
 * Extracts the server-provided error message from an Axios/API failure response.
 */
export function extractApiErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === "object") {
    const response = (
      err as {
        response?: { data?: { error?: { message?: string }; message?: string } };
      }
    ).response;
    const apiMsg = response?.data?.error?.message || response?.data?.message;
    if (typeof apiMsg === "string" && apiMsg.trim()) return apiMsg;
  }
  if (err instanceof Error && err.message.trim()) return err.message;
  return fallback;
}
