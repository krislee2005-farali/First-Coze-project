/**
 * AI分析提示词模板
 * 针对A股ST风险和退市预警的专业分析
 */

export interface StockAnalysisContext {
  // 基本信息
  code: string;
  name: string;
  industry: string;
  market: string;
  
  // 行情数据
  price: number;
  changePercent: number;
  pe: number;
  pb: number;
  marketCap: number;
  
  // 财务数据
  latestReport: {
    reportDate: string;
    reportType: string;
    eps: number;           // 每股收益
    bps: number;           // 每股净资产
    revenue: number;       // 营业收入
    netProfit: number;     // 归母净利润
    nonRecurringProfit: number; // 扣非净利润
    roe: number;           // 净资产收益率
    debtRatio: number;     // 资产负债率
  };
  
  // 历史财务（多年）
  history: Array<{
    reportDate: string;
    reportType: string;
    netProfit: number;
    revenue: number;
    roe: number;
  }>;
}

/**
 * ST风险分析提示词
 */
export function buildSTRiskAnalysisPrompt(context: StockAnalysisContext): string {
  const { latestReport, history, ...basicInfo } = context;
  
  return `你是A股市场资深财务分析师。请分析以下股票成为ST（特别处理）的风险。

【股票基本信息】
- 代码：${basicInfo.code}
- 名称：${basicInfo.name}
- 行业：${basicInfo.industry}
- 市场：${basicInfo.market}
- 当前股价：${basicInfo.price}元
- 涨跌幅：${basicInfo.changePercent}%
- 市盈率：${basicInfo.pe}
- 市净率：${basicInfo.pb}
- 总市值：${(basicInfo.marketCap / 1e8).toFixed(2)}亿元

【最新财务数据（${latestReport.reportDate} ${latestReport.reportType}）】
- 每股收益：${latestReport.eps}元
- 每股净资产：${latestReport.bps}元
- 营业收入：${(latestReport.revenue / 1e8).toFixed(2)}亿元
- 归母净利润：${(latestReport.netProfit / 1e8).toFixed(2)}亿元
- 扣非净利润：${(latestReport.nonRecurringProfit / 1e8).toFixed(2)}亿元
- 净资产收益率：${latestReport.roe}%
- 资产负债率：${latestReport.debtRatio}%

【历史财务趋势】
${history.slice(0, 4).map((h, i) => 
  `- ${h.reportDate} ${h.reportType}：营收${(h.revenue / 1e8).toFixed(2)}亿，净利润${(h.netProfit / 1e8).toFixed(2)}亿，ROE${h.roe}%`
).join('\n')}

请分析以下内容：
1. 该股票是否满足ST条件（如连续两年亏损、每股净资产低于1元等）
2. 主要风险点是什么？
3. 如果存在风险，触发ST的可能性有多大？
4. 给出风险等级评估（低/中/高/极高）

请用专业但易懂的语言输出分析报告，控制在500字以内。`;
}

/**
 * 退市风险预测提示词
 */
export function buildDelistRiskPrompt(context: StockAnalysisContext): string {
  const { latestReport, history, ...basicInfo } = context;
  
  // 计算连续亏损年数
  let consecutiveLossYears = 0;
  for (const h of history) {
    if (h.netProfit < 0) {
      consecutiveLossYears++;
    } else {
      break;
    }
  }
  
  return `你是A股退市风险评估专家。请评估以下ST股票的退市风险。

【股票基本信息】
- 代码：${basicInfo.code}
- 名称：${basicInfo.name}
- 当前股价：${basicInfo.price}元
- 总市值：${(basicInfo.marketCap / 1e8).toFixed(2)}亿元

【最新财务数据（${latestReport.reportDate}）】
- 营业收入：${(latestReport.revenue / 1e8).toFixed(2)}亿元
- 归母净利润：${(latestReport.netProfit / 1e8).toFixed(2)}亿元
- 扣非净利润：${(latestReport.nonRecurringProfit / 1e8).toFixed(2)}亿元
- 每股净资产：${latestReport.bps}元
- 资产负债率：${latestReport.debtRatio}%

【历史表现】
- 连续亏损年数：${consecutiveLossYears}年
${history.slice(0, 4).map((h, i) => 
  `- ${h.reportDate}：净利润${(h.netProfit / 1e8).toFixed(2)}亿`
).join('\n')}

请评估：
1. 该股票可能触发哪种退市条件？
2. 退市概率有多大？
3. 如果退市，预计时间窗口？
4. 关键的风险因素是什么？

请用专业语言输出评估报告，控制在500字以内。`;
}

/**
 * 摘帽可能性评估提示词
 */
export function buildDelistPrompt(context: StockAnalysisContext): string {
  const { latestReport, history, ...basicInfo } = context;
  
  return `你是A股摘帽预测专家。请评估以下ST股票在2026年摘帽的可能性。

【股票基本信息】
- 代码：${basicInfo.code}
- 名称：${basicInfo.name}
- 当前股价：${basicInfo.price}元

【ST原因推测】
- 最新净利润：${(latestReport.netProfit / 1e8).toFixed(2)}亿元
- 每股净资产：${latestReport.bps}元

【最新财务数据（${latestReport.reportDate}）】
- 营业收入：${(latestReport.revenue / 1e8).toFixed(2)}亿元
- 扣非净利润：${(latestReport.nonRecurringProfit / 1e8).toFixed(2)}亿元
- 净资产收益率：${latestReport.roe}%
- 资产负债率：${latestReport.debtRatio}%

【历史趋势】
${history.slice(0, 4).map((h, i) => 
  `- ${h.reportDate}：净利润${(h.netProfit / 1e8).toFixed(2)}亿，营收${(h.revenue / 1e8).toFixed(2)}亿`
).join('\n')}

请评估：
1. 该股票是否具备2026年摘帽的条件？
2. 还需要满足哪些条件才能摘帽？
3. 摘帽的可能性有多大（百分比）？
4. 如果可能摘帽，预计时间？

请用专业语言输出评估报告，控制在500字以内。`;
}

/**
 * 综合分析提示词
 */
export function buildComprehensiveAnalysisPrompt(context: StockAnalysisContext): string {
  const { latestReport, history, ...basicInfo } = context;
  
  return `你是A股市场资深分析师。请对以下股票进行全面的基本面分析。

【股票基本信息】
- 代码：${basicInfo.code}
- 名称：${basicInfo.name}
- 行业：${basicInfo.industry}
- 当前价格：${basicInfo.price}元
- 涨跌幅：${basicInfo.changePercent}%
- 市盈率：${basicInfo.pe}
- 市净率：${basicInfo.pb}

【最新财务（${latestReport.reportDate}）】
- 每股收益：${latestReport.eps}元
- 每股净资产：${latestReport.bps}元
- 营业收入：${(latestReport.revenue / 1e8).toFixed(2)}亿元
- 净利润：${(latestReport.netProfit / 1e8).toFixed(2)}亿元
- 扣非净利润：${(latestReport.nonRecurringProfit / 1e8).toFixed(2)}亿元
- ROE：${latestReport.roe}%
- 资产负债率：${latestReport.debtRatio}%

【历史趋势】
${history.slice(0, 3).map(h => 
  `${h.reportDate}：营收${(h.revenue / 1e8).toFixed(0)}亿，净利${(h.netProfit / 1e8).toFixed(0)}亿`
).join('\n')}

请提供：
1. 盈利能力评估
2. 资产负债状况
3. 成长性分析
4. ST/退市风险评估
5. 投资建议（谨慎/中性/推荐）

输出800字以内的分析报告。`;
}
