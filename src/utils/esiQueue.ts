import { HttpInterceptor } from './http/httpClient';

export const MAX_CONCURRENT_REQUESTS = 12;
const HTTP_STATUS_SERVICE_UNAVAILABLE = 503;

export class EsiQueue {
  private activeRequests = 0;
  private requestQueue: (() => void)[] = [];

  async enqueueRequest(): Promise<void> {
    if (this.activeRequests < MAX_CONCURRENT_REQUESTS) {
      this.activeRequests++;
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      this.requestQueue.push(resolve);
    });
  }

  dequeueRequest(): void {
    if (this.requestQueue.length > 0) {
      const resolve = this.requestQueue.shift();
      if (resolve) resolve();
    } else {
      this.activeRequests--;
    }
  }

  createInterceptor(shouldPause?: () => boolean): HttpInterceptor {
    return async (req, next) => {
      await this.enqueueRequest();
      try {
        if (shouldPause?.()) {
          return {
            status: HTTP_STATUS_SERVICE_UNAVAILABLE,
            headers: new Headers(),
            data: null,
            cached: false,
            esiStatus: 'Offline',
          };
        }
        return await next(req);
      } finally {
        this.dequeueRequest();
      }
    };
  }

  resetForTests(): void {
    this.activeRequests = 0;
    this.requestQueue.length = 0;
  }
}

export const globalEsiQueue = new EsiQueue();
export const esiQueueInterceptor = globalEsiQueue.createInterceptor();

export function resetQueueForTests(): void {
  globalEsiQueue.resetForTests();
}
