import React, { useState, useEffect, useCallback } from 'react';

// ===================== 类型定义 =====================
interface StockQuote {
  code: string; name: string; isST?: boolean;
  price: number; change: number; changePercent: number;
  open: number; close: number; high: number; low: number;
  pe: number; pb: number; volume: number; amount: number;
  marketCap: number; updateTime: string;
}
interface FinData {
  code: string; name: string; reportDate: string; reportType: string;
  epsjb: number; bps: number; totalOperateReve: number;
  parentNetProfit: number; kcfjcxsyjlr: number; roejq: number; zcfzl: number;
}
interface RiskItem { type: string; text: string; }
interface RiskResult { score: number; level: string; risks: RiskItem[]; consecutiveLossYears?: number; }
interface DelistResult { probability: number; level: string; reasons: RiskItem[]; }
interface UncapCondition { met: boolean; text: string; }
interface UncapResult { probability: number; level: string; conditions: UncapCondition[]; }
interface AnalysisData {
  code: string; name: string; quote: StockQuote | null;
  financials: FinData[]; risk: RiskResult; delist: DelistResult; uncap: UncapResult;
}
interface ScreenItem {
  code: string; name: string; price: number;
  risk: RiskResult; latestFin: FinData;
}
interface DelistItem {
  code: string; name: string; price: number;
  delist: DelistResult; uncap: UncapResult; latestFin: FinData;
}

const API = '/api';

function fmt(n: number | null | undefined): string {
  if (n == null) return '-';
  if (Math.abs(n) >= 1e8) return (n / 1e8).toFixed(2) + '亿';
  if (Math.abs(n) >= 1e4) return (n / 1e4).toFixed(2) + '万';
  return n.toFixed(2);
}
const chgColor = (v: number) => v >= 0 ? '#e74c3c' : '#27ae60';
const riskColor = (l: string) => {
  switch (l) {
    case '极高': return '#ff4444';
    case '高': return '#ff6b35';
    case '中': return '#f0a500';
    default: return '#2ecc71';
  }
};

// ===================== 侧边栏 =====================
type Page = 'overview' | 'screen' | 'delist' | 'uncap' | 'analyze' | 'ai';
const NAV: { key: Page; label: string; icon: string }[] = [
  { key: 'overview', label: '主页概览', icon: '📊' },
  { key: 'screen', label: '潜在ST筛选', icon: '🔍' },
  { key: 'delist', label: '退市风险预测', icon: '⚠️' },
  { key: 'uncap', label: '摘帽可能性', icon: '📋' },
  { key: 'analyze', label: '股票查询', icon: '🔎' },
  { key: 'ai', label: 'AI分析', icon: '🤖' },
];

// ===================== 主应用 =====================
export default function App() {
  const [page, setPage] = useState<Page>('overview');

  return (
    <div style={{ display: 'flex', minHeight: '100vh', fontFamily: '-apple-system,BlinkMacSystemFont,sans-serif', background: '#0d1117', color: '#c9d1d9' }}>
      {/* 侧边栏 */}
      <nav style={{ width: 200, background: '#161b22', borderRight: '1px solid #30363d', padding: '16px 0', flexShrink: 0 }}>
        <div style={{ padding: '0 20px 20px', borderBottom: '1px solid #30363d', marginBottom: 12 }}>
          <div style={{ fontSize: 18, fontWeight: 700, color: '#58a6ff' }}>ST-Warning</div>
          <div style={{ fontSize: 12, color: '#8b949e', marginTop: 4 }}>A股风险分析系统</div>
        </div>
        {NAV.map(n => (
          <div key={n.key} onClick={() => setPage(n.key)}
            style={{
              padding: '10px 20px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10,
              background: page === n.key ? '#1f2937' : 'transparent',
              borderLeft: page === n.key ? '3px solid #58a6ff' : '3px solid transparent',
              color: page === n.key ? '#58a6ff' : '#8b949e',
              fontWeight: page === n.key ? 600 : 400,
              transition: 'all 0.15s'
            }}>
            <span>{n.icon}</span><span>{n.label}</span>
          </div>
        ))}
      </nav>

      {/* 主内容 */}
      <main style={{ flex: 1, padding: 24, overflowY: 'auto', maxHeight: '100vh' }}>
        {page === 'overview' && <OverviewPage />}
        {page === 'screen' && <ScreenPage />}
        {page === 'delist' && <DelistPage />}
        {page === 'uncap' && <UncapPage />}
        {page === 'analyze' && <AnalyzePage />}
        {page === 'ai' && <AIPage />}
      </main>
    </div>
  );
}

