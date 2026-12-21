'use client';

import axios, {
  AxiosError,
  AxiosInstance,
  HttpStatusCode,
  InternalAxiosRequestConfig,
  isAxiosError,
} from 'axios';
import { apiIdentifier, apiPassword, apiUrl, useServiceAuth } from '..';
import { reportAppError } from '../../utils/errorMonitoring';
import {
  ACTIVE_MEMBERSHIP_REQUIRED_MESSAGE,
  API_ERROR_CODES,
  INACTIVE_MEMBERSHIP_MESSAGE,
  INACTIVE_ORGANIZATION_MESSAGE,
  classifyAccessRestriction,
  isBlockedAccountError,
  readApiErrorCode,
  readApiErrorDetails,
  readApiErrorMessage,
  translateApiErrorMessage,
  unexpectedApiErrorText,
} from './apiErrorMessages';
import type { AccessRestrictionReason } from './apiErrorMessages';
import {
  clearLegacyLocalValue,
  migrateLegacyLocalValue,
  readSessionValue,
  writeSessionValue,
} from '../../modules/auth/utils/sessionStorage';

const JWT_STORAGE_KEY = 'qa_tracker_api_jwt';
const AUTH_CLEARED_EVENT = 'qa-tracker-auth-cleared';
const PROJECT_ARCHIVED_EVENT = 'qa-tracker-project-archived';
export { ACTIVE_MEMBERSHIP_REQUIRED_MESSAGE, INACTIVE_MEMBERSHIP_MESSAGE, INACTIVE_ORGANIZATION_MESSAGE };

export interface ApiError {
  error?: {
    status?: number;
    name?: string;
    message?: string;
    details?: unknown;
  };
  name?: string;
  code?: string | number;
  message?: string;
  request?: {
    url?: string;
  };
}

export type AxiosResponseError = AxiosError<ApiError>;

export const Http: AxiosInstance = axios.create({
  baseURL: apiUrl || undefined,
});

export const PublicHttp: AxiosInstance = axios.create({
  baseURL: apiUrl || undefined,
});

let authTokenPromise: Promise<string | null> | null = null;

export function isApiConfigured() {
  return Boolean(apiUrl);
}

export function getStoredToken() {
  if (typeof window === 'undefined') return null;
  return readSessionValue(JWT_STORAGE_KEY) ?? migrateLegacyLocalValue(JWT_STORAGE_KEY);
}

export type AuthClearedReason = 'expired' | AccessRestrictionReason;

export interface AuthClearedDetail {
  reason?: AuthClearedReason;
}

export function setStoredToken(token: string | null, reason?: AuthClearedReason) {
  if (typeof window === 'undefined') return;

  if (!token) {
    writeSessionValue(JWT_STORAGE_KEY, null);
    clearLegacyLocalValue(JWT_STORAGE_KEY);
    window.dispatchEvent(
      new CustomEvent<AuthClearedDetail>(AUTH_CLEARED_EVENT, { detail: { reason } }),
    );
    return;
  }

  writeSessionValue(JWT_STORAGE_KEY, token);
  clearLegacyLocalValue(JWT_STORAGE_KEY);
}

export function clearStoredToken(reason?: AuthClearedReason) {
  setStoredToken(null, reason);
}

export function toApiError(error: unknown) {
  if (isAxiosError<ApiError>(error)) {
    const status = error.response?.status;
    const code = readApiErrorCode(error.response?.data);
    const details = readApiErrorDetails(error.response?.data);
    const responseMessage = readApiErrorMessage(error.response?.data) || error.message;

    return {
      status,
      code,
      message:
        translateApiErrorMessage({ status, code, message: responseMessage, details }) ||
        unexpectedApiErrorText(),
      originalError: error,
    };
  }

  return {
    status: undefined,
    code: undefined,
    message: error instanceof Error ? error.message : unexpectedApiErrorText(),
    originalError: error,
  };
}

function readAxiosErrorInfo(error: unknown) {
  if (!isAxiosError<ApiError>(error)) return null;
  return {
    status: error.response?.status,
    code: readApiErrorCode(error.response?.data),
    details: readApiErrorDetails(error.response?.data),
    message: readApiErrorMessage(error.response?.data) || error.message,
  };
}

export function isActiveMembershipRequiredError(error: unknown) {
  const info = readAxiosErrorInfo(error);
  if (!info) return false;

  return (
    info.status === HttpStatusCode.Forbidden &&
    (info.code === 'MEMBERSHIP_REQUIRED' || info.message === ACTIVE_MEMBERSHIP_REQUIRED_MESSAGE)
  );
}

