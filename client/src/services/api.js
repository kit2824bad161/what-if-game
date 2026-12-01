/**
 * WHAT IF — The Alternate Movie Universe
 * Centralized API Service Configuration
 * 
 * Resolves API Base URL:
 * 1. If VITE_API_URL is configured (e.g. in Vercel or client/.env), normalizes it to guarantee
 *    a clean URL with protocol and trailing '/api' without double '/api/api' prefixes.
 * 2. If running on a local private LAN IP (e.g. 192.168.x.x or 10.x.x.x), connects to port 5000: http://<LAN-IP>:5000/api
 * 3. Default to '/api' for localhost development (served via Vite proxy) or same-origin deployments.
 */
let hasWarnedMissingProdApiUrl = false;

export const normalizeEnvUrl = (rawUrl) => {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  let trimmed = rawUrl.trim().replace(/^['"]|['"]$/g, '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';

  // If user configured a domain without protocol (e.g. my-backend.vercel.app),
  // prepend https:// (or http:// for localhost/LAN) so fetch() never treats it as a relative path.
  if (!/^https?:\/\//i.test(trimmed) && !trimmed.startsWith('/')) {
    const isLocalHost = /^(localhost|127\.0\.0\.1|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(trimmed);
    trimmed = `${isLocalHost ? 'http' : 'https'}://${trimmed}`;
  }

  return trimmed;
};

export const getApiBaseUrl = () => {
  const normalizedEnv = normalizeEnvUrl(import.meta.env?.VITE_API_URL);
  if (normalizedEnv) {
    return /\/api$/i.test(normalizedEnv)
      ? normalizedEnv.replace(/\/api$/i, '/api')
      : `${normalizedEnv}/api`;
  }

  if (typeof window !== 'undefined' && window.location) {
    const hostname = window.location.hostname;
    const protocol = window.location.protocol === 'https:' ? 'https:' : 'http:';

    // Support local LAN device testing (e.g. testing from mobile or another laptop on same Wi-Fi)
    const isLanIp = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(hostname);
    if (isLanIp) {
      return `${protocol}//${hostname}:5000/api`;
    }

    // In production without explicit VITE_API_URL, warn once because separate Vercel deployments
    // require VITE_API_URL pointing to the deployed backend project.
    if (hostname !== 'localhost' && hostname !== '127.0.0.1') {
      if (!hasWarnedMissingProdApiUrl) {
        hasWarnedMissingProdApiUrl = true;
        console.warn(
          '[API Config] VITE_API_URL is not set. Requests are falling back to same-origin "/api". ' +
          'If client and server are deployed separately (e.g. on Vercel), set VITE_API_URL to your backend URL and redeploy.'
        );
      }
      return '/api';
    }
  }

  return '/api';
};

/**
 * Universal API fetch wrapper with centralized error handling and safe JSON parsing
 */
async function apiRequest(endpoint, options = {}) {
  const apiBase = getApiBaseUrl();
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const url = `${apiBase}${cleanEndpoint}`;
  const method = (options.method || 'GET').toUpperCase();

  const config = {
    ...options,
    method,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  };

  if (options.body && typeof options.body === 'object') {
    config.body = JSON.stringify(options.body);
  }

  try {
    const response = await fetch(url, config);

    // Safely parse JSON or handle plain text / HTML error responses gracefully
    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    let data;
    if (contentType.includes('application/json')) {
      data = await response.json();
    } else {
      const text = await response.text();
      if (contentType.includes('text/html') || /^\s*<!doctype\s+html/i.test(text)) {
        throw new Error(
          `API request (${method} ${url}) received HTML instead of JSON. ` +
          'Check that VITE_API_URL is set to your deployed backend URL (e.g. https://your-server.vercel.app/api) and redeploy.'
        );
      }
      data = { message: text || `HTTP ${response.status} ${response.statusText}`.trim() };
    }

    if (!response.ok) {
      if (response.status === 405) {
        const detail = data?.message && !/^HTTP\s*405/i.test(data.message) ? ` (${data.message})` : '';
        throw new Error(
          `HTTP 405 Method Not Allowed at ${method} ${url}${detail}. ` +
          'Ensure VITE_API_URL points to your Express backend deployment (not the static frontend host) and redeploy.'
        );
      }
      const errorMsg = data.message || data.error || `Request failed with status ${response.status}`;
      throw new Error(errorMsg);
    }

    return data;
  } catch (err) {
    console.error(`[API Error] ${endpoint}:`, err.message);
    throw err;
  }
}

export const api = {
  // System Health & Integrations
  getHealth: () => apiRequest('/health'),

  // Movies
  getMovies: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/movies${query ? `?${query}` : ''}`);
  },
  getFeaturedMovies: () => apiRequest('/movies/featured'),
  getMovieById: (movieId) => apiRequest(`/movies/${movieId}`),
  getMovieCanon: (movieId) => apiRequest(`/movies/${movieId}/canon`),
  resolveMovie: (body) => apiRequest('/movies/resolve', { method: 'POST', body }),

  // RAG & Generation
  retrieveChunks: (body) => apiRequest('/rag/retrieve', { method: 'POST', body }),
  generateBranches: (body) => apiRequest('/rag/generate-branches', { method: 'POST', body }),
  generateExactStory: (body) => apiRequest('/rag/exact-story', { method: 'POST', body }),
  continueTimeline: (body) => apiRequest('/rag/continue-timeline', { method: 'POST', body }),

  // Saved Timelines
  getSavedTimelines: (guestId) => apiRequest(`/timelines?guestId=${encodeURIComponent(guestId)}`),
  getTimelineById: (timelineId) => apiRequest(`/timelines/${timelineId}`),
  saveTimeline: (body) => apiRequest('/timelines', { method: 'POST', body }),
  updateTimeline: (timelineId, body) => apiRequest(`/timelines/${timelineId}`, { method: 'PUT', body }),
  appendTurnToTimeline: (timelineId, turn) => apiRequest(`/timelines/${timelineId}/turn`, { method: 'POST', body: { turn } }),
  deleteTimeline: (timelineId) => apiRequest(`/timelines/${timelineId}`, { method: 'DELETE' }),

  // Admin Diagnostics
  getAdminStatus: (adminKey) => apiRequest('/admin/status', { headers: { 'x-admin-key': adminKey } }),
  getAdminJobs: (adminKey) => apiRequest('/admin/jobs', { headers: { 'x-admin-key': adminKey } }),
  getAdminChunks: (movieId, adminKey) => apiRequest(`/admin/chunks/${movieId}`, { headers: { 'x-admin-key': adminKey } }),
  testRetrieval: (body, adminKey) => apiRequest('/admin/test-retrieval', { method: 'POST', body, headers: { 'x-admin-key': adminKey } }),
  reseedMovies: (adminKey) => apiRequest('/admin/reseed', { method: 'POST', headers: { 'x-admin-key': adminKey } }),
};
