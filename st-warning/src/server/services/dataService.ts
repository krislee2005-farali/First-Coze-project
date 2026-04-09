/**
 * 数据服务 - 统一的数据访问层
 * 整合多个数据源，提供缓存和容错
 */

import { fetchTencentQuote, fetchTencentQuotes } from '../scrapers/tencent.js';
import { fetchSinaStockList, fetchSinaStockCount } from '../scrapers/sina.js';
import { fetchFinancialData, fetchLatestFinancial, fetchMultiYearFinancial, FinancialData } from '../scrapers/eastmoney.js';
import { StockQuote, StockListItem } from '../scrapers/types.js';
import { CACHE_CONFIG } from './config.js';

// 内存缓存
interface CacheItem<T> {
  data: T;
  timestamp: number;
}

class DataCache {
  private cache: Map<string, CacheItem<any>> = new Map();
  
  /**
   * 获取缓存数据
   */
  get<T>(key: string, ttl: number): T | null {
    const item = this.cache.get(key);
    if (!item) return null;
    
    const age = (Date.now() - item.timestamp) / 1000;
    if (age > ttl) {
      this.cache.delete(key);
      return null;
    }
    
    return item.data as T;
  }
  
  /**
   * 设置缓存数据
   */
  set<T>(key: string, data: T): void {
    this.cache.set(key, {
      data,
      timestamp: Date.now()
    });
  }
  
  /**
   * 清除过期缓存
   */
  clean(): void {
    const now = Date.now();
    for (const [key, item] of this.cache.entries()) {
      if (now - item.timestamp > 3600000) { // 1小时前的缓存
        this.cache.delete(key);
      }
    }
  }
  
  /**
   * 清除所有缓存
   */
  clear(): void {
    this.cache.clear();
  }
}

const cache = new DataCache();

// 定期清理缓存
setInterval(() => cache.clean(), 300000); // 每5分钟清理

/**
 * 获取单只股票行情
 */
export async function getStockQuote(code: string): Promise<StockQuote | null> {
  const cacheKey = `quote:${code}`;
  
  // 尝试从缓存获取
  const cached = cache.get<StockQuote>(cacheKey, CACHE_CONFIG.quoteTTL);
  if (cached) return cached;
  
  // 从腾讯获取
  const quote = await fetchTencentQuote(code);
  
  if (quote) {
    cache.set(cacheKey, quote);
  }
  
  return quote;
}

/**
 * 批量获取股票行情
 */
export async function getStockQuotes(codes: string[]): Promise<StockQuote[]> {
  const uncached: string[] = [];
  const results: (StockQuote | null)[] = new Array(codes.length);
  
  // 批量检查缓存
  for (let i = 0; i < codes.length; i++) {
    const cacheKey = `quote:${codes[i]}`;
    const cached = cache.get<StockQuote>(cacheKey, CACHE_CONFIG.quoteTTL);
    if (cached) {
      results[i] = cached;
    } else {
      uncached.push(codes[i]);
    }
  }
  
  // 批量获取未缓存的数据
  if (uncached.length > 0) {
    const quotes = await fetchTencentQuotes(uncached);
    const quoteMap = new Map(quotes.map(q => [q.code, q]));
    
    for (const code of uncached) {
      const index = codes.indexOf(code);
      const quote = quoteMap.get(code) || null;
      results[index] = quote;
      
      if (quote) {
        cache.set(`quote:${code}`, quote);
      }
    }
  }
  
  return results.filter((q): q is StockQuote => q !== null);
}

/**
 * 获取股票列表
 */
export async function getStockList(
  page: number = 1,
  pageSize: number = 20
): Promise<{ total: number; data: StockListItem[] }> {
  const cacheKey = `list:${page}:${pageSize}`;
  
  const cached = cache.get<{ total: number; data: StockListItem[] }>(cacheKey, CACHE_CONFIG.listTTL);
  if (cached) return cached;
  
  const result = await fetchSinaStockList(page, pageSize);
  
  cache.set(cacheKey, result);
  
  return result;
}

/**
 * 获取股票总数
 */
export async function getStockCount(): Promise<number> {
  const cacheKey = 'stock_count';
  
  const cached = cache.get<number>(cacheKey, CACHE_CONFIG.listTTL);
  if (cached !== null) return cached;
  
  const count = await fetchSinaStockCount();
  
  if (count > 0) {
    cache.set(cacheKey, count);
  }
  
  return count;
}

/**
 * 获取财务数据
 */
export async function getFinancialData(code: string): Promise<FinancialData[]> {
  const cacheKey = `financial:${code}`;
  
  const cached = cache.get<FinancialData[]>(cacheKey, CACHE_CONFIG.financialTTL);
  if (cached) return cached;
  
  const data = await fetchFinancialData(code);
  
  if (data.length > 0) {
    cache.set(cacheKey, data);
  }
  
  return data;
}

/**
 * 获取最新财务数据
 */
export async function getLatestFinancial(code: string): Promise<FinancialData | null> {
  const data = await getFinancialData(code);
  return data.length > 0 ? data[0] : null;
}

/**
 * 获取多年财务数据
 */
export async function getMultiYearFinancial(code: string, years: number = 4): Promise<FinancialData[]> {
  const data = await getFinancialData(code);
  return data.slice(0, years);
}

/**
 * 清除指定股票的缓存
 */
export function invalidateCache(code: string): void {
  cache.cache.delete(`quote:${code}`);
  cache.cache.delete(`financial:${code}`);
}

/**
 * 清除所有缓存
 */
export function clearAllCache(): void {
  cache.clear();
}
