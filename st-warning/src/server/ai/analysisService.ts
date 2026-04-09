/**
 * AI分析服务
 * 整合数据获取和AI分析
 */

import { OllamaClient, createOllamaClient, OllamaConfig } from './ollama.js';
import { StockAnalysisContext, 
  buildSTRiskAnalysisPrompt, 
  buildDelistRiskPrompt,
  buildDelistPrompt,
  buildComprehensiveAnalysisPrompt 
} from './prompts.js';
import { getStockQuote, getLatestFinancial, getMultiYearFinancial } from '../services/dataService.js';

export type AnalysisType = 'st_risk' | 'delist_risk' | 'delist_possible' | 'comprehensive';

export interface AnalysisRequest {
  code: string;
  type: AnalysisType;
  ollamaConfig?: Partial<OllamaConfig>;
}

export interface AnalysisResponse {
  code: string;
  name: string;
  type: AnalysisType;
  result: string;
  success: boolean;
  error?: string;
  model?: string;
  duration?: number;
  timestamp: string;
}

/**
 * 构建分析上下文
 */
async function buildAnalysisContext(code: string): Promise<StockAnalysisContext | null> {
  // 获取行情数据
  const quote = await getStockQuote(code);
  if (!quote) return null;

  // 获取财务数据
  const latestFin = await getLatestFinancial(code);
  const historyFin = await getMultiYearFinancial(code, 4);

  if (!latestFin) return null;

  // 判断市场
  let market = '沪市';
  if (code.startsWith('0') || code.startsWith('3')) market = '深市';
  else if (code.startsWith('4') || code.startsWith('8')) market = '北交所';
  else if (code.startsWith('688')) market = '科创板';

  return {
    code,
    name: quote.name,
    industry: '', // 行情数据中没有行业，需要额外获取
    market,
    price: quote.price,
    changePercent: quote.changePercent,
    pe: quote.pe,
    pb: quote.pb,
    marketCap: quote.marketCap,
    latestReport: {
      reportDate: latestFin.reportDate.split(' ')[0],
      reportType: latestFin.reportType,
      eps: latestFin.epsjb,
      bps: latestFin.bps,
      revenue: latestFin.totalOperateReve,
      netProfit: latestFin.parentNetProfit,
      nonRecurringProfit: latestFin.kcfjcxsyjlr,
      roe: latestFin.roejq,
      debtRatio: latestFin.zcfzl
    },
    history: historyFin.map(f => ({
      reportDate: f.reportDate.split(' ')[0],
      reportType: f.reportType,
      netProfit: f.parentNetProfit,
      revenue: f.totalOperateReve,
      roe: f.roejq
    }))
  };
}

/**
 * 执行股票分析
 */
export async function analyzeStock(request: AnalysisRequest): Promise<AnalysisResponse> {
  const { code, type, ollamaConfig } = request;
  
  // 创建Ollama客户端
  const client = createOllamaClient(ollamaConfig);
  
  const timestamp = new Date().toISOString();
  
  // 检查Ollama服务
  const isHealthy = await client.checkHealth();
  if (!isHealthy) {
    return {
      code,
      name: '',
      type,
      result: '',
      success: false,
      error: 'Ollama服务不可用，请检查服务是否启动',
      timestamp
    };
  }
  
  // 构建分析上下文
  const context = await buildAnalysisContext(code);
  if (!context) {
    return {
      code,
      name: '',
      type,
      result: '',
      success: false,
      error: '无法获取股票数据',
      timestamp
    };
  }
  
  // 根据分析类型选择提示词
  let prompt: string;
  switch (type) {
    case 'st_risk':
      prompt = buildSTRiskAnalysisPrompt(context);
      break;
    case 'delist_risk':
      prompt = buildDelistRiskPrompt(context);
      break;
    case 'delist_possible':
      prompt = buildDelistPrompt(context);
      break;
    case 'comprehensive':
    default:
      prompt = buildComprehensiveAnalysisPrompt(context);
  }
  
  // 调用AI分析
  const result = await client.generate(prompt, {
    temperature: 0.3, // 降低温度以获得更稳定的分析结果
    max_tokens: 1500
  });
  
  return {
    code,
    name: context.name,
    type,
    result: result.content,
    success: result.success,
    error: result.error,
    model: result.model,
    duration: result.duration,
    timestamp
  };
}

/**
 * 批量分析股票
 */
export async function batchAnalyzeStocks(
  requests: AnalysisRequest[],
  onProgress?: (current: number, total: number) => void
): Promise<AnalysisResponse[]> {
  const results: AnalysisResponse[] = [];
  
  for (let i = 0; i < requests.length; i++) {
    const result = await analyzeStock(requests[i]);
    results.push(result);
    
    if (onProgress) {
      onProgress(i + 1, requests.length);
    }
  }
  
  return results;
}
