import { API_BASE_URL } from './config';
import { getAuthToken } from './authToken';

/**
 * POSTs multipart form data (file uploads) to the API.
 *
 * Uses XMLHttpRequest on purpose: Expo SDK 57 replaces the global `fetch`
 * with expo/fetch, which can't send React Native file parts
 * (`{ uri, name, type }`) and fails with "Unsupported FormDataPart
 * implementation". React Native's XMLHttpRequest streams those files natively.
 */
export function postForm<T = any>(path: string, form: FormData): Promise<{ ok: boolean; status: number; data: T }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE_URL}${path}`);
    const token = getAuthToken();
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('Accept', 'application/json');
    xhr.timeout = 120000;
    xhr.onload = () => {
      let data: any = {};
      try {
        data = xhr.responseText ? JSON.parse(xhr.responseText) : {};
      } catch {
        data = {};
      }
      resolve({ ok: xhr.status >= 200 && xhr.status < 300, status: xhr.status, data });
    };
    xhr.onerror = () => reject(new Error('Network error. Check your connection and try again.'));
    xhr.ontimeout = () => reject(new Error('Upload timed out. Please try again.'));
    xhr.send(form);
  });
}
