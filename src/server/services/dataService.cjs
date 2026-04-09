/**
 * 数据服务 - 统一的数据访问层 (CommonJS版本)
 * 包含: 行情获取、财务获取、ST风险评估、Ollama AI分析
 */

const axios = require('axios');
const iconv = require('iconv-lite');

// ===================== 配置 =====================
const CONFIG = {
  rateLimit: {
    interval: 200,
    maxRetries: 3,
    retryDelay: 1000,
    timeout: 15000
  },
  cache: {
    quoteTTL: 60,
    financialTTL: 3600,
    scanTTL: 1800  // 扫描结果缓存30分钟
  },
  ollama: {
    baseUrl: process.env.OLLAMA_URL || 'http://localhost:11434',
    model: process.env.OLLAMA_MODEL || 'qwen3:4b',
    timeout: 120000
  }
};

// ===================== 限流器 =====================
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

// ===================== 缓存 =====================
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
  delete(key) { this.data.delete(key); },
  clear() { this.data.clear(); }
};

// ===================== 辅助函数 =====================
function getPrefix(code) {
  if (code.startsWith('0') || code.startsWith('3')) return 'sz';
  if (code.startsWith('4') || code.startsWith('8') || code.startsWith('9')) return 'bj';
  return 'sh';
}

function getEMPrefix(code) {
  if (code.startsWith('0') || code.startsWith('3')) return 'SZ';
  if (code.startsWith('4') || code.startsWith('8') || code.startsWith('9')) return 'BJ';
  return 'SH';
}

function formatMoney(num) {
  if (num === null || num === undefined) return '0.00';
  if (Math.abs(num) >= 1e8) return (num / 1e8).toFixed(2) + '亿';
  if (Math.abs(num) >= 1e4) return (num / 1e4).toFixed(2) + '万';
  return num.toFixed(2);
}

function isSTName(name) {
  if (!name) return false;
  return name.includes('ST') || name.includes('*ST');
}

// ===================== 行情获取 =====================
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
      isST: isSTName(fields[1]),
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

async function getStockQuotes(codes) {
  return Promise.all(codes.map(code => getStockQuote(code)));
}

// ===================== 财务数据获取 =====================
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
      zcfzl: item.ZCFZL || 0,
      mgjyxjje: item.MGJYXJJE || 0
    }));

    cache.set(cacheKey, data, CONFIG.cache.financialTTL * 1000);
    return data;
  } catch (error) {
    console.error(`获取财务数据失败 ${code}:`, error.message);
    return [];
  }
}

async function getLatestFinancial(code) {
  const data = await getFinancialData(code);
  return data.length > 0 ? data[0] : null;
}

async function getMultiYearFinancial(code, years = 4) {
  const data = await getFinancialData(code);
  return data.slice(0, years);
}

// ===================== 全量股票列表扫描 =====================
async function scanAllStocks(progressCb) {
  const cacheKey = 'scan:all';
  const cached = cache.get(cacheKey);
  if (cached) return cached;

  // 第一步: 获取全量股票列表 (新浪API，每页80只)
  const allStocks = [];
  let page = 1;
  const pageSize = 80;

  while (true) {
    const url = `https://vip.stock.finance.sina.com.cn/quotes_service/api/json_v2.php/Market_Center.getHQNodeData?page=${page}&num=${pageSize}&sort=symbol&asc=1&node=hs_a`;
    try {
      const response = await fetchWithRetry(url, {
        headers: {
          'Referer': 'https://vip.stock.finance.sina.com.cn',
          'User-Agent': 'Mozilla/5.0'
        }
      });

      let stockList = [];
      // 新浪API可能直接返回JSON数组，也可能是JSONP格式 show(...)
      if (Array.isArray(response)) {
        stockList = response;
      } else {
        const text = typeof response === 'string' ? response : JSON.stringify(response);
        const jsonMatch = text.match(/show\((.+)\)/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[1]);
          stockList = parsed.data || [];
        } else {
          // 尝试直接解析
          try {
            const parsed = JSON.parse(text);
            stockList = Array.isArray(parsed) ? parsed : (parsed.data || []);
          } catch {
            break;
          }
        }
      }

      if (!stockList || stockList.length === 0) break;
      allStocks.push(...stockList);

      if (progressCb) progressCb(`获取股票列表: ${allStocks.length}只`);
      page++;

      // 安全阈值
      if (page > 200) break;
    } catch (e) {
      console.error(`扫描第${page}页失败:`, e.message);
      break;
    }
  }

  cache.set(cacheKey, allStocks, CONFIG.cache.scanTTL * 1000);
  return allStocks;
}

