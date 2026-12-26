import { describe, it, expect, vi } from 'vitest';
import { HttpClient } from '../../../src/utils/http/httpClient';

describe('HttpClient', () => {
  it('should execute interceptors in order', async () => {
    const client = new HttpClient();
    const order: number[] = [];
    
    client.use(async (req, next) => {
      order.push(1);
      const res = await next(req);
      order.push(4);
      return res;
    });

    client.use(async (req, next) => {
      order.push(2);
      const res = await next(req);
      order.push(3);
      return res;
    });

    global.fetch = vi.fn().mockResolvedValue({
      status: 200,
      ok: true,
      headers: new Headers(),
      text: () => Promise.resolve('{"ok": true}')
    });

    await client.request({ url: '/test', context: {} });
    expect(order).toEqual([1, 2, 3, 4]);
  });

  it('should parse JSON response', async () => {
    const client = new HttpClient();
    global.fetch = vi.fn().mockResolvedValue({
      status: 200,
      ok: true,
      headers: new Headers(),
      text: () => Promise.resolve('{"data": 123}')
    });

    const res = await client.request({ url: '/test', context: {} });
    expect(res.data).toEqual({ data: 123 });
    expect(res.status).toBe(200);
    expect(res.esiStatus).toBe('Green');
  });

  it('should throw an error when JSON fails', async () => {
    const client = new HttpClient();
    global.fetch = vi.fn().mockResolvedValue({
      status: 200,
      ok: true,
      headers: new Headers(),
      text: () => Promise.resolve('not-json')
    });

    await expect(client.request({ url: '/test', context: {} })).rejects.toThrow();
  });

  it('should handle no content', async () => {
    const client = new HttpClient();
    global.fetch = vi.fn().mockResolvedValue({
      status: 204,
      ok: true,
      headers: new Headers(),
    });

    const res = await client.request({ url: '/test', context: {} });
    expect(res.data).toBeNull();
  });

  it('returns data: null on non-JSON error responses (!ok) instead of throwing SyntaxError', async () => {
    const client = new HttpClient();
    global.fetch = vi.fn().mockResolvedValue({
      status: 502,
      ok: false,
      headers: new Headers({ 'Content-Type': 'text/html' }),
      text: () => Promise.resolve('<html><body>502 Bad Gateway</body></html>'),
    });

    const res = await client.request({ url: '/test', context: {} });
    expect(res.status).toBe(502);
    expect(res.data).toBeNull();
    expect(res.esiStatus).toBe('Red');
  });

  it('forwards AbortSignal to fetch', async () => {
    const client = new HttpClient();
    const controller = new AbortController();
    const fetchSpy = vi.fn().mockResolvedValue({
      status: 200,
      ok: true,
      headers: new Headers(),
      text: () => Promise.resolve('{"ok": true}'),
    });
    global.fetch = fetchSpy;

    await client.request({ url: '/test', signal: controller.signal, context: {} });
    expect(fetchSpy).toHaveBeenCalledWith(
      '/test',
      expect.objectContaining({ signal: controller.signal })
    );
  });
});
