import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  esiQueueInterceptor,
  MAX_CONCURRENT_REQUESTS,
  resetQueueForTests,
} from '../../src/utils/esiQueue';
import { HttpRequest, HttpResponse } from '../../src/utils/http/httpClient';

describe('esiQueueInterceptor', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetQueueForTests();
  });

  afterEach(() => {
    resetQueueForTests();
    vi.useRealTimers();
    vi.clearAllTimers();
  });

  const dummyReq = {} as HttpRequest;

  it(`allows up to ${MAX_CONCURRENT_REQUESTS} concurrent requests without queueing`, async () => {
    expect(MAX_CONCURRENT_REQUESTS).toBe(12);
    let active = 0;
    const nextMock = async () => {
      active++;
      return new Promise<HttpResponse>((resolve) => {
        setTimeout(() => resolve({ status: 200 } as unknown as HttpResponse), 10);
      });
    };

    const promises = [];
    for (let i = 0; i < MAX_CONCURRENT_REQUESTS; i++) {
      promises.push(esiQueueInterceptor(dummyReq, nextMock));
    }
    
    await vi.advanceTimersByTimeAsync(0);
    expect(active).toBe(MAX_CONCURRENT_REQUESTS);
    await vi.advanceTimersByTimeAsync(50);
    await Promise.all(promises);
  });

  it(`queues request #${MAX_CONCURRENT_REQUESTS + 1} until one finishes`, async () => {
    const nextResolvers: Array<() => void> = [];
    let active = 0;
    const nextMock = async () => {
      active++;
      return new Promise<HttpResponse>((resolve) => {
        nextResolvers.push(() => resolve({ status: 200 } as unknown as HttpResponse));
      });
    };

    for (let i = 0; i < MAX_CONCURRENT_REQUESTS; i++) {
      esiQueueInterceptor(dummyReq, nextMock);
    }
    
    await vi.advanceTimersByTimeAsync(0);
    expect(active).toBe(MAX_CONCURRENT_REQUESTS);

    let overflowResolved = false;
    esiQueueInterceptor(dummyReq, nextMock).then(() => {
      overflowResolved = true;
    }).catch(() => {});

    await vi.advanceTimersByTimeAsync(0);
    expect(active).toBe(MAX_CONCURRENT_REQUESTS);
    expect(overflowResolved).toBe(false);

    // Complete the first one
    const resolver = nextResolvers[0];
    if (resolver) resolver();
    
    await vi.advanceTimersByTimeAsync(5);
    expect(active).toBe(MAX_CONCURRENT_REQUESTS + 1);
  });
});
