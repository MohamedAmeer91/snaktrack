import { identityCopy } from "../config/identity.config.js";

export const SNACK_BUDGET_CONFIG = Object.freeze({
  // BigCorp Gratitude Alignment Day memo: standard per-snack cap, and the
  // elevated cap on the third Thursday of each month when paired with a
  // genuine gratitude note.
  standardCap: 5,
  gratitudeAlignmentDayCap: 7.5,
});

const GRATITUDE_KEYWORDS = Object.freeze(["thank", "grateful", "appreciate", "gratitude"]);
const THURSDAY = 4;

export function approveSnackRequest(request, existingRequests = [], evaluationDate = new Date()) {
  if (!request) {
    return {
      ok: false,
      code: "request-not-found",
      status: "pending",
      message: identityCopy.notices.notFound,
    };
  }

  const hasApprovedSnackThisWeek = existingRequests.some(
    (other) =>
      other.requester === request.requester &&
      other.status === "approved" &&
      isSameWeek(other.requestedAt, request.requestedAt),
  );

  if (hasApprovedSnackThisWeek) {
    return {
      ok: false,
      code: "weekly-limit-exceeded",
      status: "pending",
      message: identityCopy.notices.weeklyLimitExceeded(request),
    };
  }

  const budget = getSnackBudgetCap(request, evaluationDate);
  const itemCost = Number(request.itemCost || 0);
  const overage = roundMoney(itemCost - budget);

  if (overage > 0 && !request.overrideApproved) {
    return {
      ok: false,
      code: "requires-budget-override",
      status: "pending",
      message: identityCopy.notices.budgetOverride(request, budget, overage),
      budget,
      overage,
    };
  }

  return {
    ok: true,
    status: "approved",
    message: identityCopy.notices.success(request),
  };
}

export function getSnackBudgetCap(request, evaluationDate = new Date()) {
  if (isGratitudeAlignmentDay(evaluationDate) && hasGenuineGratitudeNote(request)) {
    return SNACK_BUDGET_CONFIG.gratitudeAlignmentDayCap;
  }

  return SNACK_BUDGET_CONFIG.standardCap;
}

export function isGratitudeAlignmentDay(evaluationDate) {
  const date = parseDateOnly(evaluationDate);
  const thirdThursday = getThirdThursdayOfMonth(date.getUTCFullYear(), date.getUTCMonth());

  return (
    date.getUTCFullYear() === thirdThursday.getUTCFullYear() &&
    date.getUTCMonth() === thirdThursday.getUTCMonth() &&
    date.getUTCDate() === thirdThursday.getUTCDate()
  );
}

function getThirdThursdayOfMonth(year, month) {
  const firstDayOfWeek = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const firstThursdayDate = 1 + ((THURSDAY - firstDayOfWeek + 7) % 7);

  return new Date(Date.UTC(year, month, firstThursdayDate + 14));
}

function hasGenuineGratitudeNote(request) {
  const notes = String(request.notes || "").toLowerCase();

  return GRATITUDE_KEYWORDS.some((keyword) => notes.includes(keyword));
}

function isSameWeek(dateA, dateB) {
  return getWeekStart(parseDateOnly(dateA)).getTime() === getWeekStart(parseDateOnly(dateB)).getTime();
}

function getWeekStart(date) {
  const daysSinceMonday = (date.getUTCDay() + 6) % 7;
  const start = new Date(date);

  start.setUTCDate(date.getUTCDate() - daysSinceMonday);

  return start;
}

function parseDateOnly(value) {
  if (value instanceof Date) {
    return new Date(Date.UTC(value.getFullYear(), value.getMonth(), value.getDate()));
  }

  return new Date(`${value}T12:00:00Z`);
}

function roundMoney(value) {
  return Number(value.toFixed(2));
}
