export async function register() {
  // With a required URL missing, no request is served, so the health check fails.
  const { env } = await import('@/lib/env');
  if (process.env.NODE_ENV === 'development') {
    console.log(`[Server] Next.js server starting...`);
    console.log(`[Server] API_URL: ${env.apiUrl}`);
    console.log(`[Server] Node: ${globalThis.process?.version ?? 'unknown'}`);
    console.log(`[Server] ENV: ${process.env.NODE_ENV}`);
  }
}
