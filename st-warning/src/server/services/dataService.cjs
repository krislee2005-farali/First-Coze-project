/**
 * 数据服务 - 统一的数据访问层 (CommonJS版本)
 */

const axios = require('axios');
const iconv = require('iconv-lite');

// 配置
const CONFIG = {
  rateLimit: {
    interval: 200,
    maxRetries: 3,
    retryDelay: 1000,
    timeout: 15000
  },
  cache: {
    quoteTTL: 60,      // 行情缓存 60秒
    financialTTL: 3600, // 财务缓存 1小时
  }
};

// 限流器
let lastRequestTime = 0;
async function waitForRateLimit() {
  const now = Date.now();
  const elapsed = now - lastRequestTime;
  if (elapsed < CONFIG.rateLimit.interval) {
    await new Promise(r => setTimeout(r, CONFIG.rateLimit.interval - elapsed));
  }
  lastRequestTime = Date.now();
}

// 带重试的请求
async function fetchWithRetry(url, options = {}) {
  for (let attempt = 0; attempt <= CONFIG.rateLimit.maxRetries; attempt++) {
    try {
      await waitForRateLimit();
      const response = await axios({
        url,
        timeout: CONFIG.rateLimit.timeout,
        ...options
      });
      return response.data;
    } catch (error) {
      if (attempt < CONFIG.rateLimit.maxRetries) {
        await new Promise(r => setTimeout(r, CONFIG.rateLimit.retryDelay * Math.pow(2, attempt)));
      } else {
        throw error;
      }
    }
  }
}

// 内存缓存
const cache = {
  data: new Map(),
  
  get(key) {
    const item = this.data.get(key);
    if (!item) return null;
    if (Date.now() - item.timestamp > item.ttl) {
      this.data.delete(key);
      return null;
    }
    return item.data;
  },
  
  set(key, data, ttl) {
    this.data.set(key, { data, timestamp: Date.now(), ttl });
  },
  
  delete(key) {
    this.data.delete(key);
  },
  
  clear() {
    this.data.clear();
  }
};

// 获取市场前缀
function getPrefix(code) {
  if (code.startsWith('0') || code.startsWith('3')) return 'sz';
  if (code.startsWith('4') || code.startsWith('8')) return 'bj';
  return 'sh';
}

// 获取东财市场前缀
function getEMPrefix(code) {
  if (code.startsWith('0') || code.startsWith('3')) return 'SZ';
  if (code.startsWith('4') || code.startsWith('8')) return 'BJ';
  return 'SH';
}

/**
 * 获取股票行情
 */
async function getStockQuote(code) {
  const cacheKey = `quote:${code}`;
  const cached = cache.get(cacheKey);
  if (cached) return cached;
  
  const prefix = getPrefix(code);
  const url = `http://qt.gtimg.cn/q=${prefix}${code}`;
  
  try {
    const response = await fetchWithRetry(url, {
      responseType: 'arraybuffer',
      headers: { 'User-Agent': 'Mozilla/5.0' }
    });
    
    const text = iconv.decode(Buffer.from(response), 'GBK');
    const match = text.match(/="([^"]+)"/);
    if (!match) return null;
    
    const fields = match[1].split('~');
    if (fields.length < 50) return null;
    
    const price = parseFloat(fields[3]) || 0;
    const close = parseFloat(fields[4]) || 0;
    const change = price - close;
    const changePercent = close > 0 ? (change / close) * 100 : 0;
    
    const quote = {
      code: fields[2],
      name: fields[1],
      price,
      open: parseFloat(fields[5]) || 0,
      close,
      high: parseFloat(fields[33]) || 0,
      low: parseFloat(fields[34]) || 0,
      change,
      changePercent: Math.round(changePercent * 100) / 100,
      pe: parseFloat(fields[39]) || 0,
      pb: parseFloat(fields[46]) || 0,
      volume: parseInt(fields[6]) || 0,
      amount: parseFloat(fields[37]) || 0,
      marketCap: parseFloat(fields[44]) || 0,
      updateTime: fields[30]
    };
    
    cache.set(cacheKey, quote, CONFIG.cache.quoteTTL * 1000);
    return quote;
  } catch (error) {
    console.error(`获取行情失败 ${code}:`, error.message);
    return null;
  }
}

