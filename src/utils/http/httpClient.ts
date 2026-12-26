import type { ZodType } from 'zod';
import { logger } from '../logger';

const HTTP_STATUS_NO_CONTENT = 204;
const HTTP_STATUS_NOT_MODIFIED = 304;

export interface HttpRequest {
  url: string;
  method?: string;
  headers?: Record<string, string>;
  body?: unknown;
  signal?: AbortSignal;
  context: {
    characterId?: string;
    accessToken?: string;
    retries?: number;
    schema?: ZodType<unknown>;
  };
}

export interface HttpResponse {
  status: number;
  headers: Headers;
  data: unknown | null;
  cached: boolean;
  esiStatus: 'Green' | 'Yellow' | 'Red' | 'Offline';
  schemaValidated?: boolean;
}

export type HttpNext = (req: HttpRequest) => Promise<HttpResponse>;
export type HttpInterceptor = (req: HttpRequest, next: HttpNext) => Promise<HttpResponse>;

export class HttpClient {
  private interceptors: HttpInterceptor[] = [];

  use(interceptor: HttpInterceptor): this {
    this.interceptors.push(interceptor);
    return this;
  }

  async request(req: HttpRequest): Promise<HttpResponse> {
    const dispatch = async (stepIndex: number, currentReq: HttpRequest): Promise<HttpResponse> => {
      if (stepIndex < this.interceptors.length) {
        const interceptor = this.interceptors[stepIndex];
        if (!interceptor) {
          throw new Error("Interceptor is undefined");
        }
        return interceptor(currentReq, (nextReq) => dispatch(stepIndex + 1, nextReq));
      }

      const fetchOptions: RequestInit = {
        method: currentReq.method || 'GET',
      };

      if (currentReq.headers) {
        fetchOptions.headers = currentReq.headers;
      }

      if (currentReq.signal) {
        fetchOptions.signal = currentReq.signal;
      }

      if (currentReq.body !== undefined) {
        if (typeof currentReq.body === 'string' || currentReq.body instanceof URLSearchParams) {
          fetchOptions.body = currentReq.body;
        } else {
          fetchOptions.body = JSON.stringify(currentReq.body);
        }
      }

      // eslint-disable-next-line no-restricted-globals
      const fetchResponse = await fetch(currentReq.url, fetchOptions);

      let data: unknown | null = null;
      if (fetchResponse.status !== HTTP_STATUS_NO_CONTENT && fetchResponse.status !== HTTP_STATUS_NOT_MODIFIED) {
        const text = await fetchResponse.text();
        if (text) {
          if (fetchResponse.ok) {
            data = JSON.parse(text);
          } else {
            try {
              data = JSON.parse(text);
            } catch (parseErr) {
              logger.error(`Non-JSON HTTP ${fetchResponse.status} response from ${currentReq.url}`, parseErr);
              data = null;
            }
          }
        }
      }

      return {
        status: fetchResponse.status,
        headers: fetchResponse.headers,
        data,
        cached: false,
        esiStatus: fetchResponse.ok ? 'Green' : 'Red',
      };
    };

    return await dispatch(0, req);
  }
}
