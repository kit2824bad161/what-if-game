import { createClient } from '@supabase/supabase-js';
import { config } from './env.js';

/**
 * Global cache across warm serverless function invocations (Vercel / AWS Lambda)
 */
let cached = global.__supabaseCache;

if (!cached) {
  cached = global.__supabaseCache = {
    client: null,
    isConnected: false,
    status: 'disconnected',
    promise: null,
    lastError: null,
  };
}

/**
 * Sanitizes Supabase URL for safe logging and diagnostics (never exposes keys)
 */
export const sanitizeSupabaseUrl = (url) => {
  if (!url || typeof url !== 'string') return 'not_configured';
  try {
    const parsed = new URL(url);
    return `${parsed.protocol}//${parsed.hostname}`;
  } catch {
    return 'invalid_url';
  }
};

/**
 * Returns the singleton Supabase client, or null if credentials are missing
 */
export const getSupabaseClient = () => {
  if (cached.client) return cached.client;
  if (!config.supabase.hasCredentials) return null;

  cached.client = createClient(config.supabase.url, config.supabase.activeKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return cached.client;
};

/**
 * Returns the Supabase client or throws a clear error when unavailable
 */
export const requireSupabase = () => {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in server/.env.');
  }
  return client;
};

/**
 * Verifies connection to Supabase PostgreSQL with connection reuse for serverless and persistent runtimes
 */
export const connectDB = async () => {
  if (cached.isConnected && cached.client) {
    return cached.client;
  }

  if (cached.promise) {
    return cached.promise;
  }

  if (!config.supabase.hasCredentials) {
    console.warn('[Database] SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not configured in environment.');
    cached.status = 'disconnected';
    cached.isConnected = false;
    return null;
  }

  const client = getSupabaseClient();
  cached.status = 'connecting';

  cached.promise = (async () => {
    try {
      const { error } = await client
        .from('movies')
        .select('movie_id', { count: 'exact', head: true });

      if (error) {
        throw new Error(error.message || 'Supabase health query failed');
      }

      cached.isConnected = true;
      cached.status = 'connected';
      cached.lastError = null;
      console.log(`[Database] Supabase PostgreSQL connected successfully: ${sanitizeSupabaseUrl(config.supabase.url)}`);
      return client;
    } catch (error) {
      cached.isConnected = false;
      cached.status = 'disconnected';
      cached.lastError = error.message;
      console.error(`[Database] Supabase connection failed: ${error.message}`);
      console.warn(`[Database] Target URL: ${sanitizeSupabaseUrl(config.supabase.url)}`);
      return null;
    } finally {
      cached.promise = null;
    }
  })();

  return cached.promise;
};

/**
 * Resets cached Supabase client state on graceful shutdown
 */
export const disconnectDB = async () => {
  cached.isConnected = false;
  cached.status = 'disconnected';
  cached.promise = null;
  cached.client = null;
};

/**
 * Quick boolean check for active Supabase connection
 */
export const isDbConnected = () => Boolean(cached.isConnected && cached.client);

/**
 * Safe connection diagnostics without exposing credentials
 */
export const getConnectionStatus = () => {
  let maskedHost = null;
  if (config.supabase.url) {
    try {
      const hostname = new URL(config.supabase.url).hostname;
      maskedHost = hostname.split('.')[0] + '.supabase.co';
    } catch {
      maskedHost = null;
    }
  }

  return {
    isConnected: cached.isConnected,
    status: cached.status,
    provider: 'supabase',
    database: 'postgres',
    host: maskedHost,
  };
};
