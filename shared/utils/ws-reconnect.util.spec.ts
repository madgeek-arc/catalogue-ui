import type { Mock } from 'vitest';
import { WsReconnect } from './ws-reconnect.util';

describe('WsReconnect', () => {
  const errorFrame = {command: 'ERROR', headers: {}, body: ''};
  let reconnect: WsReconnect;
  let connect: Mock<() => void>;
  let fetchMock: Mock;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    fetchMock = vi.fn().mockResolvedValue({type: 'basic', status: 200});
    vi.stubGlobal('fetch', fetchMock);
    connect = vi.fn<() => void>();
    reconnect = new WsReconnect('/api/websocket', 'test');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('reconnects once when the same failure is reported twice', async () => {
    const attempt = reconnect.begin();
    reconnect.lost(attempt, connect, 'Whoops! Lost connection');
    reconnect.lost(attempt, connect);

    await vi.advanceTimersByTimeAsync(1000);
    expect(connect).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/websocket/info');
  });

  it('does not reconnect after the server refuses a frame', async () => {
    const attempt = reconnect.begin();
    reconnect.lost(attempt, connect, errorFrame);
    reconnect.lost(attempt, connect);

    await vi.advanceTimersByTimeAsync(60_000);
    expect(connect).not.toHaveBeenCalled();
  });

  it('reports a refusal once and logs its reason', () => {
    const attempt = reconnect.begin();

    expect(reconnect.lost(attempt, connect, {...errorFrame, headers: {message: 'Access Denied'}})).toBe(true);
    expect(reconnect.lost(attempt, connect)).toBe(false);
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('Access Denied'));
  });

  it('does not report a lost connection as a refusal', () => {
    expect(reconnect.lost(reconnect.begin(), connect, 'Whoops! Lost connection')).toBe(false);
  });

  it.each([
    {type: 'basic', status: 401},
    {type: 'basic', status: 403},
    {type: 'opaqueredirect', status: 0},
  ])('does not reconnect without a login session: %o', async response => {
    fetchMock.mockResolvedValue(response);
    reconnect.lost(reconnect.begin(), connect);

    await vi.advanceTimersByTimeAsync(60_000);
    expect(connect).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('keeps reconnecting while the server is unreachable or failing', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValueOnce({type: 'basic', status: 502});
    for (let i = 1; i <= 2; i++) {
      reconnect.lost(reconnect.begin(), connect);
      await vi.advanceTimersByTimeAsync(1000);
      expect(connect).toHaveBeenCalledTimes(i);
    }
  });

  it('cancels a pending retry when stopped or replaced', async () => {
    reconnect.lost(reconnect.begin(), connect);
    reconnect.stop();
    reconnect.lost(reconnect.begin(), connect);
    reconnect.begin();

    await vi.advanceTimersByTimeAsync(60_000);
    expect(connect).not.toHaveBeenCalled();
  });

  it('slows down after 120 failures until a connection succeeds', async () => {
    for (let i = 0; i < 120; i++) {
      reconnect.lost(reconnect.begin(), connect);
      await vi.advanceTimersByTimeAsync(1000);
    }
    expect(connect).toHaveBeenCalledTimes(120);

    reconnect.lost(reconnect.begin(), connect);
    await vi.advanceTimersByTimeAsync(9000);
    expect(connect).toHaveBeenCalledTimes(120);
    await vi.advanceTimersByTimeAsync(1000);
    expect(connect).toHaveBeenCalledTimes(121);

    reconnect.connected();
    reconnect.lost(reconnect.begin(), connect);
    await vi.advanceTimersByTimeAsync(1000);
    expect(connect).toHaveBeenCalledTimes(122);
  });
});
