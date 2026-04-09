import React, { useState, useEffect } from 'react';

const API_BASE = '/api';

interface StockQuote {
  code: string;
  name: string;
  price: number;
  change: number;
  changePercent: number;
  pe: number;
  pb: number;
  marketCap: number;
  updateTime: string;
}

interface FinancialData {
  code: string;
  name: string;
  reportDate: string;
  reportType: string;
  epsjb: number;
  bps: number;
  totalOperateReve: number;
  parentNetProfit: number;
  kcfjcxsyjlr: number;
  roejq: number;
  zcfzl: number;
}

function formatMoney(num: number): string {
  if (Math.abs(num) >= 1e8) return (num / 1e8).toFixed(2) + '亿';
  if (Math.abs(num) >= 1e4) return (num / 1e4).toFixed(2) + '万';
  return num.toFixed(2);
}

function App() {
  const [code, setCode] = useState('600519');
  const [quote, setQuote] = useState<StockQuote | null>(null);
  const [financials, setFinancials] = useState<FinancialData[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const fetchData = async () => {
    if (!code.trim()) return;
    setLoading(true);
    setError('');
    try {
      const [quoteRes, finRes] = await Promise.all([
        fetch(`${API_BASE}/quote?code=${code}`),
        fetch(`${API_BASE}/financial?code=${code}`)
      ]);
      const quoteData = await quoteRes.json();
      const finData = await finRes.json();
      if (quoteData.success) setQuote(quoteData.data);
      if (finData.success) setFinancials(finData.data || []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  const changeColor = (val: number) => val >= 0 ? '#e74c3c' : '#2ecc71';

  return (
    <div style={{ fontFamily: '-apple-system, BlinkMacSystemFont, sans-serif', background: '#0d1117', color: '#c9d1d9', minHeight: '100vh', padding: 20 }}>
      <h1 style={{ color: '#58a6ff', marginBottom: 20 }}>A股风险分析系统 - ST预警</h1>

      {/* 搜索栏 */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 24 }}>
        <input
          value={code}
          onChange={e => setCode(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && fetchData()}
          placeholder="输入股票代码，如 600519"
          style={{ padding: '8px 16px', fontSize: 16, borderRadius: 6, border: '1px solid #30363d', background: '#161b22', color: '#c9d1d9', width: 240 }}
        />
        <button onClick={fetchData} disabled={loading} style={{ padding: '8px 24px', fontSize: 16, borderRadius: 6, border: 'none', background: '#238636', color: '#fff', cursor: 'pointer' }}>
          {loading ? '加载中...' : '查询分析'}
        </button>
      </div>

      {error && <div style={{ color: '#f85149', marginBottom: 16 }}>错误: {error}</div>}

      {/* 行情卡片 */}
      {quote && (
        <div style={{ background: '#161b22', border: '1px solid #30363d', borderRadius: 8, padding: 20, marginBottom: 16 }}>
          <h2 style={{ color: '#f0883e', marginTop: 0 }}>
            {quote.name} <span style={{ color: '#8b949e', fontSize: 14 }}>({quote.code})</span>
          </h2>
          <div style={{ display: 'flex', gap: 32, flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: 32, fontWeight: 'bold', color: changeColor(quote.change) }}>
                {quote.price.toFixed(2)}
              </div>
              <div style={{ color: changeColor(quote.change), fontSize: 14 }}>
                {quote.change >= 0 ? '+' : ''}{quote.change.toFixed(2)} ({quote.changePercent.toFixed(2)}%)
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 24px', fontSize: 14 }}>
              <span style={{ color: '#8b949e' }}>开盘</span><span>{quote.open?.toFixed(2)}</span>
              <span style={{ color: '#8b949e' }}>最高</span><span style={{ color: '#e74c3c' }}>{quote.high?.toFixed(2)}</span>
              <span style={{ color: '#8b949e' }}>最低</span><span style={{ color: '#2ecc71' }}>{quote.low?.toFixed(2)}</span>
              <span style={{ color: '#8b949e' }}>昨收</span><span>{quote.close?.toFixed(2)}</span>
              <span style={{ color: '#8b949e' }}>市盈率</span><span>{quote.pe > 0 ? quote.pe.toFixed(2) : 'N/A'}</span>
              <span style={{ color: '#8b949e' }}>市净率</span><span>{quote.pb > 0 ? quote.pb.toFixed(2) : 'N/A'}</span>
              <span style={{ color: '#8b949e' }}>市值</span><span>{formatMoney(quote.marketCap * 10000)}</span>
            </div>
          </div>
        </div>
      )}

      {/* 财务数据 */}
      {financials.length > 0 && (
        <div style={{ background: '#161b22', border: '1px solid #30363d', borderRadius: 8, padding: 20, marginBottom: 16 }}>
          <h2 style={{ color: '#f0883e', marginTop: 0 }}>财务数据</h2>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #30363d' }}>
                  <th style={thStyle}>报告期</th>
                  <th style={thStyle}>类型</th>
                  <th style={thStyle}>每股收益</th>
                  <th style={thStyle}>每股净资产</th>
                  <th style={thStyle}>营业收入</th>
                  <th style={thStyle}>归母净利润</th>
                  <th style={thStyle}>扣非净利润</th>
                  <th style={thStyle}>ROE</th>
                  <th style={thStyle}>资产负债率</th>
                </tr>
              </thead>
              <tbody>
                {financials.slice(0, 4).map((f, i) => (
                  <tr key={i} style={{ borderBottom: '1px solid #21262d' }}>
                    <td style={tdStyle}>{f.reportDate?.split(' ')[0]}</td>
                    <td style={tdStyle}>{f.reportType}</td>
                    <td style={tdStyle}>{f.epsjb}</td>
                    <td style={tdStyle}>{f.bps.toFixed(4)}</td>
                    <td style={tdStyle}>{formatMoney(f.totalOperateReve)}</td>
                    <td style={{ ...tdStyle, color: f.parentNetProfit >= 0 ? '#2ecc71' : '#f85149' }}>{formatMoney(f.parentNetProfit)}</td>
                    <td style={{ ...tdStyle, color: f.kcfjcxsyjlr >= 0 ? '#2ecc71' : '#f85149' }}>{formatMoney(f.kcfjcxsyjlr)}</td>
                    <td style={tdStyle}>{f.roejq.toFixed(2)}%</td>
                    <td style={tdStyle}>{f.zcfzl.toFixed(2)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ST风险评估 */}
      {financials.length > 0 && <RiskAssessment financials={financials} />}
    </div>
  );
}

const thStyle: React.CSSProperties = { textAlign: 'left', padding: '8px 12px', color: '#8b949e', fontWeight: 'normal' };
const tdStyle: React.CSSProperties = { padding: '8px 12px' };

function RiskAssessment({ financials }: { financials: FinancialData[] }) {
  const risks: string[] = [];
  let score = 0;

  let consecutiveLoss = 0;
  for (const f of financials) {
    if (f.parentNetProfit < 0) consecutiveLoss++;
    else break;
  }
  if (consecutiveLoss >= 2) { risks.push(`连续${consecutiveLoss}年亏损，可能触发ST`); score += 40; }
  if (financials[0].bps < 1) { risks.push('每股净资产低于1元，存在退市风险'); score += 30; }
  if (financials[0].totalOperateReve < 1e8 && financials[0].parentNetProfit < 0) { risks.push('营收低于1亿元且亏损'); score += 20; }
  if (financials[0].kcfjcxsyjlr < 0 && financials[0].parentNetProfit > 0) { risks.push('扣非净利润为负，靠非经常性损益盈利'); score += 15; }

  let level = '低', color = '#2ecc71';
  if (score >= 60) { level = '极高'; color = '#f85149'; }
  else if (score >= 40) { level = '高'; color = '#f85149'; }
  else if (score >= 20) { level = '中'; color = '#d29922'; }

  return (
    <div style={{ background: '#161b22', border: '1px solid #30363d', borderRadius: 8, padding: 20 }}>
      <h2 style={{ color: '#f0883e', marginTop: 0 }}>ST/退市风险评估</h2>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
        <span style={{ fontSize: 18, fontWeight: 'bold', color }}>风险等级: {level}</span>
        <span style={{ color: '#8b949e' }}>({score}/100)</span>
      </div>
      {risks.length > 0 ? risks.map((r, i) => (
        <div key={i} style={{ color: '#f85149', marginBottom: 4 }}>&#9888;&#65039; {r}</div>
      )) : (
        <div style={{ color: '#2ecc71' }}>&#10003; 未发现明显ST/退市风险</div>
      )}
    </div>
  );
}

export default App;
