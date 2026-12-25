import axios from 'axios';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.PROD ? '/api/v1' : 'http://localhost:5000/api/v1');

// Access token lives strictly in JS memory (never localStorage or sessionStorage)
let accessToken = null;
let sessionExpiredHandler = null;
let refreshPromise = null;

export function setAccessToken(token) {
  accessToken = token || null;
}

export function getAccessToken() {
  return accessToken;
}

export function registerSessionExpiredHandler(handler) {
  sessionExpiredHandler = handler;
}

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 20000,
  headers: {
    'Content-Type': 'application/json',
  },
});

const AUTH_SKIP_REFRESH_PATHS = [
  '/auth/login',
  '/auth/register/candidate',
  '/auth/register/recruiter',
  '/auth/accept-invitation',
  '/auth/refresh',
  '/auth/logout',
];

function shouldSkipRefresh(url = '') {
  return AUTH_SKIP_REFRESH_PATHS.some((path) => url.includes(path));
}

/**
 * Performs a single deduplicated refresh request so concurrent 401 responses
 * or React StrictMode double-mounts never trigger parallel token rotation.
 */
export async function requestTokenRefresh() {
  if (!refreshPromise) {
    refreshPromise = api
      .post('/auth/refresh', {})
      .then((res) => {
        const data = res.data?.data;
        setAccessToken(data?.accessToken || null);
        return data;
      })
      .catch((err) => {
        setAccessToken(null);
        throw err;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

api.interceptors.request.use((config) => {
  if (accessToken && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;

    if (
      status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !shouldSkipRefresh(originalRequest.url)
    ) {
      originalRequest._retry = true;
      try {
        const refreshed = await requestTokenRefresh();
        if (refreshed?.accessToken) {
          originalRequest.headers.Authorization = `Bearer ${refreshed.accessToken}`;
          return api(originalRequest);
        }
      } catch (refreshError) {
        if (sessionExpiredHandler) {
          sessionExpiredHandler();
        }
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

export function extractErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (!error) return fallback;
  const serverMessage = error.response?.data?.error?.message;
  if (serverMessage) return serverMessage;
  if (error.code === 'ECONNABORTED') {
    return 'The request timed out. Please try again.';
  }
  if (error.message === 'Network Error') {
    return 'Unable to reach the TalentIQ server. Please ensure the backend is running.';
  }
  return error.message || fallback;
}

export function extractFieldErrors(error) {
  const details = error.response?.data?.error?.details;
  if (!Array.isArray(details)) return {};
  return details.reduce((acc, item) => {
    if (item?.field && item?.message && !acc[item.field]) {
      acc[item.field] = item.message;
    }
    return acc;
  }, {});
}

export default api;