// ===================== 卡片组件 =====================
function Card({ title, children, style }: { title?: string; children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div style={{ background: '#161b22', border: '1px solid #30363d', borderRadius: 8, padding: 20, marginBottom: 16, ...style }}>
      {title && <h3 style={{ color: '#f0883e', marginTop: 0, marginBottom: 16, fontSize: 16 }}>{title}</h3>}
      {children}
    </div>
  );
}

function Badge({ level, children }: { level: string; children?: React.ReactNode }) {
  const bg = riskColor(level);
  return <span style={{ background: bg, color: '#fff', padding: '2px 10px', borderRadius: 10, fontSize: 12, fontWeight: 600 }}>{children || level}</span>;
}

function ProgressBar({ value, max = 100, color }: { value: number; max?: number; color?: string }) {
  const pct = Math.min((value / max) * 100, 100);
  return (
    <div style={{ background: '#21262d', borderRadius: 4, height: 8, width: '100%' }}>
      <div style={{ background: color || '#58a6ff', height: '100%', borderRadius: 4, width: `${pct}%`, transition: 'width 0.3s' }} />
    </div>
  );
}

// ===================== 主页概览 =====================
function OverviewPage() {
  const [aiStatus, setAiStatus] = useState<{ available: boolean; models: string[] } | null>(null);

  useEffect(() => {
    fetch(`${API}/ai/status`).then(r => r.json()).then(d => { if (d.success) setAiStatus(d.data); }).catch(() => {});
  }, []);

  return (
    <div>
      <h2 style={{ color: '#e6edf3', marginTop: 0 }}>市场风险概览</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 16, marginBottom: 24 }}>
        <Card style={{ textAlign: 'center', padding: 24 }}>
          <div style={{ fontSize: 36, fontWeight: 700, color: '#58a6ff' }}>ST</div>
          <div style={{ color: '#8b949e', marginTop: 8 }}>潜在风险筛选</div>
          <div style={{ color: '#8b949e', fontSize: 13, marginTop: 4 }}>基于财务数据筛选最可能成为ST的股票</div>
        </Card>
        <Card style={{ textAlign: 'center', padding: 24 }}>
          <div style={{ fontSize: 36, fontWeight: 700, color: '#f85149' }}>⚠️</div>
          <div style={{ color: '#8b949e', marginTop: 8 }}>退市风险预测</div>
          <div style={{ color: '#8b949e', fontSize: 13, marginTop: 4 }}>预测现有ST股票的退市概率</div>
        </Card>
        <Card style={{ textAlign: 'center', padding: 24 }}>
          <div style={{ fontSize: 36, fontWeight: 700, color: '#2ecc71' }}>📋</div>
          <div style={{ color: '#8b949e', marginTop: 8 }}>摘帽可能性</div>
          <div style={{ color: '#8b949e', fontSize: 13, marginTop: 4 }}>评估ST股票2026年摘帽前景</div>
        </Card>
        <Card style={{ textAlign: 'center', padding: 24 }}>
          <div style={{ fontSize: 36, fontWeight: 700, color: '#d2a8ff' }}>🤖</div>
          <div style={{ color: '#8b949e', marginTop: 8 }}>AI基本面分析</div>
          <div style={{ color: aiStatus?.available ? '#2ecc71' : '#f85149', fontSize: 13, marginTop: 4 }}>
            Ollama {aiStatus ? (aiStatus.available ? `已连接 (${aiStatus.models[0] || ''})` : '未连接') : '检测中...'}
          </div>
        </Card>
      </div>

      <Card title="使用指南">
        <div style={{ display: 'grid', gap: 12 }}>
          <div><b style={{ color: '#58a6ff' }}>1. 潜在ST筛选</b> — 全市场扫描，结合财务数据筛选10-20只最可能成为ST的股票，附详细理由</div>
          <div><b style={{ color: '#f85149' }}>2. 退市风险预测</b> — 针对现有ST股票，基于最新财务数据预测退市概率及关键风险</div>
          <div><b style={{ color: '#2ecc71' }}>3. 摘帽可能性</b> — 评估ST股票2026年能否摘帽，列出需满足的条件</div>
          <div><b style={{ color: '#f0883e' }}>4. 股票查询</b> — 输入股票代码，获取综合分析含ST/退市预警</div>
          <div><b style={{ color: '#d2a8ff' }}>5. AI分析</b> — 调用本地Ollama大模型，深度分析单只股票基本面</div>
        </div>
      </Card>
    </div>
  );
}