/**
 * 批量获取股票行情
 */
async function getStockQuotes(codes) {
  return Promise.all(codes.map(code => getStockQuote(code)));
}

/**
 * 获取财务数据
 */
async function getFinancialData(code) {
  const cacheKey = `financial:${code}`;
  const cached = cache.get(cacheKey);
  if (cached) return cached;
  
  const prefix = getEMPrefix(code);
  const url = `https://emweb.securities.eastmoney.com/PC_HSF10/NewFinanceAnalysis/ZYZBAjaxNew?type=1&code=${prefix}${code}`;
  
  try {
    const response = await fetchWithRetry(url, {
      headers: {
        'Referer': 'https://emweb.securities.eastmoney.com/',
        'User-Agent': 'Mozilla/5.0'
      }
    });
    
    if (!response.data || !response.data.length) return [];
    
    const data = response.data.map(item => ({
      code: item.SECURITY_CODE,
      name: item.SECURITY_NAME_ABBR,
      reportDate: item.REPORT_DATE,
      reportType: item.REPORT_TYPE,
      epsjb: item.EPSJB || 0,
      bps: item.BPS || 0,
      totalOperateReve: item.TOTALOPERATEREVE || 0,
      parentNetProfit: item.PARENTNETPROFIT || 0,
      kcfjcxsyjlr: item.KCFJCXSYJLR || 0,
      roejq: item.ROEJQ || 0,
      zcfzl: item.ZCFZL || 0
    }));
    
    cache.set(cacheKey, data, CONFIG.cache.financialTTL * 1000);
    return data;
  } catch (error) {
    console.error(`获取财务数据失败 ${code}:`, error.message);
    return [];
  }
}

/**
 * 获取最新财务数据
 */
async function getLatestFinancial(code) {
  const data = await getFinancialData(code);
  return data.length > 0 ? data[0] : null;
}

/**
 * 获取多年财务数据
 */
async function getMultiYearFinancial(code, years = 4) {
  const data = await getFinancialData(code);
  return data.slice(0, years);
}

/**
 * 获取股票列表
 */
async function getStockList(page = 1, pageSize = 20) {
  const cacheKey = `list:${page}:${pageSize}`;
  const cached = cache.get(cacheKey);
  if (cached) return cached;
  
  const url = `https://vip.stock.finance.sina.com.cn/quotes_service/api/json_v2.php/Market_Center.getHQNodeData?page=${page}&num=${pageSize}&sort=changepercent&asc=0&node=hs_a`;
  
  try {
    const response = await fetchWithRetry(url, {
      headers: {
        'Referer': 'https://vip.stock.finance.sina.com.cn',
        'User-Agent': 'Mozilla/5.0'
      }
    });
    
    const text = typeof response === 'string' ? response : JSON.stringify(response);
    const jsonMatch = text.match(/show\((.+)\)/);
    const data = jsonMatch ? JSON.parse(jsonMatch[1]) : { data: [], count: 0 };
    
    const result = {
      total: data.count || 0,
      data: data.data || []
    };
    
    cache.set(cacheKey, result, 300 * 1000); // 5分钟缓存
    return result;
  } catch (error) {
    console.error('获取股票列表失败:', error.message);
    return { total: 0, data: [] };
  }
}

/**
 * 获取股票总数
 */
async function getStockCount() {
  const cacheKey = 'stock_count';
  const cached = cache.get(cacheKey);
  if (cached !== null) return cached;
  
  const url = 'https://vip.stock.finance.sina.com.cn/quotes_service/api/json_v2.php/Market_Center.getHQNodeStockCount?node=hs_a';
  
  try {
    const response = await fetchWithRetry(url, {
      headers: {
        'Referer': 'https://vip.stock.finance.sina.com.cn',
        'User-Agent': 'Mozilla/5.0'
      }
    });
    
    const text = typeof response === 'string' ? response : '';
    const match = text.match(/(\d+)/);
    const count = match ? parseInt(match[1]) : 0;
    
    cache.set(cacheKey, count, 300 * 1000);
    return count;
  } catch (error) {
    return 0;
  }
}

module.exports = {
  getStockQuote,
  getStockQuotes,
  getFinancialData,
  getLatestFinancial,
  getMultiYearFinancial,
  getStockList,
  getStockCount,
  cache
};