// ===================== ST风险评估引擎 =====================
function evaluateSTRisk(quote, financials) {
  if (!financials || financials.length === 0) return { score: 0, level: '未知', risks: [] };

  const risks = [];
  let score = 0;
  const latest = financials[0];

  // 1. 连续亏损检查
  let consecutiveLossYears = 0;
  for (const f of financials) {
    if (f.parentNetProfit < 0) consecutiveLossYears++;
    else break;
  }
  if (consecutiveLossYears >= 2) {
    risks.push({ type: 'critical', text: `连续${consecutiveLossYears}年亏损，可能触发*ST` });
    score += 45;
  } else if (consecutiveLossYears === 1) {
    risks.push({ type: 'warning', text: '最近1年亏损，需关注' });
    score += 15;
  }

  // 2. 每股净资产 < 1元
  if (latest.bps > 0 && latest.bps < 1) {
    risks.push({ type: 'critical', text: `每股净资产仅${latest.bps.toFixed(4)}元，低于1元红线` });
    score += 30;
  } else if (latest.bps >= 1 && latest.bps < 2) {
    risks.push({ type: 'warning', text: `每股净资产${latest.bps.toFixed(2)}元，接近1元红线` });
    score += 10;
  }

  // 3. 营收不达标 (营收<1亿 且 净利润<0)
  const revenueYi = latest.totalOperateReve / 1e8;
  if (revenueYi < 1 && latest.parentNetProfit < 0) {
    risks.push({ type: 'critical', text: `营收${revenueYi.toFixed(2)}亿元<1亿且亏损，营收不达标` });
    score += 25;
  } else if (revenueYi < 1) {
    risks.push({ type: 'warning', text: `营收${revenueYi.toFixed(2)}亿元<1亿` });
    score += 10;
  }

  // 4. 扣非净利润为负但净利润为正 (靠非经常性损益)
  if (latest.kcfjcxsyjlr < 0 && latest.parentNetProfit > 0) {
    risks.push({ type: 'warning', text: '扣非净利润为负，靠非经常性损益维持盈利' });
    score += 15;
  }

  // 5. 高负债率
  if (latest.zcfzl > 80) {
    risks.push({ type: 'warning', text: `资产负债率${latest.zcfzl.toFixed(1)}%，债务风险高` });
    score += 10;
  }

  // 6. 股价低于2元 (面值退市风险)
  if (quote && quote.price > 0 && quote.price < 2) {
    risks.push({ type: 'critical', text: `股价${quote.price}元，存在面值退市风险` });
    score += 25;
  } else if (quote && quote.price >= 2 && quote.price < 3) {
    risks.push({ type: 'warning', text: `股价${quote.price}元，接近面值退市线` });
    score += 8;
  }

  // 风险等级
  let level = '低';
  if (score >= 60) level = '极高';
  else if (score >= 40) level = '高';
  else if (score >= 20) level = '中';

  return { score: Math.min(score, 100), level, risks, consecutiveLossYears };
}

