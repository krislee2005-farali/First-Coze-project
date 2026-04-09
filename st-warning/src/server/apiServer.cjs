/**
 * API服务器
 */

const http = require('http');
const url = require('url');
const dataService = require('./services/dataService.cjs');

const PORT = process.env.PORT || 5001;

// 创建响应
function jsonResponse(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  });
  res.end(JSON.stringify(data));
}

// 路由处理
async function handleRequest(req, res) {
  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;
  const query = parsedUrl.query;

  // 处理CORS预检
  if (req.method === 'OPTIONS') {
    return jsonResponse(res, 200, {});
  }

  try {
    // GET /api/quote/:code - 获取单只股票行情
    if (pathname === '/api/quote' && query.code) {
      const quote = await dataService.getStockQuote(query.code);
      return jsonResponse(res, 200, { success: true, data: quote });
    }

    // GET /api/quotes - 批量获取股票行情
    if (pathname === '/api/quotes' && query.codes) {
      const codes = query.codes.split(',');
      const quotes = await dataService.getStockQuotes(codes);
      return jsonResponse(res, 200, { success: true, data: quotes });
    }

    // GET /api/financial/:code - 获取财务数据
    if (pathname === '/api/financial' && query.code) {
      const financial = await dataService.getFinancialData(query.code);
      return jsonResponse(res, 200, { success: true, data: financial });
    }

    // GET /api/latest-financial/:code - 获取最新财务数据
    if (pathname === '/api/latest-financial' && query.code) {
      const financial = await dataService.getLatestFinancial(query.code);
      return jsonResponse(res, 200, { success: true, data: financial });
    }

    // GET /api/list - 获取股票列表
    if (pathname === '/api/list') {
      const page = parseInt(query.page) || 1;
      const pageSize = parseInt(query.pageSize) || 20;
      const list = await dataService.getStockList(page, pageSize);
      return jsonResponse(res, 200, { success: true, data: list });
    }

    // GET /api/stock-count - 获取股票总数
    if (pathname === '/api/stock-count') {
      const count = await dataService.getStockCount();
      return jsonResponse(res, 200, { success: true, data: { count } });
    }

    // GET /api/health - 健康检查
    if (pathname === '/api/health') {
      return jsonResponse(res, 200, { status: 'ok', timestamp: new Date().toISOString() });
    }

    // 404
    return jsonResponse(res, 404, { error: 'Not Found' });

  } catch (error) {
    console.error('API Error:', error);
    return jsonResponse(res, 500, { error: error.message });
  }
}

// 创建服务器
const server = http.createServer((req, res) => {
  handleRequest(req, res).catch(error => {
    console.error('Unhandled error:', error);
    jsonResponse(res, 500, { error: 'Internal Server Error' });
  });
});

server.listen(PORT, () => {
  console.log(`API服务器运行在 http://localhost:${PORT}`);
  console.log('可用接口:');
  console.log('  GET /api/quote?code=600519      - 单只股票行情');
  console.log('  GET /api/quotes?codes=600519,000001  - 批量股票行情');
  console.log('  GET /api/financial?code=600519  - 财务数据');
  console.log('  GET /api/latest-financial?code=600519 - 最新财务数据');
  console.log('  GET /api/list?page=1&pageSize=20 - 股票列表');
  console.log('  GET /api/stock-count            - 股票总数');
  console.log('  GET /api/health                 - 健康检查');
});
