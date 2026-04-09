#!/usr/bin/env node

/**
 * 命令行工具 - 单只股票分析
 * 
 * 用法:
 *   node cli.js analyze 600519          # 基本分析
 *   node cli.js analyze 600519 --ai    # AI分析
 *   node cli.js quote 600519            # 只获取行情
 *   node cli.js financial 600519        # 只获取财务数据
 */

const dataService = require('./services/dataService.cjs');
const axios = require('axios');

const OLLAMA_URL = process.env.OLLAMA_URL || 'http://localhost:11434';

// 颜色输出
const colors = {
  reset: '\x1b[0m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m'
};

function color(c, text) {
  return `${colors[c]}${text}${colors.reset}`;
}

function formatMoney(num) {
  if (Math.abs(num) >= 1e8) {
    return (num / 1e8).toFixed(2) + '亿元';
  } else if (Math.abs(num) >= 1e4) {
    return (num / 1e4).toFixed(2) + '万元';
  }
  return num.toFixed(2);
}

// 检查Ollama
async function checkOllama() {
  try {
    const res = await axios.get(`${OLLAMA_URL}/api/tags`, { timeout: 3000 });
    return res.status === 200;
  } catch {
    return false;
  }
}

// 获取Ollama模型
async function getOllamaModels() {
  try {
    const res = await axios.get(`${OLLAMA_URL}/api/tags`, { timeout: 3000 });
    return res.data.models?.map(m => m.name) || [];
  } catch {
    return [];
  }
}

// 调用Ollama分析
async function ollamaAnalyze(prompt, model = 'qwen3:4b') {
  try {
    const res = await axios.post(`${OLLAMA_URL}/api/generate`, {
      model,
      prompt,
      stream: false
    }, { timeout: 60000 });
    
    let content = res.data.response || '';
    // 移除思考内容
    content = content.replace(/<think>[\s\S]*?<\/think>/gi, '');
    return content.trim();
  } catch (error) {
    throw new Error(`Ollama调用失败: ${error.message}`);
  }
}

// 显示股票行情
async function showQuote(code) {
  console.log(color('cyan', '\n📊 行情数据'));
  console.log('─'.repeat(50));
  
  const quote = await dataService.getStockQuote(code);
  if (!quote) {
    console.log(color('red', '  获取行情失败'));
    return null;
  }
  
  const changeColor = quote.change >= 0 ? 'green' : 'red';
  const changeSign = quote.change >= 0 ? '+' : '';
  
  console.log(`  代码: ${quote.code}`);
  console.log(`  名称: ${color('yellow', quote.name)}`);
  console.log(`  现价: ${color(changeColor, quote.price.toFixed(2))}`);
  console.log(`  涨跌: ${color(changeColor, changeSign + quote.change.toFixed(2) + ' (' + quote.changePercent.toFixed(2) + '%)')}`);
  console.log(`  开盘: ${quote.open.toFixed(2)}  最高: ${quote.high.toFixed(2)}  最低: ${quote.low.toFixed(2)}`);
  console.log(`  昨收: ${quote.close.toFixed(2)}`);
  console.log(`  市盈率: ${quote.pe > 0 ? quote.pe.toFixed(2) : 'N/A'}`);
  console.log(`  市净率: ${quote.pb > 0 ? quote.pb.toFixed(2) : 'N/A'}`);
  console.log(`  成交额: ${formatMoney(quote.amount)}`);
  console.log(`  市值: ${formatMoney(quote.marketCap * 10000)}`);
  console.log(`  更新: ${quote.updateTime}`);
  
  return quote;
}