// ===================== 退市风险预测 =====================
function predictDelistRisk(quote, financials) {
  if (!financials || financials.length === 0) return { probability: 0, level: '未知', reasons: [] };

  const reasons = [];
  let prob = 0;
  const latest = financials[0];

  // 财务类退市: 连续亏损
  let consecutiveLossYears = 0;
  for (const f of financials) {
    if (f.parentNetProfit < 0) consecutiveLossYears++;
    else break;
  }

  if (consecutiveLossYears >= 4) {
    reasons.push({ type: 'critical', text: `连续${consecutiveLossYears}年亏损，触及财务类退市标准` });
    prob += 40;
  } else if (consecutiveLossYears >= 3) {
    reasons.push({ type: 'critical', text: `连续3年亏损，退市风险极高` });
    prob += 30;
  } else if (consecutiveLossYears >= 2) {
    reasons.push({ type: 'warning', text: `连续2年亏损，若继续亏损将触及退市` });
    prob += 15;
  }

  // 净资产为负
  if (latest.bps < 0) {
    reasons.push({ type: 'critical', text: '每股净资产为负，触及退市标准' });
    prob += 30;
  }

  // 营收不达标
  const revenueYi = latest.totalOperateReve / 1e8;
  if (revenueYi < 1 && latest.parentNetProfit < 0) {
    reasons.push({ type: 'critical', text: '营收<1亿且净利润为负，触及退市标准' });
    prob += 25;
  }

  // 面值退市
  if (quote && quote.price > 0 && quote.price < 1) {
    reasons.push({ type: 'critical', text: '股价低于1元，面值退市风险' });
    prob += 35;
  }

  // 高负债
  if (latest.zcfzl > 90) {
    reasons.push({ type: 'warning', text: `资产负债率${latest.zcfzl.toFixed(1)}%，资不抵债风险` });
    prob += 10;
  }

  let level = '低';
  if (prob >= 60) level = '极高';
  else if (prob >= 40) level = '高';
  else if (prob >= 20) level = '中';

  return { probability: Math.min(prob, 100), level, reasons, consecutiveLossYears };
}

// ===================== 摘帽可能性评估 =====================
function evaluateDelist(quote, financials) {
  if (!financials || financials.length === 0) return { probability: 0, level: '未知', conditions: [] };

  const conditions = [];
  let prob = 0;
  const latest = financials[0];

  // 条件1: 扭亏为盈
  if (latest.parentNetProfit > 0) {
    conditions.push({ met: true, text: `已扭亏为盈，净利润${formatMoney(latest.parentNetProfit)}` });
    prob += 30;
  } else {
    conditions.push({ met: false, text: `仍在亏损，净利润${formatMoney(latest.parentNetProfit)}` });
  }

  // 条件2: 营收恢复
  const revenueYi = latest.totalOperateReve / 1e8;
  if (revenueYi >= 1) {
    conditions.push({ met: true, text: `营收${revenueYi.toFixed(2)}亿，达标` });
    prob += 20;
  } else {
    conditions.push({ met: false, text: `营收${revenueYi.toFixed(2)}亿，不达标` });
  }

  // 条件3: 每股净资产恢复
  if (latest.bps >= 1) {
    conditions.push({ met: true, text: `每股净资产${latest.bps.toFixed(2)}元，达标` });
    prob += 20;
  } else {
    conditions.push({ met: false, text: `每股净资产${latest.bps.toFixed(4)}元，低于1元` });
  }

  // 条件4: 扣非净利润为正
  if (latest.kcfjcxsyjlr > 0) {
    conditions.push({ met: true, text: `扣非净利润${formatMoney(latest.kcfjcxsyjlr)}，为正` });
    prob += 15;
  } else {
    conditions.push({ met: false, text: `扣非净利润${formatMoney(latest.kcfjcxsyjlr)}，为负` });
  }

  // 条件5: 资产负债率合理
  if (latest.zcfzl < 70) {
    conditions.push({ met: true, text: `资产负债率${latest.zcfzl.toFixed(1)}%，合理` });
    prob += 15;
  } else {
    conditions.push({ met: false, text: `资产负债率${latest.zcfzl.toFixed(1)}%，偏高` });
  }

  let level = '极低';
  if (prob >= 80) level = '很高';
  else if (prob >= 60) level = '较高';
  else if (prob >= 40) level = '中等';
  else if (prob >= 20) level = '较低';

  return { probability: prob, level, conditions };
}

// ===================== Ollama AI 分析 =====================
async function checkOllamaHealth() {
  try {
    const res = await axios.get(`${CONFIG.ollama.baseUrl}/api/tags`, { timeout: 5000 });
    return res.status === 200;
  } catch {
    return false;
  }
}

async function getOllamaModels() {
  try {
    const res = await axios.get(`${CONFIG.ollama.baseUrl}/api/tags`, { timeout: 5000 });
    return res.data.models?.map(m => m.name) || [];
  } catch {
    return [];
  }
}

function cleanThinkContent(content) {
  if (!content) return '';
  // qwen3:4b 的 think 模式会输出 <think...</think，需要过滤
  let cleaned = content.replace(/<think[\s\S]*?<\/think>/gi, '');
  cleaned = cleaned.trim();
  return cleaned || content.trim();
}

