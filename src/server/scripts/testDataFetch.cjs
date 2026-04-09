/**
 * 数据获取测试脚本 (CommonJS)
 */

const axios = require('axios');
const iconv = require('iconv-lite');

// 配置
const CONFIG = {
  rateLimit: {
    interval: 200,  // 请求间隔(ms)
    maxRetries: 3,
    retryDelay: 1000,
    timeout: 15000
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
        responseType: options.responseType || 'json',
        ...options
      });
      return response.data;
    } catch (error) {
      console.log(`请求失败 (${attempt + 1}/${CONFIG.rateLimit.maxRetries}): ${url}`);
      if (attempt < CONFIG.rateLimit.maxRetries) {
        await new Promise(r => setTimeout(r, CONFIG.rateLimit.retryDelay * Math.pow(2, attempt)));
      } else {
        throw error;
      }
    }
  }
}

// 获取腾讯行情
async function fetchTencentQuote(code) {
  // 判断市场前缀
  let prefix = 'sh';
  if (code.startsWith('0') || code.startsWith('3')) prefix = 'sz';
  else if (code.startsWith('4') || code.startsWith('8')) prefix = 'bj';
  else if (code.startsWith('688')) prefix = 'sh';
  
  const url = `http://qt.gtimg.cn/q=${prefix}${code}`;
  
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
  
  return {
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
}

// 获取东方财富财务数据
async function fetchEastmoneyFinancial(code) {
  let prefix = 'SH';
  if (code.startsWith('0') || code.startsWith('3')) prefix = 'SZ';
  
  const url = `https://emweb.securities.eastmoney.com/PC_HSF10/NewFinanceAnalysis/ZYZBAjaxNew?type=1&code=${prefix}${code}`;
  
  const response = await fetchWithRetry(url, {
    headers: {
      'Referer': 'https://emweb.securities.eastmoney.com/',
      'User-Agent': 'Mozilla/5.0'
    }
  });
  
  if (!response.data || !response.data.length) return null;
  
  const item = response.data[0];
  return {
    code: item.SECURITY_CODE,
    name: item.SECURITY_NAME_ABBR,
    reportDate: item.REPORT_DATE,
    reportType: item.REPORT_TYPE,
    eps: item.EPSJB || 0,
    bps: item.BPS || 0,
    revenue: item.TOTALOPERATEREVE || 0,
    netProfit: item.PARENTNETPROFIT || 0,
    nonRecurringProfit: item.KCFJCXSYJLR || 0,
    roe: item.ROEJQ || 0,
    debtRatio: item.ZCFZL || 0
  };
}

// 获取新浪股票列表
async function fetchSinaStockList(page = 1, pageSize = 20) {
  const url = `https://vip.stock.finance.sina.com.cn/quotes_service/api/json_v2.php/Market_Center.getHQNodeData?page=${page}&num=${pageSize}&sort=changepercent&asc=0&node=hs_a`;
  
  const response = await fetchWithRetry(url, {
    headers: {
      'Referer': 'https://vip.stock.finance.sina.com.cn',
      'User-Agent': 'Mozilla/5.0'
    }
  });
  
  // JSONP格式
  const text = typeof response === 'string' ? response : JSON.stringify(response);
  const jsonMatch = text.match(/show\((.+)\)/);
  if (jsonMatch) {
    return JSON.parse(jsonMatch[1]);
  }
  return text;
}

// 测试函数
async function runTests() {
  console.log('=== A股数据获取测试 ===\n');
  
  // 测试1: 单只股票行情
  console.log('1. 测试腾讯行情 (贵州茅台 600519):');
  try {
    const quote = await fetchTencentQuote('600519');
    if (quote) {
      console.log(`   代码: ${quote.code}`);
      console.log(`   名称: ${quote.name}`);
      console.log(`   当前价: ${quote.price}`);
      console.log(`   涨跌: ${quote.change} (${quote.changePercent}%)`);
      console.log(`   市盈率: ${quote.pe}`);
      console.log(`   市净率: ${quote.pb}`);
    }
  } catch (e) {
    console.log(`   失败: ${e.message}`);
  }
  
  // 测试2: ST股票行情
  console.log('\n2. 测试ST股票行情:');
  try {
    const stQuote = await fetchTencentQuote('000564'); // ST大集
    if (stQuote) {
      console.log(`   ${stQuote.name}: ${stQuote.price} (${stQuote.changePercent}%)`);
    }
  } catch (e) {
    console.log(`   失败: ${e.message}`);
  }
  
  // 测试3: 财务数据
  console.log('\n3. 测试东方财富财务数据 (贵州茅台):');
  try {
    const fin = await fetchEastmoneyFinancial('600519');
    if (fin) {
      console.log(`   报告期: ${fin.reportDate}`);
      console.log(`   每股收益: ${fin.eps}`);
      console.log(`   每股净资产: ${fin.bps}`);
      console.log(`   营业收入: ${(fin.revenue / 1e8).toFixed(2)}亿元`);
      console.log(`   净利润: ${(fin.netProfit / 1e8).toFixed(2)}亿元`);
      console.log(`   扣非净利润: ${(fin.nonRecurringProfit / 1e8).toFixed(2)}亿元`);
      console.log(`   净资产收益率: ${fin.roe}%`);
    }
  } catch (e) {
    console.log(`   失败: ${e.message}`);
  }
  
  // 测试4: 股票列表
  console.log('\n4. 测试新浪股票列表:');
  try {
    const list = await fetchSinaStockList(1, 5);
    if (Array.isArray(list)) {
      console.log(`   获取到 ${list.length} 只股票`);
      list.slice(0, 3).forEach(s => {
        console.log(`   ${s.code} ${s.name}: ${s.trade} (${s.changepercent}%)`);
      });
    }
  } catch (e) {
    console.log(`   失败: ${e.message}`);
  }
  
  // 测试5: 批量获取
  console.log('\n5. 测试批量获取 (600519, 000001, 300750):');
  try {
    const quotes = await Promise.all([
      fetchTencentQuote('600519'),
      fetchTencentQuote('000001'),
      fetchTencentQuote('300750')
    ]);
    quotes.forEach(q => {
      if (q) console.log(`   ${q.code} ${q.name}: ${q.price}`);
    });
  } catch (e) {
    console.log(`   失败: ${e.message}`);
  }
  
  console.log('\n=== 测试完成 ===');
}

runTests().catch(console.error);
