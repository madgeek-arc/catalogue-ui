const FAST_RETRIES = 120;
const FAST_DELAY = 1000;
const SLOW_DELAY = 10_000;

/**
 * Decides whether and when a STOMP over SockJS connection is opened again.
 * A lost connection is retried every second for about two minutes, then every 10 seconds. Retrying stops when the
 * server refuses a frame or the login session is gone.
 */
export class WsReconnect {
  private attempt = 0;
  private failures = 0;

  constructor(private readonly url: string, private readonly label: string) {}

  /** Starts a connection attempt, which replaces any earlier one. Pass the returned id to {@link lost}. */
  begin(): number {
    return ++this.attempt;
  }

  connected() {
    this.failures = 0;
  }

  /** Cancels a pending retry and ignores the closing of the current connection. */
  stop() {
    this.attempt++;
  }

  /**
   * Schedules a retry. One failure can be reported more than once (an ERROR frame, then the socket closing), so only
   * the first report of an attempt counts.
   *
   * @returns whether the server refused the connection, which is then not retried
   * @param error what STOMP passed to its error callback: the ERROR frame, or a string when the connection was lost
   */
  lost(attempt: number, connect: () => void, error?: unknown): boolean {
    if (attempt !== this.attempt) return false;
    const pending = ++this.attempt;

    const frame = error as { command?: string; headers?: Record<string, string> } | undefined;
    if (frame?.command === 'ERROR') {
      console.warn(`[${this.label}] STOMP: Refused by the server, not reconnecting. Reason: ${frame.headers?.['message'] ?? 'unknown'}`);
      return true;
    }

    const delay = this.failures >= FAST_RETRIES ? SLOW_DELAY : FAST_DELAY;
    this.failures++;
    console.log(`[${this.label}] STOMP: Reconnecting...${this.failures}`);
    setTimeout(async () => {
      if (pending !== this.attempt) return;
      const loggedOut = await this.isLoggedOut();
      if (pending !== this.attempt) return;
      if (loggedOut) {
        console.warn(`[${this.label}] STOMP: Login required, not reconnecting`);
        return;
      }
      connect();
    }, delay);
    return false;
  }

  /** SockJS reports a missing session like any lost connection, so the endpoint is asked directly. */
  private async isLoggedOut(): Promise<boolean> {
    try {
      const response = await fetch(`${this.url}/info`, {credentials: 'include', redirect: 'manual', cache: 'no-store'});
      return response.type === 'opaqueredirect' || response.status === 401 || response.status === 403;
    } catch {
      return false; // server unreachable: keep retrying
    }
  }
}
