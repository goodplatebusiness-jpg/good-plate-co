import type { ValidationResult } from "./customer-requirement.ts";

export const ADMIN_LEADS_DEFAULT_PAGE = 1;
export const ADMIN_LEADS_DEFAULT_LIMIT = 20;
export const ADMIN_LEADS_MAX_LIMIT = 50;
export const ADMIN_LEADS_MAX_SEARCH_LENGTH = 100;

export const VALID_ADMIN_INTEREST_FILTERS = [
  "PENDING",
  "INTERESTED",
  "NOT_INTERESTED",
] as const;
export type AdminInterestFilter = (typeof VALID_ADMIN_INTEREST_FILTERS)[number];

export const VALID_ADMIN_VISITOR_TYPES = [
  "ALL",
  "ANONYMOUS",
  "REGISTERED",
] as const;
export type AdminVisitorTypeFilter = (typeof VALID_ADMIN_VISITOR_TYPES)[number];

export const VALID_ADMIN_SORT_BY = ["createdAt", "interestedAt"] as const;
export type AdminLeadsSortBy = (typeof VALID_ADMIN_SORT_BY)[number];

export const VALID_ADMIN_SORT_ORDER = ["asc", "desc"] as const;
export type AdminLeadsSortOrder = (typeof VALID_ADMIN_SORT_ORDER)[number];

export interface ValidatedAdminLeadsQuery {
  page: number;
  limit: number;
  interestStatus: AdminInterestFilter | null;
  visitorType: AdminVisitorTypeFilter;
  search: string | null;
  sortBy: AdminLeadsSortBy;
  sortOrder: AdminLeadsSortOrder;
}

const POSITIVE_INT_REGEX = /^\d+$/;
const CONTROL_CHAR_REGEX = /[\x00-\x1f\x7f]/;

export function validateAdminLeadsQuery(
  searchParams: URLSearchParams
): ValidationResult<ValidatedAdminLeadsQuery> {
  const fieldErrors: Record<string, string> = {};

  let page = ADMIN_LEADS_DEFAULT_PAGE;
  const rawPage = searchParams.get("page");
  if (rawPage !== null && rawPage.trim() !== "") {
    const trimmed = rawPage.trim();
    if (!POSITIVE_INT_REGEX.test(trimmed)) {
      fieldErrors.page = "page must be a positive integer.";
    } else {
      const parsed = Number(trimmed);
      if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 100_000) {
        fieldErrors.page = "page must be an integer between 1 and 100000.";
      } else {
        page = parsed;
      }
    }
  }

  let limit = ADMIN_LEADS_DEFAULT_LIMIT;
  const rawLimit = searchParams.get("limit");
  if (rawLimit !== null && rawLimit.trim() !== "") {
    const trimmed = rawLimit.trim();
    if (!POSITIVE_INT_REGEX.test(trimmed)) {
      fieldErrors.limit = "limit must be a positive integer.";
    } else {
      const parsed = Number(trimmed);
      if (
        !Number.isSafeInteger(parsed) ||
        parsed < 1 ||
        parsed > ADMIN_LEADS_MAX_LIMIT
      ) {
        fieldErrors.limit = `limit must be an integer between 1 and ${ADMIN_LEADS_MAX_LIMIT}.`;
      } else {
        limit = parsed;
      }
    }
  }

  let interestStatus: AdminInterestFilter | null = null;
  const rawInterest = searchParams.get("interestStatus");
  if (rawInterest !== null && rawInterest.trim() !== "") {
    const normalized = rawInterest.trim().toUpperCase();
    if (
      !VALID_ADMIN_INTEREST_FILTERS.includes(normalized as AdminInterestFilter)
    ) {
      fieldErrors.interestStatus = `interestStatus must be one of: ${VALID_ADMIN_INTEREST_FILTERS.join(", ")}.`;
    } else {
      interestStatus = normalized as AdminInterestFilter;
    }
  }

  let visitorType: AdminVisitorTypeFilter = "ALL";
  const rawVisitorType = searchParams.get("visitorType");
  if (rawVisitorType !== null && rawVisitorType.trim() !== "") {
    const normalized = rawVisitorType.trim().toUpperCase();
    if (
      !VALID_ADMIN_VISITOR_TYPES.includes(normalized as AdminVisitorTypeFilter)
    ) {
      fieldErrors.visitorType = `visitorType must be one of: ${VALID_ADMIN_VISITOR_TYPES.join(", ")}.`;
    } else {
      visitorType = normalized as AdminVisitorTypeFilter;
    }
  }

  let search: string | null = null;
  const rawSearch = searchParams.get("search");
  if (rawSearch !== null) {
    const trimmed = rawSearch.trim();
    if (trimmed.length > ADMIN_LEADS_MAX_SEARCH_LENGTH) {
      fieldErrors.search = `search must not exceed ${ADMIN_LEADS_MAX_SEARCH_LENGTH} characters.`;
    } else if (CONTROL_CHAR_REGEX.test(trimmed)) {
      fieldErrors.search = "search contains invalid control characters.";
    } else if (trimmed.length > 0) {
      search = trimmed;
    }
  }

  let sortBy: AdminLeadsSortBy = "createdAt";
  const rawSortBy = searchParams.get("sortBy");
  if (rawSortBy !== null && rawSortBy.trim() !== "") {
    const trimmed = rawSortBy.trim();
    if (!VALID_ADMIN_SORT_BY.includes(trimmed as AdminLeadsSortBy)) {
      fieldErrors.sortBy = `sortBy must be one of: ${VALID_ADMIN_SORT_BY.join(", ")}.`;
    } else {
      sortBy = trimmed as AdminLeadsSortBy;
    }
  }

  let sortOrder: AdminLeadsSortOrder = "desc";
  const rawSortOrder = searchParams.get("sortOrder");
  if (rawSortOrder !== null && rawSortOrder.trim() !== "") {
    const normalized = rawSortOrder.trim().toLowerCase();
    if (!VALID_ADMIN_SORT_ORDER.includes(normalized as AdminLeadsSortOrder)) {
      fieldErrors.sortOrder = `sortOrder must be one of: ${VALID_ADMIN_SORT_ORDER.join(", ")}.`;
    } else {
      sortOrder = normalized as AdminLeadsSortOrder;
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, fieldErrors };
  }

  return {
    ok: true,
    data: {
      page,
      limit,
      interestStatus,
      visitorType,
      search,
      sortBy,
      sortOrder,
    },
  };
}
