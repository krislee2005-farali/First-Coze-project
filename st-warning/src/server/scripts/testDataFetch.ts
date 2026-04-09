/**
 * 数据获取测试脚本
 * 运行: node --loader ts-node/esm src/server/scripts/testDataFetch.ts
 */

import { fetchTencentQuote, fetchTencentQuotes } from '../scrapers/tencent.js';
import { fetchSinaStockList, fetchSinaStockCount } from '../scrapers/sina.js';
import { fetchFinancialData, fetchLatestFinancial } from '../scrapers/eastmoney.js';

async function testQuote() {
  console.log('=== 测试行情数据获取 ===\n');
  
  // 测试单只股票
  console.log('1. 测试单只股票行情 (贵州茅台 600519):');
  const quote = await fetchTencentQuote('600519');
  if (quote) {
    console.log(`   代码: ${quote.code}`);
    console.log(`   名称: ${quote.name}`);
    console.log(`   当前价: ${quote.price}`);
    console.log(`   涨跌: ${quote.change} (${quote.changePercent}%)`);
    console.log(`   市盈率: ${quote.pe}`);
    console.log(`   市净率: ${quote.pb}`);
    console.log(`   更新时间: ${quote.updateTime}`);
  } else {
    console.log('   获取失败');
  }
  
  console.log('\n2. 测试批量股票行情:');
  const quotes = await fetchTencentQuotes(['600519', '000001', '300001']);
  console.log(`   获取到 ${quotes.length} 只股票`);
  quotes.forEach(q => {
    console.log(`   ${q.code} ${q.name}: ${q.price} (${q.changePercent}%)`);
  });
  
  console.log('\n3. 测试ST股票 (ST大集 000564):');
  const stQuote = await fetchTencentQuote('000564');
  if (stQuote) {
    console.log(`   代码: ${stQuote.code}`);
    console.log(`   名称: ${stQuote.name}`);
    console.log(`   当前价: ${stQuote.price}`);
    console.log(`   市盈率: ${stQuote.pe}`);
  }
}

async function testList() {
  console.log('\n=== 测试股票列表获取 ===\n');
  
  console.log('1. 获取股票总数:');
  const count = await fetchSinaStockCount();
  console.log(`   沪深A股总数: ${count}`);
  
  console.log('\n2. 获取股票列表 (第1页, 10只):');
  const result = await fetchSinaStockList(1, 10);
  console.log(`   总数: ${result.total}`);
  console.log('   前10只:');
  result.data.forEach((stock, i) => {
    console.log(`   ${i + 1}. ${stock.code} ${stock.name} 涨跌:${stock.changepercent}%`);
  });
}

async function testFinancial() {
  console.log('\n=== 测试财务数据获取 ===\n');
  
  console.log('1. 获取贵州茅台最新财务数据:');
  const financial = await fetchLatestFinancial('600519');
  if (financial) {
    console.log(`   报告期: ${financial.reportDate}`);
    console.log(`   报告类型: ${financial.reportType}`);
    console.log(`   每股收益: ${financial.epsjb}`);
    console.log(`   每股净资产: ${financial.bps}`);
    console.log(`   营业总收入: ${(financial.totalOperateReve / 1e8).toFixed(2)}亿元`);
    console.log(`   归母净利润: ${(financial.parentNetProfit / 1e8).toFixed(2)}亿元`);
    console.log(`   扣非净利润: ${(financial.kcfjcxsyjlr / 1e8).toFixed(2)}亿元`);
    console.log(`   净资产收益率: ${financial.roejq}%`);
    console.log(`   资产负债率: ${financial.zcfzl}%`);
  } else {
    console.log('   获取失败');
  }
  
  console.log('\n2. 获取多年财务数据 (贵州茅台, 近4年):');
  const multiYear = await fetchFinancialData('600519');
  console.log(`   获取到 ${multiYear.length} 期数据`);
  multiYear.slice(0, 4).forEach(f => {
    console.log(`   ${f.reportDate}: 净利润=${(f.parentNetProfit / 1e8).toFixed(2)}亿元, 扣非=${(f.kcfjcxsyjlr / 1e8).toFixed(2)}亿元`);
  });
}

async function runTests() {
  console.log('开始测试数据获取模块...\n');
  
  try {
    await testQuote();
    await testList();
    await testFinancial();
    
    console.log('\n=== 测试完成 ===');
  } catch (error) {
    console.error('测试过程中发生错误:', error);
  }
}

runTests();