// ===================== 潜在ST筛选 =====================
function ScreenPage() {
  const [results, setResults] = useState<ScreenItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState('');

  const doScreen = async () => {
    setLoading(true); setProgress('开始全市场扫描...'); setResults([]);
    try {
      const res = await fetch(`${API}/screen/potential-st?top=20`);
      const data = await res.json();
      if (data.success) {
        setResults(data.data);
        setProgress(`扫描完成，发现 ${data.data.filter((d: ScreenItem) => d.risk.score >= 20).length} 只风险股票`);
      } else {
        setProgress('扫描失败: ' + (data.error || '未知错误'));
      }
    } catch (e: any) {
      setProgress('请求失败: ' + e.message);
    }
    setLoading(false);
  };

  return (
    <div>
      <h2 style={{ color: '#e6edf3', marginTop: 0 }}>潜在ST股票筛选</h2>
      <Card>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <button onClick={doScreen} disabled={loading}
            style={{ padding: '10px 24px', background: loading ? '#30363d' : '#238636', color: '#fff', border: 'none', borderRadius: 6, fontSize: 14, cursor: loading ? 'not-allowed' : 'pointer' }}>
            {loading ? '扫描中...' : '开始全市场扫描'}
          </button>
          {progress && <span style={{ color: '#8b949e', fontSize: 13 }}>{progress}</span>}
        </div>
        <div style={{ color: '#8b949e', fontSize: 12, marginTop: 8 }}>
          扫描全市场股票，结合连续亏损、每股净资产、营收等指标筛选潜在ST标的
        </div>
      </Card>

      {results.length > 0 && (
        <Card title={`筛选结果 TOP ${results.length}`}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '2px solid #30363d' }}>
                <th style={thS}>代码</th><th style={thS}>名称</th><th style={thS}>股价</th>
                <th style={thS}>风险评分</th><th style={thS}>风险等级</th>
                <th style={thS}>最新净利润</th><th style={thS}>每股净资产</th><th style={thS}>风险详情</th>
              </tr>
            </thead>
            <tbody>
              {results.map((r, i) => (
                <tr key={i} style={{ borderBottom: '1px solid #21262d' }}>
                  <td style={tdS}>{r.code}</td>
                  <td style={{ ...tdS, fontWeight: 600 }}>{r.name}</td>
                  <td style={{ ...tdS, color: chgColor(r.price - r.latestFin?.bps * 0 || 0) }}>{r.price?.toFixed(2)}</td>
                  <td style={tdS}><ProgressBar value={r.risk.score} color={riskColor(r.risk.level)} /><span style={{ fontSize: 11, color: '#8b949e' }}>{r.risk.score}/100</span></td>
                  <td style={tdS}><Badge level={r.risk.level} /></td>
                  <td style={{ ...tdS, color: r.latestFin?.parentNetProfit >= 0 ? '#2ecc71' : '#f85149' }}>{fmt(r.latestFin?.parentNetProfit)}</td>
                  <td style={{ ...tdS, color: r.latestFin?.bps < 1 ? '#f85149' : 'inherit' }}>{r.latestFin?.bps?.toFixed(4)}</td>
                  <td style={tdS}>{r.risk.risks.map((rk, j) => <div key={j} style={{ color: rk.type === 'critical' ? '#f85149' : '#d29922', fontSize: 11 }}>{rk.text}</div>)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

// ===================== 退市风险预测 =====================
function DelistPage() {
  const [results, setResults] = useState<DelistItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState('');

  const doPredict = async () => {
    setLoading(true); setProgress('扫描ST股票...'); setResults([]);
    try {
      const res = await fetch(`${API}/predict/delist?top=20`);
      const data = await res.json();
      if (data.success) {
        setResults(data.data);
        setProgress(`找到 ${data.data.length} 只ST股票`);
      } else {
        setProgress('预测失败: ' + (data.error || '未知错误'));
      }
    } catch (e: any) {
      setProgress('请求失败: ' + e.message);
    }
    setLoading(false);
  };

  return (
    <div>
      <h2 style={{ color: '#e6edf3', marginTop: 0 }}>ST股票退市风险预测</h2>
      <Card>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <button onClick={doPredict} disabled={loading}
            style={{ padding: '10px 24px', background: loading ? '#30363d' : '#da3633', color: '#fff', border: 'none', borderRadius: 6, fontSize: 14, cursor: loading ? 'not-allowed' : 'pointer' }}>
            {loading ? '扫描中...' : '扫描ST股票退市风险'}
          </button>
          {progress && <span style={{ color: '#8b949e', fontSize: 13 }}>{progress}</span>}
        </div>
      </Card>

      {results.length > 0 && (
        <Card title={`退市风险预测 TOP ${results.length}`}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '2px solid #30363d' }}>
                <th style={thS}>代码</th><th style={thS}>名称</th><th style={thS}>股价</th>
                <th style={thS}>退市概率</th><th style={thS}>风险等级</th>
                <th style={thS}>净利润</th><th style={thS}>每股净资产</th><th style={thS}>退市风险详情</th>
              </tr>
            </thead>
            <tbody>
              {results.map((r, i) => (
                <tr key={i} style={{ borderBottom: '1px solid #21262d' }}>
                  <td style={tdS}>{r.code}</td>
                  <td style={{ ...tdS, fontWeight: 600, color: '#f85149' }}>{r.name}</td>
                  <td style={{ ...tdS, color: r.price < 2 ? '#f85149' : 'inherit' }}>{r.price?.toFixed(2)}</td>
                  <td style={tdS}><ProgressBar value={r.delist.probability} color={riskColor(r.delist.level)} /><span style={{ fontSize: 11 }}>{r.delist.probability}%</span></td>
                  <td style={tdS}><Badge level={r.delist.level} /></td>
                  <td style={{ ...tdS, color: r.latestFin?.parentNetProfit >= 0 ? '#2ecc71' : '#f85149' }}>{fmt(r.latestFin?.parentNetProfit)}</td>
                  <td style={{ ...tdS, color: r.latestFin?.bps < 1 ? '#f85149' : 'inherit' }}>{r.latestFin?.bps?.toFixed(4)}</td>
                  <td style={tdS}>{r.delist.reasons.map((rk, j) => <div key={j} style={{ color: rk.type === 'critical' ? '#f85149' : '#d29922', fontSize: 11 }}>{rk.text}</div>)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

// ===================== 摘帽可能性 =====================
function UncapPage() {
  const [results, setResults] = useState<DelistItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState('');

  const doUncap = async () => {
    setLoading(true); setProgress('分析ST股票摘帽前景...'); setResults([]);
    try {
      const res = await fetch(`${API}/predict/delist?top=20`);
      const data = await res.json();
      if (data.success) {
        // 按摘帽概率排序
        const sorted = [...data.data].sort((a: DelistItem, b: DelistItem) => b.uncap.probability - a.uncap.probability);
        setResults(sorted);
        setProgress(`共 ${data.data.length} 只ST股票`);
      }
    } catch (e: any) {
      setProgress('请求失败: ' + e.message);
    }
    setLoading(false);
  };

  return (
    <div>
      <h2 style={{ color: '#e6edf3', marginTop: 0 }}>ST股票2026年摘帽可能性</h2>
      <Card>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <button onClick={doUncap} disabled={loading}
            style={{ padding: '10px 24px', background: loading ? '#30363d' : '#238636', color: '#fff', border: 'none', borderRadius: 6, fontSize: 14, cursor: loading ? 'not-allowed' : 'pointer' }}>
            {loading ? '分析中...' : '评估摘帽可能性'}
          </button>
          {progress && <span style={{ color: '#8b949e', fontSize: 13 }}>{progress}</span>}
        </div>
      </Card>

      {results.length > 0 && (
        <Card title={`摘帽可能性排名`}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '2px solid #30363d' }}>
                <th style={thS}>代码</th><th style={thS}>名称</th><th style={thS}>股价</th>
                <th style={thS}>摘帽概率</th><th style={thS}>可能性</th><th style={thS}>条件满足情况</th>
              </tr>
            </thead>
            <tbody>
              {results.map((r, i) => (
                <tr key={i} style={{ borderBottom: '1px solid #21262d' }}>
                  <td style={tdS}>{r.code}</td>
                  <td style={{ ...tdS, fontWeight: 600, color: '#f0883e' }}>{r.name}</td>
                  <td style={tdS}>{r.price?.toFixed(2)}</td>
                  <td style={tdS}><ProgressBar value={r.uncap.probability} color={r.uncap.probability >= 60 ? '#2ecc71' : r.uncap.probability >= 40 ? '#f0a500' : '#f85149'} /><span style={{ fontSize: 11 }}>{r.uncap.probability}%</span></td>
                  <td style={tdS}><Badge level={r.uncap.level}>{r.uncap.level}</Badge></td>
                  <td style={tdS}>
                    {r.uncap.conditions.map((c, j) => (
                      <div key={j} style={{ fontSize: 11, color: c.met ? '#2ecc71' : '#f85149' }}>
                        {c.met ? '✓' : '✗'} {c.text}
                      </div>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

// ===================== 股票查询 =====================
function AnalyzePage() {
  const [code, setCode] = useState('600519');
  const [data, setData] = useState<AnalysisData | null>(null);
  const [loading, setLoading] = useState(false);

  const doAnalyze = useCallback(async () => {
    if (!code.trim()) return;
    setLoading(true);
    try {
      const res = await fetch(`${API}/analyze?code=${code}`);
      const json = await res.json();
      if (json.success) setData(json.data);
      else setData(null);
    } catch { setData(null); }
    setLoading(false);
  }, [code]);

  useEffect(() => { doAnalyze(); }, []);

  const q = data?.quote;
  const f = data?.financials || [];

  return (
    <div>
      <h2 style={{ color: '#e6edf3', marginTop: 0 }}>股票综合分析</h2>
      <Card>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <input value={code} onChange={e => setCode(e.target.value)} onKeyDown={e => e.key === 'Enter' && doAnalyze()}
            placeholder="输入股票代码" style={inputS} />
          <button onClick={doAnalyze} disabled={loading} style={btnS}>{loading ? '分析中...' : '查询分析'}</button>
        </div>
      </Card>

      {data && (
        <>
          {/* 行情 */}
          {q && (
            <Card title="行情数据">
              <div style={{ display: 'flex', gap: 32, flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontSize: 28, fontWeight: 700, color: chgColor(q.change) }}>{q.price.toFixed(2)}</div>
                  <div style={{ color: chgColor(q.change) }}>{q.change >= 0 ? '+' : ''}{q.changePercent.toFixed(2)}%</div>
                  {q.isST && <div style={{ color: '#f85149', fontWeight: 700, marginTop: 4 }}>ST股票</div>}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 24px', fontSize: 13 }}>
                  <span style={lblS}>开盘</span><span>{q.open?.toFixed(2)}</span>
                  <span style={lblS}>最高</span><span style={{ color: '#e74c3c' }}>{q.high?.toFixed(2)}</span>
                  <span style={lblS}>最低</span><span style={{ color: '#27ae60' }}>{q.low?.toFixed(2)}</span>
                  <span style={lblS}>昨收</span><span>{q.close?.toFixed(2)}</span>
                  <span style={lblS}>市盈率</span><span>{q.pe > 0 ? q.pe.toFixed(2) : 'N/A'}</span>
                  <span style={lblS}>市净率</span><span>{q.pb > 0 ? q.pb.toFixed(2) : 'N/A'}</span>
                  <span style={lblS}>市值</span><span>{fmt(q.marketCap * 10000)}</span>
                </div>
              </div>
            </Card>
          )}

          {/* 财务数据 */}
          {f.length > 0 && (
            <Card title="财务数据">
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid #30363d' }}>
                      <th style={thS}>报告期</th><th style={thS}>类型</th><th style={thS}>每股收益</th>
                      <th style={thS}>每股净资产</th><th style={thS}>营业收入</th><th style={thS}>归母净利润</th>
                      <th style={thS}>扣非净利润</th><th style={thS}>ROE</th><th style={thS}>资产负债率</th>
                    </tr>
                  </thead>
                  <tbody>
                    {f.map((fi, i) => (
                      <tr key={i} style={{ borderBottom: '1px solid #21262d' }}>
                        <td style={tdS}>{fi.reportDate?.split(' ')[0]}</td>
                        <td style={tdS}>{fi.reportType}</td>
                        <td style={tdS}>{fi.epsjb}</td>
                        <td style={{ ...tdS, color: fi.bps < 1 ? '#f85149' : 'inherit' }}>{fi.bps.toFixed(4)}</td>
                        <td style={tdS}>{fmt(fi.totalOperateReve)}</td>
                        <td style={{ ...tdS, color: fi.parentNetProfit >= 0 ? '#2ecc71' : '#f85149' }}>{fmt(fi.parentNetProfit)}</td>
                        <td style={{ ...tdS, color: fi.kcfjcxsyjlr >= 0 ? '#2ecc71' : '#f85149' }}>{fmt(fi.kcfjcxsyjlr)}</td>
                        <td style={tdS}>{fi.roejq.toFixed(2)}%</td>
                        <td style={tdS}>{fi.zcfzl.toFixed(2)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* ST风险 + 退市风险 + 摘帽 */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16 }}>
            <Card title="ST风险">
              <div style={{ textAlign: 'center', marginBottom: 12 }}>
                <Badge level={data.risk.level}>{data.risk.level}</Badge>
                <span style={{ marginLeft: 8, color: '#8b949e' }}>{data.risk.score}/100</span>
              </div>
              <ProgressBar value={data.risk.score} color={riskColor(data.risk.level)} />
              {data.risk.risks.length > 0 ? data.risk.risks.map((r, i) => (
                <div key={i} style={{ color: r.type === 'critical' ? '#f85149' : '#d29922', fontSize: 12, marginTop: 6 }}>{r.text}</div>
              )) : <div style={{ color: '#2ecc71', fontSize: 12, marginTop: 6 }}>未发现明显ST风险</div>}
            </Card>

            <Card title="退市风险">
              <div style={{ textAlign: 'center', marginBottom: 12 }}>
                <Badge level={data.delist.level}>{data.delist.probability}%</Badge>
              </div>
              <ProgressBar value={data.delist.probability} color={riskColor(data.delist.level)} />
              {data.delist.reasons.length > 0 ? data.delist.reasons.map((r, i) => (
                <div key={i} style={{ color: r.type === 'critical' ? '#f85149' : '#d29922', fontSize: 12, marginTop: 6 }}>{r.text}</div>
              )) : <div style={{ color: '#2ecc71', fontSize: 12, marginTop: 6 }}>退市风险低</div>}
            </Card>

            <Card title="摘帽可能性">
              <div style={{ textAlign: 'center', marginBottom: 12 }}>
                <Badge level={data.uncap.level}>{data.uncap.probability}%</Badge>
              </div>
              <ProgressBar value={data.uncap.probability} color={data.uncap.probability >= 60 ? '#2ecc71' : '#f85149'} />
              {data.uncap.conditions.map((c, i) => (
                <div key={i} style={{ color: c.met ? '#2ecc71' : '#f85149', fontSize: 12, marginTop: 6 }}>{c.met ? '✓' : '✗'} {c.text}</div>
              ))}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

// ===================== AI分析 =====================
function AIPage() {
  const [code, setCode] = useState('600519');
  const [analysisType, setAnalysisType] = useState('comprehensive');
  const [model, setModel] = useState('');
  const [aiStatus, setAiStatus] = useState<{ available: boolean; models: string[]; config: any } | null>(null);
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [ollamaUrl, setOllamaUrl] = useState('');

  useEffect(() => {
    fetch(`${API}/ai/status`).then(r => r.json()).then(d => {
      if (d.success) {
        setAiStatus(d.data);
        if (d.data.models.length > 0) setModel(d.data.models[0]);
        setOllamaUrl(d.data.config.baseUrl);
      }
    }).catch(() => {});
  }, []);

  const updateConfig = async () => {
    await fetch(`${API}/ai/config`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ baseUrl: ollamaUrl, model })
    });
  };

  const doAnalyze = async () => {
    if (!code.trim()) return;
    setLoading(true); setResult(null);
    await updateConfig();
    try {
      const res = await fetch(`${API}/ai/analyze`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, type: analysisType, model })
      });
      const data = await res.json();
      setResult(data);
    } catch (e: any) {
      setResult({ success: false, error: e.message });
    }
    setLoading(false);
  };

  const analysisTypes = [
    { key: 'comprehensive', label: '综合分析' },
    { key: 'st_risk', label: 'ST风险分析' },
    { key: 'delist_risk', label: '退市风险预测' },
    { key: 'uncap', label: '摘帽可能性评估' }
  ];

  return (
    <div>
      <h2 style={{ color: '#e6edf3', marginTop: 0 }}>AI基本面分析</h2>

      {/* Ollama配置 */}
      <Card title="Ollama配置">
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ color: aiStatus?.available ? '#2ecc71' : '#f85149', fontSize: 18 }}>●</span>
            <span>{aiStatus?.available ? '已连接' : '未连接'}</span>
          </div>
          <input value={ollamaUrl} onChange={e => setOllamaUrl(e.target.value)} placeholder="Ollama地址"
            style={{ ...inputS, width: 260 }} />
          <select value={model} onChange={e => setModel(e.target.value)} style={{ ...inputS, width: 160 }}>
            {aiStatus?.models.map((m: string) => <option key={m} value={m}>{m}</option>)}
            {(!aiStatus?.models || aiStatus.models.length === 0) && <option value="qwen3:4b">qwen3:4b</option>}
          </select>
        </div>
        {!aiStatus?.available && (
          <div style={{ color: '#d29922', fontSize: 12, marginTop: 8 }}>
            请确保本地Ollama已启动。启动命令: ollama serve ，然后拉取模型: ollama pull qwen3:4b
          </div>
        )}
      </Card>

      {/* 分析配置 */}
      <Card title="分析设置">
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <input value={code} onChange={e => setCode(e.target.value)} placeholder="股票代码"
            onKeyDown={e => e.key === 'Enter' && doAnalyze()} style={inputS} />
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {analysisTypes.map(t => (
              <button key={t.key} onClick={() => setAnalysisType(t.key)}
                style={{
                  padding: '6px 14px', borderRadius: 4, border: '1px solid',
                  borderColor: analysisType === t.key ? '#58a6ff' : '#30363d',
                  background: analysisType === t.key ? '#1f2937' : 'transparent',
                  color: analysisType === t.key ? '#58a6ff' : '#8b949e',
                  fontSize: 12, cursor: 'pointer'
                }}>
                {t.label}
              </button>
            ))}
          </div>
          <button onClick={doAnalyze} disabled={loading}
            style={{ padding: '8px 24px', background: loading ? '#30363d' : '#8b5cf6', color: '#fff', border: 'none', borderRadius: 6, cursor: loading ? 'not-allowed' : 'pointer' }}>
            {loading ? 'AI分析中...' : '开始分析'}
          </button>
        </div>
      </Card>

      {/* 结果展示 */}
      {loading && (
        <Card>
          <div style={{ textAlign: 'center', padding: 40, color: '#8b949e' }}>
            <div style={{ fontSize: 36, marginBottom: 12 }}>🤖</div>
            <div>正在调用 {model} 分析中，请耐心等待...</div>
            <div style={{ fontSize: 12, marginTop: 8 }}>分析可能需要30秒-2分钟</div>
          </div>
        </Card>
      )}

      {result && !loading && (
        <>
          {/* 规则引擎结果 */}
          {result.success && result.risk && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16 }}>
              <Card title="ST风险">
                <div style={{ textAlign: 'center', marginBottom: 8 }}>
                  <Badge level={result.risk.level}>{result.risk.level}</Badge>
                  <span style={{ marginLeft: 8, color: '#8b949e' }}>{result.risk.score}/100</span>
                </div>
                {result.risk.risks?.map((r: RiskItem, i: number) => (
                  <div key={i} style={{ color: r.type === 'critical' ? '#f85149' : '#d29922', fontSize: 12, marginTop: 4 }}>{r.text}</div>
                ))}
              </Card>
              <Card title="退市风险">
                <div style={{ textAlign: 'center', marginBottom: 8 }}>
                  <Badge level={result.delist.level}>{result.delist.probability}%</Badge>
                </div>
                {result.delist.reasons?.map((r: RiskItem, i: number) => (
                  <div key={i} style={{ color: r.type === 'critical' ? '#f85149' : '#d29922', fontSize: 12, marginTop: 4 }}>{r.text}</div>
                ))}
              </Card>
              <Card title="摘帽可能性">
                <div style={{ textAlign: 'center', marginBottom: 8 }}>
                  <Badge level={result.uncap.level}>{result.uncap.probability}%</Badge>
                </div>
                {result.uncap.conditions?.map((c: UncapCondition, i: number) => (
                  <div key={i} style={{ color: c.met ? '#2ecc71' : '#f85149', fontSize: 12, marginTop: 4 }}>{c.met ? '✓' : '✗'} {c.text}</div>
                ))}
              </Card>
            </div>
          )}

          {/* AI分析结果 */}
          {result.aiAnalysis && (
            <Card title="AI分析报告">
              <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.8, fontSize: 14, color: '#e6edf3' }}>
                {result.aiAnalysis}
              </div>
            </Card>
          )}

          {result.error && (
            <Card>
              <div style={{ color: '#f85149' }}>错误: {result.error}</div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

// ===================== 样式常量 =====================
const thS: React.CSSProperties = { textAlign: 'left', padding: '8px 10px', color: '#8b949e', fontWeight: 'normal', fontSize: 12 };
const tdS: React.CSSProperties = { padding: '8px 10px', verticalAlign: 'top' };
const lblS: React.CSSProperties = { color: '#8b949e' };
const inputS: React.CSSProperties = { padding: '8px 14px', fontSize: 14, borderRadius: 6, border: '1px solid #30363d', background: '#0d1117', color: '#c9d1d9', outline: 'none' };
const btnS: React.CSSProperties = { padding: '8px 20px', fontSize: 14, borderRadius: 6, border: 'none', background: '#238636', color: '#fff', cursor: 'pointer' };
