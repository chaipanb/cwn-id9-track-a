/**
 * Next.js (15) server start hook — called once per server process.
 * Starts the Outbox Dispatcher background loop inside the `web` container
 * (B06, DESIGN §6.3/§6.4). No extra compose service.
 * The dynamic import inside the NEXT_RUNTIME check keeps `pg` / node:* out of the
 * edge bundle. DISPATCHER_ENABLED=0 turns the loop off.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { ensureDispatcherStarted } = await import('./dispatcher');
    ensureDispatcherStarted();
  }
}