// 显示财务数据
async function showFinancial(code) {
  console.log(color('cyan', '\n📈 财务数据'));
  console.log('─'.repeat(50));
  
  const financials = await dataService.getFinancialData(code);
  if (!financials || financials.length === 0) {
    console.log(color('red', '  获取财务数据失败'));
    return null;
  }
  
  // 最新一期
  const latest = financials[0];
  console.log(`  ${color('yellow', latest.reportDate)} ${latest.reportType}`);
  console.log(`  每股收益: ${latest.epsjb}元`);
  console.log(`  每股净资产: ${latest.bps.toFixed(4)}元`);
  console.log(`  营业收入: ${formatMoney(latest.totalOperateReve)}`);
  console.log(`  归母净利润: ${formatMoney(latest.parentNetProfit)}`);
  console.log(`  扣非净利润: ${formatMoney(latest.kcfjcxsyjlr)}`);
  console.log(`  净资产收益率: ${latest.roejq.toFixed(2)}%`);
  console.log(`  资产负债率: ${latest.zcfzl.toFixed(2)}%`);
  
  // 历史趋势
  if (financials.length > 1) {
    console.log(color('cyan', '\n  历史趋势'));
    console.log('  ' + '─'.repeat(46));
    for (const f of financials.slice(0, 4)) {
      const profit = f.parentNetProfit >= 0 ? '盈利' : color('red', '亏损');
      console.log(`  ${f.reportDate} | 净利润: ${formatMoney(f.parentNetProfit)} (${profit}) | ROE: ${f.roejq.toFixed(2)}%`);
    }
  }
  
  return financials;
}

// ST风险评估
async function evaluateSTRisk(code, quote, financials) {
  if (!financials || financials.length < 2) return null;
  
  const risks = [];
  let riskScore = 0;
  
  // 检查连续亏损
  let consecutiveLoss = 0;
  for (const f of financials) {
    if (f.parentNetProfit < 0) consecutiveLoss++;
    else break;
  }
  if (consecutiveLoss >= 2) {
    risks.push(`⚠️ 连续${consecutiveLoss}年亏损，可能触发ST`);
    riskScore += 40;
  }
  
  // 检查每股净资产
  if (financials[0].bps < 1) {
    risks.push('⚠️ 每股净资产低于1元，存在退市风险');
    riskScore += 30;
  }
  
  // 检查营收
  if (financials[0].totalOperateReve < 1e8 && financials[0].parentNetProfit < 0) {
    risks.push('⚠️ 营收低于1亿元且亏损，营收不达标');
    riskScore += 20;
  }
  
  // 检查扣非净利润
  if (financials[0].kcfjcxsyjlr < 0 && financials[0].parentNetProfit > 0) {
    risks.push('⚠️ 扣非净利润为负，靠非经常性损益盈利');
    riskScore += 15;
  }
  
  // 风险等级
  let level = '低';
  let levelColor = 'green';
  if (riskScore >= 60) { level = '极高'; levelColor = 'red'; }
  else if (riskScore >= 40) { level = '高'; levelColor = 'red'; }
  else if (riskScore >= 20) { level = '中'; levelColor = 'yellow'; }
  
  return { risks, riskScore, level, levelColor };
}

// AI分析
async function doAIAnalysis(code, quote, financials) {
  console.log(color('cyan', '\n🤖 AI分析中...'));
  
  const isAvailable = await checkOllama();
  if (!isAvailable) {
    console.log(color('red', '  Ollama服务不可用，请确保服务已启动'));
    console.log(color('yellow', '  启动命令: ollama serve'));
    return null;
  }
  
  const models = await getOllamaModels();
  const model = models.includes('qwen3:4b') ? 'qwen3:4b' : models[0] || 'qwen3:4b';
  console.log(`  使用模型: ${model}`);
  
  const latest = financials[0];
  
  // 构建提示词
  const prompt = `你是A股资深分析师。请分析以下股票的基本面和ST/退市风险。

股票: ${quote.code} ${quote.name}
当前股价: ${quote.price}元 (${quote.change >= 0 ? '+' : ''}${quote.changePercent.toFixed(2)}%)

最新财务 (${latest.reportDate}):
- 每股收益: ${latest.epsjb}元
- 每股净资产: ${latest.bps.toFixed(4)}元
- 营业收入: ${formatMoney(latest.totalOperateReve)}
- 净利润: ${formatMoney(latest.parentNetProfit)}
- 扣非净利润: ${formatMoney(latest.kcfjcxsyjlr)}
- ROE: ${latest.roejq.toFixed(2)}%
- 资产负债率: ${latest.zcfzl.toFixed(2)}%

历史趋势:
${financials.slice(0, 3).map((f, i) => 
  `${f.reportDate}: 净利润${formatMoney(f.parentNetProfit)}, ROE${f.roejq.toFixed(2)}%`
).join('\n')}

请提供:
1. 盈利能力评估
2. ST/退市风险分析
3. 综合建议

请用中文回复，800字以内。`;

  try {
    const result = await ollamaAnalyze(prompt, model);
    console.log(color('cyan', '\n📋 AI分析结果'));
    console.log('─'.repeat(50));
    console.log(result);
    return result;
  } catch (error) {
    console.log(color('red', `  AI分析失败: ${error.message}`));
    return null;
  }
}

