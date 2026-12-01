export class ApiError extends Error {
  constructor({ status, code, message, details = null }) {
    super(message || 'Request failed.');
    this.name = 'ApiError';
    this.status = status;
    this.code = code || 'API_ERROR';
    this.details = details;
  }
}

async function requestJson(path, options = {}) {
  const {
    method = 'GET',
    body,
    headers = {},
  } = options;

  const requestHeaders = { ...headers };
  if (body !== undefined && !requestHeaders['Content-Type']) {
    requestHeaders['Content-Type'] = 'application/json';
  }

  let response;
  try {
    response = await fetch(path, {
      method,
      credentials: 'include',
      headers: requestHeaders,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch (err) {
    throw new ApiError({
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Could not reach the server. Please check your connection and try again.',
    });
  }

  let data = null;
  try {
    data = await response.json();
  } catch (_) {
    data = null;
  }

  if (!response.ok) {
    throw new ApiError({
      status: response.status,
      code: data?.error?.code || 'API_ERROR',
      message: data?.error?.message || `Request failed with status ${response.status}.`,
      details: data?.error?.details || null,
    });
  }

  return data;
}

export function submitCustomerRequirement(payload, idempotencyKey) {
  const headers = {};
  if (idempotencyKey) {
    headers['Idempotency-Key'] = idempotencyKey;
  }
  return requestJson('/api/customer-requirements', {
    method: 'POST',
    headers,
    body: payload,
  });
}

export function submitWhatsAppConsent(submissionId, { whatsappConsentAccepted, consentSource, claimToken }) {
  const body = {
    whatsappConsentAccepted,
    consentSource,
  };
  if (claimToken) {
    body.claimToken = claimToken;
  }
  return requestJson(`/api/customer-requirements/${encodeURIComponent(submissionId)}/whatsapp-consent`, {
    method: 'POST',
    body,
  });
}

export function fetchCustomerRequirement(submissionId, claimToken) {
  const headers = {};
  if (claimToken) {
    headers['x-claim-token'] = claimToken;
  }
  return requestJson(`/api/customer-requirements/${encodeURIComponent(submissionId)}`, {
    method: 'GET',
    headers,
  });
}

export function updateRequirementInterest(submissionId, { interestStatus, claimToken }) {
  const body = { interestStatus };
  if (claimToken) {
    body.claimToken = claimToken;
  }
  return requestJson(`/api/customer-requirements/${encodeURIComponent(submissionId)}/interest`, {
    method: 'PATCH',
    body,
  });
}
