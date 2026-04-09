/**
 * 数据源配置
 * 所有API配置集中管理
 */

export const DATA_SOURCES = {
  // 新浪财经 - 实时行情
  sina: {
    baseUrl: 'http://hq.sinajs.cn',
    quoteUrl: 'http://hq.sinajs.cn/list',
    listUrl: 'https://vip.stock.finance.sina.com.cn/quotes_service/api/json_v2.php/Market_Center.getHQNodeData',
    headers: {
      'Referer': 'http://finance.sina.com.cn',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
  },

  // 腾讯财经 - 实时行情
  tencent: {
    baseUrl: 'http://qt.gtimg.cn',
    quoteUrl: 'http://qt.gtimg.cn/q',
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
  },

  // 东方财富 - 财务数据
  eastmoney: {
    baseUrl: 'https://emweb.securities.eastmoney.com/PC_HSF10',
    financeUrl: 'https://emweb.securities.eastmoney.com/PC_HSF10/NewFinanceAnalysis/ZYZBAjaxNew',
    quoteUrl: 'https://push2.eastmoney.com/api/qt/clist/get',
    headers: {
      'Referer': 'https://emweb.securities.eastmoney.com/',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
  },

  // 巨潮资讯 - 公告数据
  cninfo: {
    baseUrl: 'http://www.cninfo.com.cn',
    announcementUrl: 'http://www.cninfo.com.cn/new/hisAnnouncement/query',
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
  }
} as const;

// 限流配置
export const RATE_LIMIT = {
  // 每秒最大请求数
  maxRequestsPerSecond: 5,
  // 请求间隔（毫秒）
  requestInterval: 200,
  // 最大重试次数
  maxRetries: 3,
  // 重试延迟（毫秒）
  retryDelay: 1000,
  // 请求超时（毫秒）
  timeout: 15000
} as const;

// 缓存配置
export const CACHE_CONFIG = {
  // 行情数据缓存时间（秒）
  quoteTTL: 60,
  // 财务数据缓存时间（秒）
  financialTTL: 3600,
  // 股票列表缓存时间（秒）
  listTTL: 300
} as const;

export type DataSource = keyof typeof DATA_SOURCES;
