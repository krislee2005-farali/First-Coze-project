/**
 * 腾讯财经行情数据抓取
 */

import { DATA_SOURCES } from '../services/config.js';
import { fetchGBK } from '../services/httpClient.js';
import { StockQuote, formatSymbol } from './types.js';

/**
 * 获取单只股票行情（腾讯）
 */
export async function fetchTencentQuote(code: string): Promise<StockQuote | null> {
  const symbol = formatSymbol(code);
  const url = `${DATA_SOURCES.tencent.quoteUrl}=${symbol}`;
  
  try {
    const response = await fetchGBK(url, DATA_SOURCES.tencent.headers);
    
    // 解析返回数据
    // 格式: v_sh600519="1~贵州茅台~600519~1475.41~1465.02~...";
    const match = response.match(/="([^"]+)"/);
    if (!match) return null;
    
    const fields = match[1].split('~');
    if (fields.length < 50) return null;
    
    const price = parseFloat(fields[3]) || 0;
    const close = parseFloat(fields[4]) || 0;
    const change = price - close;
    const changePercent = close > 0 ? (change / close) * 100 : 0;
    
    // 解析市场代码
    let market = 'unknown';
    const marketCode = fields[0];
    if (marketCode === '1') market = 'sh';
    else if (marketCode === '0') market = 'sz';
    else if (marketCode === '116') market = 'bj'; // 北交所
    
    return {
      code: fields[2],
      name: fields[1],
      market,
      price,
      open: parseFloat(fields[5]) || 0,
      close,
      high: parseFloat(fields[33]) || 0,
      low: parseFloat(fields[34]) || 0,
      change,
      changePercent: Math.round(changePercent * 100) / 100,
      volume: parseInt(fields[6]) || 0,      //成交量（手）
      amount: parseFloat(fields[37]) || 0,   //成交额
      marketCap: parseFloat(fields[45]) || 0, // 总市值（万）
      floatMarketCap: parseFloat(fields[46]) || 0, // 流通市值
      pe: parseFloat(fields[39]) || 0,        // 市盈率
      pb: parseFloat(fields[46]) || 0,        // 市净率
      turnoverRate: parseFloat(fields[38]) || 0, // 换手率
      updateTime: fields[30],
      raw: fields
    };
  } catch (error) {
    console.error(`获取腾讯行情失败: ${code}`, error);
    return null;
  }
}

/**
 * 批量获取股票行情（腾讯）
 */
export async function fetchTencentQuotes(codes: string[]): Promise<StockQuote[]> {
  if (codes.length === 0) return [];
  
  // 腾讯支持批量查询，用逗号分隔
  const symbols = codes.map(formatSymbol).join(',');
  const url = `${DATA_SOURCES.tencent.quoteUrl}=${symbols}`;
  
  try {
    const response = await fetchGBK(url, DATA_SOURCES.tencent.headers);
    const quotes: StockQuote[] = [];
    
    // 解析多个股票数据
    // 格式: v_sh600519="...";v_sh600528="...";
    const regex = /v_(\w{2})(\d{6})="([^"]+)"/g;
    let match;
    
    while ((match = regex.exec(response)) !== null) {
      const market = match[1];
      const code = match[2];
      const fields = match[3].split('~');
      
      if (fields.length < 50) continue;
      
      const price = parseFloat(fields[3]) || 0;
      const close = parseFloat(fields[4]) || 0;
      const change = price - close;
      const changePercent = close > 0 ? (change / close) * 100 : 0;
      
      quotes.push({
        code,
        name: fields[1],
        market,
        price,
        open: parseFloat(fields[5]) || 0,
        close,
        high: parseFloat(fields[33]) || 0,
        low: parseFloat(fields[34]) || 0,
        change,
        changePercent: Math.round(changePercent * 100) / 100,
        volume: parseInt(fields[6]) || 0,
        amount: parseFloat(fields[37]) || 0,
        marketCap: parseFloat(fields[45]) || 0,
        floatMarketCap: parseFloat(fields[46]) || 0,
        pe: parseFloat(fields[39]) || 0,
        pb: parseFloat(fields[46]) || 0,
        turnoverRate: parseFloat(fields[38]) || 0,
        updateTime: fields[30],
        raw: fields
      });
    }
    
    return quotes;
  } catch (error) {
    console.error('批量获取腾讯行情失败', error);
    return [];
  }
}
