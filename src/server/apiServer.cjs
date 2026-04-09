/**
 * API服务器 - 完整版
 * 包含: 行情、财务、AI分析、ST筛选、退市预测、摘帽评估
 */

const http = require('http');
const url = require('url');
const dataService = require('./services/dataService.cjs');

const PORT = process.env.PORT || 5001;

function jsonResponse(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  });
  res.end(JSON.stringify(data));
}

// 读取POST body
function readBody(req) {
  return new Promise((resolve) => {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try { resolve(body ? JSON.parse(body) : {}); }
      catch { resolve({}); }
    });
  });
}

async function handleRequest(req, res) {
  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;
  const query = parsedUrl.query;

  if (req.method === 'OPTIONS') {
    return jsonResponse(res, 200, {});
  }

  try {
    // ===== 行情接口 =====
    if (pathname === '/api/quote' && query.code) {
      const quote = await dataService.getStockQuote(query.code);
      return jsonResponse(res, 200, { success: true, data: quote });
    }

    if (pathname === '/api/quotes' && query.codes) {
      const codes = query.codes.split(',');
      const quotes = await dataService.getStockQuotes(codes);
      return jsonResponse(res, 200, { success: true, data: quotes });
    }

    // ===== 财务接口 =====
    if (pathname === '/api/financial' && query.code) {
      const financial = await dataService.getFinancialData(query.code);
      return jsonResponse(res, 200, { success: true, data: financial });
    }

    if (pathname === '/api/latest-financial' && query.code) {
      const financial = await dataService.getLatestFinancial(query.code);
      return jsonResponse(res, 200, { success: true, data: financial });
    }

    // ===== 股票列表 =====
    if (pathname === '/api/list') {
      const page = parseInt(query.page) || 1;
      const pageSize = parseInt(query.pageSize) || 20;
      const list = await dataService.getStockList(page, pageSize);
      return jsonResponse(res, 200, { success: true, data: list });
    }

    if (pathname === '/api/stock-count') {
      const count = await dataService.getStockCount();
      return jsonResponse(res, 200, { success: true, data: { count } });
    }

    // ===== AI分析接口 =====
    if (pathname === '/api/ai/analyze' && req.method === 'POST') {
      const body = await readBody(req);
      const { code, type, model } = body;
      if (!code) return jsonResponse(res, 400, { success: false, error: '缺少股票代码' });

      const result = await dataService.analyzeStockWithAI(code, type || 'comprehensive', model);
      return jsonResponse(res, 200, result);
    }

    // ===== Ollama状态 =====
    if (pathname === '/api/ai/status') {
      const healthy = await dataService.checkOllamaHealth();
      const models = healthy ? await dataService.getOllamaModels() : [];
      return jsonResponse(res, 200, {
        success: true,
        data: {
          available: healthy,
          models,
          config: {
            baseUrl: dataService.CONFIG.ollama.baseUrl,
            defaultModel: dataService.CONFIG.ollama.model
          }
        }
      });
    }

    // ===== Ollama配置更新 =====
    if (pathname === '/api/ai/config' && req.method === 'POST') {
      const body = await readBody(req);
      if (body.baseUrl) dataService.CONFIG.ollama.baseUrl = body.baseUrl;
      if (body.model) dataService.CONFIG.ollama.model = body.model;
      return jsonResponse(res, 200, {
        success: true,
        data: {
          baseUrl: dataService.CONFIG.ollama.baseUrl,
          model: dataService.CONFIG.ollama.model
        }
      });
    }

    // ===== 潜在ST股票筛选 =====
    if (pathname === '/api/screen/potential-st') {
      const topN = parseInt(query.top) || 20;
      console.log(`[screen] 开始潜在ST筛选, topN=${topN}`);
      const results = await dataService.screenPotentialST(topN, msg => console.log(`[screen] ${msg}`));
      console.log(`[screen] 筛选完成, 结果数=${results.length}`);
      return jsonResponse(res, 200, { success: true, data: results });
    }

    // ===== ST股票退市预测 =====
    if (pathname === '/api/predict/delist') {
      const topN = parseInt(query.top) || 20;
      console.log(`[delist] 开始退市风险预测, topN=${topN}`);
      const results = await dataService.predictSTDelist(topN, msg => console.log(`[delist] ${msg}`));
      console.log(`[delist] 预测完成, 结果数=${results.length}`);
      return jsonResponse(res, 200, { success: true, data: results });
    }

    // ===== 单只股票综合分析 =====
    if (pathname === '/api/analyze' && query.code) {
      const code = query.code;
      const [quote, financials] = await Promise.all([
        dataService.getStockQuote(code),
        dataService.getFinancialData(code)
      ]);

      if (!financials || financials.length === 0) {
        return jsonResponse(res, 200, { success: false, error: '无法获取数据', code });
      }

      const risk = dataService.evaluateSTRisk(quote, financials);
      const delist = dataService.predictDelistRisk(quote, financials);
      const uncap = dataService.evaluateDelist(quote, financials);

      return jsonResponse(res, 200, {
        success: true,
        data: {
          code,
          name: quote?.name || financials[0]?.name || code,
          quote,
          financials: financials.slice(0, 4),
          risk,
          delist,
          uncap
        }
      });
    }

    // ===== 健康检查 =====
    if (pathname === '/api/health') {
      return jsonResponse(res, 200, { status: 'ok', timestamp: new Date().toISOString() });
    }

    // 404
    return jsonResponse(res, 404, { error: 'Not Found', path: pathname });

  } catch (error) {
    console.error('API Error:', error);
    return jsonResponse(res, 500, { error: error.message });
  }
}

const server = http.createServer((req, res) => {
  handleRequest(req, res).catch(error => {
    console.error('Unhandled error:', error);
    jsonResponse(res, 500, { error: 'Internal Server Error' });
  });
});

server.listen(PORT, () => {
  console.log(`API服务器运行在 http://localhost:${PORT}`);
  console.log('接口列表:');
  console.log('  GET  /api/quote?code=600519             行情');
  console.log('  GET  /api/financial?code=600519          财务');
  console.log('  GET  /api/analyze?code=600519            综合分析');
  console.log('  POST /api/ai/analyze                     AI分析');
  console.log('  GET  /api/ai/status                      AI状态');
  console.log('  POST /api/ai/config                      AI配置');
  console.log('  GET  /api/screen/potential-st?top=20      潜在ST筛选');
  console.log('  GET  /api/predict/delist?top=20           退市预测');
  console.log('  GET  /api/health                         健康检查');
});