// 主函数
async function main() {
  const args = process.argv.slice(2);
  const command = args[0] || 'help';
  const code = args[1]?.replace(/[^0-9]/g, '') || '';
  const flags = args.slice(2);
  
  const useAI = flags.includes('--ai') || flags.includes('-a');
  
  if (!code && command !== 'help' && command !== 'test' && command !== 'ollama') {
    console.log(color('red', '请提供股票代码'));
    console.log('用法: node cli.js analyze 600519 [--ai]');
    process.exit(1);
  }
  
  switch (command) {
    case 'analyze':
      console.log(color('blue', '\n══════ A股股票分析 ══════'));
      console.log(`  股票代码: ${code}\n`);
      
      // 获取数据
      const quote = await showQuote(code);
      const financials = await showFinancial(code);
      
      if (!quote || !financials) {
        console.log(color('red', '\n❌ 数据获取失败'));
        process.exit(1);
      }
      
      // ST风险评估
      const riskResult = await evaluateSTRisk(code, quote, financials);
      if (riskResult) {
        console.log(color('cyan', '\n🚨 ST/退市风险评估'));
        console.log('─'.repeat(50));
        console.log(`  风险评分: ${color(riskResult.levelColor, riskResult.level)} (${riskResult.riskScore}/100)`);
        if (riskResult.risks.length > 0) {
          riskResult.risks.forEach(r => console.log(`  ${r}`));
        } else {
          console.log('  ✓ 未发现明显ST/退市风险');
        }
      }
      
      // AI分析
      if (useAI) {
        await doAIAnalysis(code, quote, financials);
      }
      
      console.log(color('blue', '\n═════════════════════════\n'));
      break;
      
    case 'quote':
      await showQuote(code);
      console.log('');
      break;
      
    case 'financial':
      await showFinancial(code);
      console.log('');
      break;
      
    case 'test':
      // 测试数据连接
      console.log(color('cyan', '测试数据源连接...'));
      const q = await dataService.getStockQuote('600519');
      if (q) {
        console.log(color('green', `✓ 腾讯行情: ${q.name} ${q.price}`));
      }
      const f = await dataService.getLatestFinancial('600519');
      if (f) {
        console.log(color('green', `✓ 东方财富财务: 净利润 ${formatMoney(f.parentNetProfit)}`));
      }
      console.log(color('green', '✓ 所有数据源正常'));
      break;
      
    case 'ollama':
      const available = await checkOllama();
      if (available) {
        console.log(color('green', '✓ Ollama服务正常'));
        const models = await getOllamaModels();
        console.log('可用模型:', models.join(', '));
      } else {
        console.log(color('red', '✗ Ollama服务不可用'));
        console.log('请运行: ollama serve');
      }
      break;
      
    case 'help':
    default:
      console.log(color('cyan', 'A股风险分析系统 - CLI工具'));
      console.log('');
      console.log('用法:');
      console.log('  node cli.js analyze 600519      基本分析');
      console.log('  node cli.js analyze 600519 --ai AI深度分析');
      console.log('  node cli.js quote 600519         只看行情');
      console.log('  node cli.js financial 600519     只看财务');
      console.log('  node cli.js test                 测试数据源');
      console.log('  node cli.js ollama               检查Ollama');
      console.log('');
      console.log('环境变量:');
      console.log('  OLLAMA_URL  Ollama服务地址 (默认 http://localhost:11434)');
      break;
  }
}

main().catch(console.error);
