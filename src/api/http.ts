import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { API_BASE_URL } from './config';

/**
 * Thin HTTP layer for the FastAPI service: bearer token handling, JSON envelopes,
 * server errors mapped onto `ApiError`, and photo uploads.
 */

const TOKEN_KEY = '@site/token/v1';

export class ApiError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
    this.name = 'ApiError';
  }
}

let token: string | null = null;
let tokenLoaded = false;
let secureAvailable: boolean | null = null;

let unauthorizedHandler: (() => void) | null = null;
/** AppContext registers this so any 401 anywhere signs the user out immediately. */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

async function secureOk(): Promise<boolean> {
  if (secureAvailable === null) {
    try {
      secureAvailable = await SecureStore.isAvailableAsync();
    } catch {
      secureAvailable = false;
    }
  }
  return secureAvailable;
}

async function loadToken(): Promise<string | null> {
  if (!tokenLoaded) {
    if (await secureOk()) {
      token = await SecureStore.getItemAsync(TOKEN_KEY).catch(() => null);
      if (!token) {
        // migrate a token stored by older builds in AsyncStorage
        const legacy = await AsyncStorage.getItem(TOKEN_KEY);
        if (legacy) {
          token = legacy;
          await SecureStore.setItemAsync(TOKEN_KEY, legacy).catch(() => undefined);
          await AsyncStorage.removeItem(TOKEN_KEY).catch(() => undefined);
        }
      }
    } else {
      token = await AsyncStorage.getItem(TOKEN_KEY);
    }
    tokenLoaded = true;
  }
  return token;
}

export async function setToken(next: string | null): Promise<void> {
  token = next;
  tokenLoaded = true;
  if (await secureOk()) {
    if (next) await SecureStore.setItemAsync(TOKEN_KEY, next);
    else await SecureStore.deleteItemAsync(TOKEN_KEY);
    await AsyncStorage.removeItem(TOKEN_KEY).catch(() => undefined);
  } else if (next) {
    await AsyncStorage.setItem(TOKEN_KEY, next);
  } else {
    await AsyncStorage.removeItem(TOKEN_KEY);
  }
}

export async function currentToken(): Promise<string | null> {
  return loadToken();
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  timeoutMs?: number;
}

function parseJson(text: string): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function errorFrom(status: number, payload: unknown): ApiError {
  const detail = (payload as { detail?: unknown } | null)?.detail;
  if (detail && typeof detail === 'object') {
    const { code, message } = detail as { code?: string; message?: string };
    if (code && message) return new ApiError(code, message);
  }
  if (typeof detail === 'string') return new ApiError(`HTTP_${status}`, detail);
  if (status === 401) return new ApiError('SESSION_EXPIRED', 'Your session has expired. Sign in again.');
  return new ApiError(`HTTP_${status}`, 'The site server rejected that request. Try again.');
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, headers = {}, timeoutMs = 15000 } = options;
  const auth = await loadToken();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(auth ? { Authorization: `Bearer ${auth}` } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(
      'NETWORK',
      `Can’t reach the site server. Check your connection and that the API is running at ${API_BASE_URL}.`,
    );
  } finally {
    clearTimeout(timer);
  }

  if (response.status === 204) return undefined as T;

  const text = await response.text();
  const payload = parseJson(text);
  if (!response.ok) {
    const err = errorFrom(response.status, payload);
    if (response.status === 401) unauthorizedHandler?.();
    throw err;
  }
  return payload as T;
}

/** Records store server-relative media paths (/v1/media/<file>); resolve for display. */
export function mediaUrl(uri: string): string {
  if (uri.startsWith('/')) return `${API_BASE_URL}${uri}`;
  return uri;
}

/** Photos come back from the picker as `file://` URIs; the API stores them by URL. */
function isRemote(uri: string): boolean {
  return /^(https?:|data:)/i.test(uri);
}

function mimeFor(uri: string): string {
  const ext = uri.split('?')[0].split('.').pop()?.toLowerCase();
  if (ext === 'png') return 'image/png';
  if (ext === 'heic' || ext === 'heif') return 'image/heic';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'pdf') return 'application/pdf';
  return 'image/jpeg';
}

export async function uploadPhoto(uri: string): Promise<string> {
  // Already-uploaded server paths and remote URLs pass through unchanged.
  if (isRemote(uri) || uri.startsWith('/')) return uri;

  const auth = await loadToken();
  const name = uri.split('/').pop()?.split('?')[0] || `site-photo-${Date.now()}.jpg`;
  const form = new FormData();
  // React Native's FormData takes {uri, name, type} file descriptors, not Blobs.
  form.append('file', { uri, name, type: mimeFor(uri) } as unknown as Blob);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/v1/uploads`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(auth ? { Authorization: `Bearer ${auth}` } : {}),
      },
      body: form,
    });
  } catch {
    throw new ApiError('UPLOAD_FAILED', 'Could not upload the photo. Check your connection.');
  } finally {
    clearTimeout(timer);
  }

  const text = await response.text();
  const payload = parseJson(text);
  if (!response.ok) {
    if (response.status === 401) unauthorizedHandler?.();
    throw errorFrom(response.status, payload);
  }
  const url = (payload as { url?: string } | null)?.url;
  if (!url) throw new ApiError('UPLOAD_FAILED', 'The server did not return a photo URL.');
  return url;
}

/** Uploads any local photo URIs in parallel and returns remote URLs. */
export async function uploadPhotos(uris: string[]): Promise<string[]> {
  if (uris.length === 0) return [];
  return Promise.all(uris.map((uri) => uploadPhoto(uri)));
}
