/**
 * 请求工具 - 处理HTTP请求、限流、重试
 */

import axios, { AxiosRequestConfig, AxiosError } from 'axios';
import iconv from 'iconv-lite';
import { RATE_LIMIT } from './config.js';

// 请求队列，用于限流
class RateLimiter {
  private lastRequestTime: number = 0;
  private requestQueue: Array<() => void> = [];
  private isProcessing: boolean = false;

  /**
   * 等待直到可以发送请求
   */
  async waitForSlot(): Promise<void> {
    return new Promise((resolve) => {
      const now = Date.now();
      const timeSinceLastRequest = now - this.lastRequestTime;
      const waitTime = Math.max(0, RATE_LIMIT.requestInterval - timeSinceLastRequest);

      if (waitTime === 0) {
        this.lastRequestTime = now;
        resolve();
      } else {
        setTimeout(() => {
          this.lastRequestTime = Date.now();
          resolve();
        }, waitTime);
      }
    });
  }
}

const rateLimiter = new RateLimiter();

/**
 * 带重试的HTTP请求
 */
export async function fetchWithRetry<T>(
  url: string,
  options: AxiosRequestConfig = {},
  retries: number = RATE_LIMIT.maxRetries
): Promise<T> {
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      // 等待限流槽位
      await rateLimiter.waitForSlot();

      // 执行请求
      const response = await axios({
        url,
        timeout: RATE_LIMIT.timeout,
        responseType: options.responseType || 'json',
        ...options
      });

      return response.data as T;
    } catch (error) {
      lastError = error as Error;
      const axiosError = error as AxiosError;

      // 判断是否是网络错误或服务器错误，可以重试
      const isRetryable =
        axiosError.code === 'ECONNABORTED' ||
        axiosError.code === 'ETIMEDOUT' ||
        !axiosError.response ||
        (axiosError.response?.status || 0) >= 500;

      if (isRetryable && attempt < retries) {
        // 指数退避重试
        const delay = RATE_LIMIT.retryDelay * Math.pow(2, attempt);
        console.log(`请求失败，${delay}ms后重试 (${attempt + 1}/${retries}): ${url}`);
        await sleep(delay);
      } else if (attempt === retries) {
        console.error(`请求最终失败: ${url}`, lastError);
        throw lastError;
      }
    }
  }

  throw lastError;
}

/**
 * 获取GBK编码的页面内容
 */
export async function fetchGBK(url: string, headers: Record<string, string> = {}): Promise<string> {
  const response = await fetchWithRetry<ArrayBuffer>(url, {
    headers,
    responseType: 'arraybuffer'
  });

  return iconv.decode(Buffer.from(response), 'GBK');
}

/**
 * 获取UTF8编码的页面内容
 */
export async function fetchUTF8(url: string, headers: Record<string, string> = {}): Promise<string> {
  return fetchWithRetry<string>(url, {
    headers,
    responseType: 'text'
  });
}

/**
 * 获取JSON数据
 */
export async function fetchJSON<T>(url: string, headers: Record<string, string> = {}): Promise<T> {
  return fetchWithRetry<T>(url, {
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      ...headers
    }
  });
}

/**
 * POST请求发送表单数据
 */
export async function postForm<T>(
  url: string,
  data: Record<string, string | number>,
  headers: Record<string, string> = {}
): Promise<T> {
  const formData = new URLSearchParams();
  for (const [key, value] of Object.entries(data)) {
    formData.append(key, String(value));
  }

  return fetchWithRetry<T>(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      ...headers
    },
    data: formData.toString()
  });
}

/**
 * 睡眠函数
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * 批量请求（带并发控制）
 */
export async function batchRequest<T>(
  urls: string[],
  requestFn: (url: string) => Promise<T>,
  concurrency: number = 3
): Promise<T[]> {
  const results: T[] = new Array(urls.length);
  const errors: (Error | null)[] = new Array(urls.length);

  // 分批处理
  for (let i = 0; i < urls.length; i += concurrency) {
    const batch = urls.slice(i, i + concurrency);
    const batchPromises = batch.map(async (url, j) => {
      const index = i + j;
      try {
        results[index] = await requestFn(url);
        errors[index] = null;
      } catch (error) {
        errors[index] = error as Error;
        results[index] = null;
      }
    });
    await Promise.all(batchPromises);
  }

  return results;
}
