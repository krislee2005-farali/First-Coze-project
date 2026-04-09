/**
 * 新浪财经行情数据抓取
 */

import { DATA_SOURCES } from '../services/config.js';
import { fetchGBK, fetchUTF8, fetchJSON } from '../services/httpClient.js';
import { StockQuote, StockListItem, StockListResponse, formatSymbol } from './types.js';

/**
 * 获取单只股票行情（新浪）
 */
export async function fetchSinaQuote(code: string): Promise<StockQuote | null> {
  const symbol = formatSymbol(code);
  const url = `${DATA_SOURCES.sina.quoteUrl}=${symbol}`;
  
  try {
    const response = await fetchGBK(url, DATA_SOURCES.sina.headers);
    
    // 解析返回数据
    // 格式: var hq_str_sh600519="贵州茅台,1475.00,1475.00,...";
    const match = response.match(/="([^"]+)"/);
    if (!match) return null;
    
    const fields = match[1].split(',');
    if (fields.length < 32) return null;
    
    const price = parseFloat(fields[3]) || 0;
    const close = parseFloat(fields[2]) || 0;
    const change = price - close;
    const changePercent = close > 0 ? (change / close) * 100 : 0;
    
    return {
      code,
      name: fields[0],
      market: symbol.substring(0, 2),
      price,
      open: parseFloat(fields[1]) || 0,
      close,
      high: parseFloat(fields[4]) || 0,
      low: parseFloat(fields[5]) || 0,
      change,
      changePercent: Math.round(changePercent * 100) / 100,
      volume: parseInt(fields[8]) || 0,
      amount: parseFloat(fields[9]) || 0,
      marketCap: parseFloat(fields[20]) || 0,
      floatMarketCap: parseFloat(fields[21]) || 0,
      pe: parseFloat(fields[39]) || 0,
      pb: parseFloat(fields[46]) || 0,
      turnoverRate: 0,
      updateTime: fields[30] + ' ' + fields[31],
      raw: fields
    };
  } catch (error) {
    console.error(`获取新浪行情失败: ${code}`, error);
    return null;
  }
}

/**
 * 批量获取股票行情（新浪）
 */
export async function fetchSinaQuotes(codes: string[]): Promise<StockQuote[]> {
  if (codes.length === 0) return [];
  
  // 新浪支持批量查询，用逗号分隔
  const symbols = codes.map(formatSymbol).join(',');
  const url = `${DATA_SOURCES.sina.quoteUrl}=${symbols}`;
  
  try {
    const response = await fetchGBK(url, DATA_SOURCES.sina.headers);
    const quotes: StockQuote[] = [];
    
    // 解析多个股票数据
    // 格式: var hq_str_sh600519="...";var hq_str_sh600528="...";
    const regex = /hq_str_(\w{2})(\d{6})="([^"]+)"/g;
    let match;
    
    while ((match = regex.exec(response)) !== null) {
      const market = match[1];
      const code = match[2];
      const fields = match[3].split(',');
      
      if (fields.length < 32) continue;
      
      const price = parseFloat(fields[3]) || 0;
      const close = parseFloat(fields[2]) || 0;
      const change = price - close;
      const changePercent = close > 0 ? (change / close) * 100 : 0;
      
      quotes.push({
        code,
        name: fields[0],
        market,
        price,
        open: parseFloat(fields[1]) || 0,
        close,
        high: parseFloat(fields[4]) || 0,
        low: parseFloat(fields[5]) || 0,
        change,
        changePercent: Math.round(changePercent * 100) / 100,
        volume: parseInt(fields[8]) || 0,
        amount: parseFloat(fields[9]) || 0,
        marketCap: parseFloat(fields[20]) || 0,
        floatMarketCap: parseFloat(fields[21]) || 0,
        pe: parseFloat(fields[39]) || 0,
        pb: parseFloat(fields[46]) || 0,
        turnoverRate: 0,
        updateTime: fields[30] + ' ' + fields[31],
        raw: fields
      });
    }
    
    return quotes;
  } catch (error) {
    console.error('批量获取新浪行情失败', error);
    return [];
  }
}

/**
 * 获取股票列表（新浪）
 */
export async function fetchSinaStockList(
  page: number = 1,
  pageSize: number = 20,
  sortBy: string = 'changepercent',
  asc: boolean = false
): Promise<StockListResponse> {
  const url = `${DATA_SOURCES.sina.listUrl}?page=${page}&num=${pageSize}&sort=${sortBy}&asc=${asc ? 1 : 0}&node=hs_a`;
  
  try {
    const response = await fetchUTF8(url, {
      ...DATA_SOURCES.sina.headers,
      'Accept': 'application/json'
    });
    
    // 新浪返回的是JSONP格式: show({...})
    const jsonMatch = response.match(/show\((.+)\)/);
    if (!jsonMatch) {
      return { total: 0, data: [] };
    }
    
    const data = JSON.parse(jsonMatch[1]);
    
    return {
      total: data.count || 0,
      data: data.data || []
    };
  } catch (error) {
    console.error('获取新浪股票列表失败', error);
    return { total: 0, data: [] };
  }
}

/**
 * 获取股票总数
 */
export async function fetchSinaStockCount(): Promise<number> {
  const url = 'https://vip.stock.finance.sina.com.cn/quotes_service/api/json_v2.php/Market_Center.getHQNodeStockCount?node=hs_a';
  
  try {
    const response = await fetchUTF8(url, DATA_SOURCES.sina.headers);
    const match = response.match(/(\d+)/);
    return match ? parseInt(match[1]) : 0;
  } catch (error) {
    console.error('获取股票总数失败', error);
    return 0;
  }
}
