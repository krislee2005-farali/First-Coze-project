/**
 * 股票行情数据类型定义
 */

export interface StockQuote {
  // 基本信息
  code: string;           // 股票代码
  name: string;           // 股票名称
  market: string;         // 市场 (sh/sz/bj)
  
  // 价格数据
  price: number;          // 当前价格
  open: number;           // 开盘价
  close: number;          // 昨收价
  high: number;           // 最高价
  low: number;            // 最低价
  
  // 涨跌数据
  change: number;         // 涨跌额
  changePercent: number;  // 涨跌幅(%)
  
  // 成交量/成交额
  volume: number;         // 成交量(手)
  amount: number;         // 成交额(元)
  
  // 市值数据
  marketCap: number;      // 总市值(万元)
  floatMarketCap: number; // 流通市值(万元)
  
  // 估值数据
  pe: number;             // 市盈率
  pb: number;             // 市净率
  turnoverRate: number;   // 换手率(%)
  
  // 时间
  updateTime: string;     // 更新时间
  
  // 扩展数据
  raw?: any;              // 原始数据
}

export interface StockListItem {
  symbol: string;         // 完整代码 (sz300489)
  code: string;           // 股票代码 (300489)
  name: string;           // 股票名称
  trade: string;          // 当前价
  pricechange: string;    // 涨跌额
  changepercent: string;  // 涨跌幅(%)
  buy: string;            // 买一价
  sell: string;           // 卖一价
  settlement: string;     // 昨收
  open: string;          // 开盘价
  high: string;           // 最高价
  low: string;           // 最低价
  volume: string;         // 成交量
  amount: string;        // 成交额
  ticktime: string;      // 更新时间
  per: string;           // 市盈率
  pb: string;            // 市净率
  mktcap: string;        // 总市值
  nmc: string;           // 流通市值
  turnoverratio: string;  // 换手率
}

export interface StockListResponse {
  total: number;         // 总数
  data: StockListItem[];  // 股票列表
}

/**
 * 判断股票代码所属市场
 */
export function getMarket(code: string): string {
  if (code.startsWith('6')) return 'sh';  // 上交所
  if (code.startsWith('0') || code.startsWith('3')) return 'sz';  // 深交所
  if (code.startsWith('4') || code.startsWith('8')) return 'bj';  // 北交所
  if (code.startsWith('688')) return 'sh';  // 科创板
  return 'unknown';
}

/**
 * 转换股票代码格式
 */
export function formatSymbol(code: string): string {
  const market = getMarket(code);
  if (market === 'unknown') return code;
  return `${market}${code}`;
}

/**
 * 解析股票代码（从各种格式）
 */
export function parseCode(symbol: string): { code: string; market: string } {
  // 格式: sh600519, sz000001, bj920001, 600519
  const match = symbol.match(/^([a-z]{2})(\d{6})$/i);
  if (match) {
    return { code: match[2], market: match[1].toLowerCase() };
  }
  
  // 纯数字代码
  const code = symbol.replace(/\D/g, '');
  return { code, market: getMarket(code) };
}