async function ollamaAnalyze(prompt, model) {
  const useModel = model || CONFIG.ollama.model;
  const res = await axios.post(`${CONFIG.ollama.baseUrl}/api/generate`, {
    model: useModel,
    prompt,
    stream: false,
    options: { temperature: 0.3, num_predict: 2000 }
  }, { timeout: CONFIG.ollama.timeout });

  let content = res.data.response || '';
  return cleanThinkContent(content);
}

// 构建AI分析提示词
function buildAnalysisPrompt(code, quote, financials, analysisType) {
  const latest = financials[0];
  const name = quote?.name || latest?.name || code;

  let typeInstruction = '';
  switch (analysisType) {
    case 'st_risk':
      typeInstruction = '重点分析该股票成为ST（特别处理）的风险，包括是否满足ST条件、触发可能性、风险等级。';
      break;
    case 'delist_risk':
      typeInstruction = '重点评估该股票的退市风险，预测退市概率，分析退市时间窗口和关键风险因素。';
      break;
    case 'uncap':
      typeInstruction = '重点评估该ST股票在2026年摘帽的可能性，分析需要满足的条件和摘帽时间预测。';
      break;
    default:
      typeInstruction = '请全面分析该股票的基本面，包括盈利能力、资产负债、ST/退市风险和投资建议。';
  }

  return `你是A股市场资深财务分析师。${typeInstruction}

【股票信息】
代码: ${code}  名称: ${name}
${quote ? `当前股价: ${quote.price}元  涨跌: ${quote.changePercent.toFixed(2)}%  市盈率: ${quote.pe}  市净率: ${quote.pb}` : ''}

【最新财务数据 (${latest.reportDate?.split(' ')[0]} ${latest.reportType})】
每股收益: ${latest.epsjb}元
每股净资产: ${latest.bps.toFixed(4)}元
营业收入: ${formatMoney(latest.totalOperateReve)}
归母净利润: ${formatMoney(latest.parentNetProfit)}
扣非净利润: ${formatMoney(latest.kcfjcxsyjlr)}
净资产收益率: ${latest.roejq.toFixed(2)}%
资产负债率: ${latest.zcfzl.toFixed(2)}%

【历史趋势】
${financials.slice(0, 4).map(f =>
    `${f.reportDate?.split(' ')[0]}: 营收${formatMoney(f.totalOperateReve)}, 净利润${formatMoney(f.parentNetProfit)}, ROE${f.roejq.toFixed(2)}%`
  ).join('\n')}

请用专业但易懂的中文输出分析报告，800字以内。`;
}

async function analyzeStockWithAI(code, analysisType = 'comprehensive', model) {
  const [quote, financials] = await Promise.all([
    getStockQuote(code),
    getFinancialData(code)
  ]);

  if (!financials || financials.length === 0) {
    return { success: false, error: '无法获取财务数据' };
  }

  // 规则引擎先评估
  const riskResult = evaluateSTRisk(quote, financials);
  const delistResult = predictDelistRisk(quote, financials);
  const uncapResult = evaluateDelist(quote, financials);

  // Ollama AI 分析
  const ollamaOk = await checkOllamaHealth();
  let aiResult = null;

  if (ollamaOk) {
    try {
      const prompt = buildAnalysisPrompt(code, quote, financials, analysisType);
      aiResult = await ollamaAnalyze(prompt, model);
    } catch (e) {
      aiResult = `AI分析失败: ${e.message}`;
    }
  } else {
    aiResult = 'Ollama服务不可用，请确保本地已启动Ollama';
  }

  return {
    success: true,
    code,
    name: quote?.name || financials[0]?.name || code,
    quote,
    financials: financials.slice(0, 4),
    risk: riskResult,
    delist: delistResult,
    uncap: uncapResult,
    aiAnalysis: aiResult
  };
}