export function isBlockedAccountHttpError(error: unknown) {
  const info = readAxiosErrorInfo(error);
  return info ? isBlockedAccountError(info) : false;
}

export function getAccessRestrictionReason(error: unknown): AccessRestrictionReason | null {
  const info = readAxiosErrorInfo(error);
  return info ? classifyAccessRestriction(info) : null;
}

export function isDomainBackendError<T = any, D = any>(error: unknown): error is AxiosError<T, D> {
  return isAxiosError(error) && error.response?.status === HttpStatusCode.UnprocessableEntity;
}

export async function ensureAuthToken(forceRefresh = false): Promise<string | null> {
  if (!isApiConfigured()) {
    throw new Error('Backend API is not configured. Set VITE_API_URL.');
  }

  const existingToken = getStoredToken();
  if (!forceRefresh && existingToken) {
    return existingToken;
  }

  if (!useServiceAuth) {
    return null;
  }

  if (!apiIdentifier || !apiPassword) {
    throw new Error(
      'Backend service auth is not configured. Set VITE_API_IDENTIFIER and VITE_API_PASSWORD.',
    );
  }

  if (!authTokenPromise || forceRefresh) {
    authTokenPromise = PublicHttp.post('/api/auth/local', {
      identifier: apiIdentifier,
      password: apiPassword,
    })
      .then(response => {
        const token = response.data?.jwt as string | undefined;
        if (!token) {
          throw new Error('Backend authentication succeeded but no JWT was returned.');
        }

        setStoredToken(token);
        return token;
      })
      .catch(error => {
        clearStoredToken();
        throw error;
      })
      .finally(() => {
        authTokenPromise = null;
      });
  }

  return authTokenPromise;
}

export function getAuthClearedEventName() {
  return AUTH_CLEARED_EVENT;
}

export interface ProjectArchivedDetail {
  message: string;
}

/** Evento que se emite cuando la API rechaza una escritura porque el proyecto se archivó. */
export function getProjectArchivedEventName() {
  return PROJECT_ARCHIVED_EVENT;
}

function announceProjectArchived(error: AxiosResponseError) {
  if (typeof window === 'undefined') return;
  const info = readAxiosErrorInfo(error);
  if (info?.status !== HttpStatusCode.Conflict || info.code !== API_ERROR_CODES.PROJECT_ARCHIVED) return;

  window.dispatchEvent(
    new CustomEvent<ProjectArchivedDetail>(PROJECT_ARCHIVED_EVENT, {
      detail: { message: translateApiErrorMessage(info) },
    }),
  );
}

async function withAuthHeader(config: InternalAxiosRequestConfig) {
  const token = await ensureAuthToken();
  if (token) {
    config.headers.set('Authorization', `Bearer ${token}`);
  }
  return config;
}

Http.interceptors.request.use(async config => withAuthHeader(config));

Http.interceptors.response.use(
  response => response,
  (error: AxiosResponseError) => {
    const accessRestrictionReason = getAccessRestrictionReason(error);

    if (error.response?.status === HttpStatusCode.Unauthorized) {
      clearStoredToken('expired');
    } else if (accessRestrictionReason) {
      clearStoredToken(accessRestrictionReason);
    } else {
      announceProjectArchived(error);
    }

    if (isAxiosError(error)) {
      const requestUrl = error.config?.url ?? 'unknown URL';
      reportAppError(error, {
        area: 'http.private',
        message: `API request failed for ${requestUrl}.`,
        details: {
          requestUrl,
          status: error.response?.status,
          method: error.config?.method,
        },
      });
    }

    return Promise.reject(error);
  },
);

PublicHttp.interceptors.response.use(
  response => response,
  (error: AxiosResponseError) => {
    if (
      error.response?.status === HttpStatusCode.Unauthorized ||
      isActiveMembershipRequiredError(error)
    ) {
      clearStoredToken();
    }

    if (isAxiosError(error)) {
      const requestUrl = error.config?.url ?? 'unknown URL';
      reportAppError(error, {
        area: 'http.public',
        message: `Public API request failed for ${requestUrl}.`,
        details: {
          requestUrl,
          status: error.response?.status,
          method: error.config?.method,
        },
      });
    }

    return Promise.reject(error);
  },
);
