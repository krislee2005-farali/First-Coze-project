/**
 * 东方财富财务数据抓取
 */

import { DATA_SOURCES } from '../services/config.js';
import { fetchUTF8, postForm } from '../services/httpClient.js';

export interface FinancialData {
  // 基本信息
  code: string;
  name: string;
  reportDate: string;
  reportType: string;
  
  // 每股收益
  epsjb: number;      // 基本每股收益
  epskcjb: number;    // 扣非每股收益
  
  // 每股指标
  bps: number;        // 每股净资产
  mgzbgj: number;     // 每股公积金
  mgwfplr: number;    // 每股未分配利润
  mgjyxjje: number;   // 每股经营现金流
  
  // 利润表
  totalOperateReve: number;    // 营业总收入
  mlr: number;                 // 毛利润
  parentNetProfit: number;     // 归母净利润
  kcfjcxsyjlr: number;         // 扣非净利润
  
  // 盈利能力
  roejq: number;               // 加权平均净资产收益率
  zzccjll: number;             // 总资产周转率
  xsjll: number;               // 销售净利率
  xsml: number;                // 销售毛利率
  
  // 资产负债
  zcfzl: number;               // 资产负债率
  liability: number;           // 总负债
  
  // 成长能力
  totalOperateReveTz: number;  // 营收增长率
  parentNetProfitTz: number;   // 净利润增长率
  kcfjcxsyjlrTz: number;        // 扣非净利润增长率
  
  // 其他指标
  staffNum: number;            // 员工人数
  taxRate: number;             // 税率
}

/**
 * 获取财务指标数据
 */
export async function fetchFinancialData(
  code: string,
  type: number = 1
): Promise<FinancialData[]> {
  // 判断市场
  let prefix = 'SH';
  if (code.startsWith('0') || code.startsWith('3')) {
    prefix = 'SZ';
  } else if (code.startsWith('4') || code.startsWith('8')) {
    prefix = 'BJ';
  }
  
  const url = `${DATA_SOURCES.eastmoney.financeUrl}?type=${type}&code=${prefix}${code}`;
  
  try {
    const response = await fetchUTF8(url, DATA_SOURCES.eastmoney.headers);
    const json = JSON.parse(response);
    
    if (!json.data || !json.data.length) {
      return [];
    }
    
    return json.data.map((item: any) => ({
      code: item.SECURITY_CODE,
      name: item.SECURITY_NAME_ABBR,
      reportDate: item.REPORT_DATE,
      reportType: item.REPORT_TYPE,
      
      // 每股收益
      epsjb: item.EPSJB || 0,
      epskcjb: item.EPSKCJB || 0,
      
      // 每股指标
      bps: item.BPS || 0,
      mgzbgj: item.MGZBGJ || 0,
      mgwfplr: item.MGWFPLR || 0,
      mgjyxjje: item.MGJYXJJE || 0,
      
      // 利润表
      totalOperateReve: item.TOTALOPERATEREVE || 0,
      mlr: item.MLR || 0,
      parentNetProfit: item.PARENTNETPROFIT || 0,
      kcfjcxsyjlr: item.KCFJCXSYJLR || 0,
      
      // 盈利能力
      roejq: item.ROEJQ || 0,
      zzccjll: item.ZZCJLL || 0,
      xsjll: item.XSJLL || 0,
      xsml: item.XSMLL || 0,
      
      // 资产负债
      zcfzl: item.ZCFZL || 0,
      liability: item.LIABILITY || 0,
      
      // 成长能力
      totalOperateReveTz: item.TOTALOPERATEREVETZ || 0,
      parentNetProfitTz: item.PARENTNETPROFITTZ || 0,
      kcfjcxsyjlrTz: item.KCFJCXSYJLRTZ || 0,
      
      // 其他指标
      staffNum: item.STAFF_NUM || 0,
      taxRate: item.TAXRATE || 0
    }));
  } catch (error) {
    console.error(`获取财务数据失败: ${code}`, error);
    return [];
  }
}

/**
 * 获取最新财务指标
 */
export async function fetchLatestFinancial(code: string): Promise<FinancialData | null> {
  const data = await fetchFinancialData(code, 1);
  return data.length > 0 ? data[0] : null;
}

/**
 * 获取多年财务数据
 */
export async function fetchMultiYearFinancial(code: string, years: number = 4): Promise<FinancialData[]> {
  const data = await fetchFinancialData(code, 1);
  return data.slice(0, years);
}