// ===================== 潜在ST股票筛选 =====================
async function screenPotentialST(topN = 20, progressCb) {
  const cacheKey = `screen:potential_st`;
  const cached = cache.get(cacheKey);
  if (cached) return cached;

  // 获取全量股票
  const allStocks = await scanAllStocks(progressCb);
  if (progressCb) progressCb(`扫描完成，共${allStocks.length}只，开始获取财务数据...`);

  // 按风险初步筛选: 亏损股、低市净率、低股价
  const candidates = allStocks.filter(s => {
    const pe = parseFloat(s.per);
    const pb = parseFloat(s.pb);
    const price = parseFloat(s.trade);
    // 筛选条件: 亏损(pe<0) 或 低股价(<3) 或 低市净率(<1)
    return pe < 0 || (price > 0 && price < 3) || (pb > 0 && pb < 1);
  });

  if (progressCb) progressCb(`初步筛选${candidates.length}只候选股，获取详细财务...`);

  // 对候选股获取详细财务数据 (限制并发)
  const results = [];
  const batchSize = 5;

  for (let i = 0; i < Math.min(candidates.length, 200); i += batchSize) {
    const batch = candidates.slice(i, i + batchSize);
    const batchResults = await Promise.all(
      batch.map(async (stock) => {
        try {
          const quote = await getStockQuote(stock.code);
          const financials = await getFinancialData(stock.code);
          if (!financials || financials.length === 0) return null;

          const risk = evaluateSTRisk(quote, financials);
          return {
            code: stock.code,
            name: stock.name || quote?.name,
            price: quote?.price || parseFloat(stock.trade),
            risk: risk,
            latestFin: financials[0]
          };
        } catch {
          return null;
        }
      })
    );

    results.push(...batchResults.filter(Boolean));
    if (progressCb) progressCb(`已分析 ${Math.min(i + batchSize, candidates.length)}/${Math.min(candidates.length, 200)} 只`);
  }

  // 按风险评分排序
  results.sort((a, b) => b.risk.score - a.risk.score);

  const final = results.slice(0, topN);
  cache.set(cacheKey, final, CONFIG.cache.scanTTL * 1000);
  return final;
}

// ===================== ST股票退市预测 =====================
async function predictSTDelist(topN = 20, progressCb) {
  const cacheKey = `predict:st_delist`;
  const cached = cache.get(cacheKey);
  if (cached) return cached;

  // 获取全量股票
  const allStocks = await scanAllStocks(progressCb);

  // 筛选ST股票
  const stStocks = allStocks.filter(s => isSTName(s.name));
  if (progressCb) progressCb(`找到${stStocks.length}只ST股票，开始分析...`);

  const results = [];
  const batchSize = 5;

  for (let i = 0; i < stStocks.length; i += batchSize) {
    const batch = stStocks.slice(i, i + batchSize);
    const batchResults = await Promise.all(
      batch.map(async (stock) => {
        try {
          const quote = await getStockQuote(stock.code);
          const financials = await getFinancialData(stock.code);
          if (!financials || financials.length === 0) return null;

          const delist = predictDelistRisk(quote, financials);
          const uncap = evaluateDelist(quote, financials);
          return {
            code: stock.code,
            name: stock.name || quote?.name,
            price: quote?.price || parseFloat(stock.trade),
            delist,
            uncap,
            latestFin: financials[0]
          };
        } catch {
          return null;
        }
      })
    );

    results.push(...batchResults.filter(Boolean));
    if (progressCb) progressCb(`已分析 ${Math.min(i + batchSize, stStocks.length)}/${stStocks.length} 只ST股`);
  }

  results.sort((a, b) => b.delist.probability - a.delist.probability);

  const final = results.slice(0, topN);
  cache.set(cacheKey, final, CONFIG.cache.scanTTL * 1000);
  return final;
}

// ===================== 股票列表 =====================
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

    cache.set(cacheKey, result, 300 * 1000);
    return result;
  } catch (error) {
    console.error('获取股票列表失败:', error.message);
    return { total: 0, data: [] };
  }
}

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
  } catch {
    return 0;
  }
}

// ===================== 导出 =====================
module.exports = {
  getStockQuote,
  getStockQuotes,
  getFinancialData,
  getLatestFinancial,
  getMultiYearFinancial,
  getStockList,
  getStockCount,
  scanAllStocks,
  evaluateSTRisk,
  predictDelistRisk,
  evaluateDelist,
  checkOllamaHealth,
  getOllamaModels,
  analyzeStockWithAI,
  screenPotentialST,
  predictSTDelist,
  formatMoney,
  isSTName,
  cache,
  CONFIG
};
