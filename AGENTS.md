# A股ST风险与退市预警分析系统

## 项目概览
A股市场数据分析框架，支持沪深、创业、科创、北交所市场。通过基本面筛选、财务数据分析和AI辅助，识别潜在ST风险、预测退市可能性、评估摘帽前景。

## 技术栈
- **前端**: React 18 + Vite 5 + TypeScript (深色主题)
- **后端**: Node.js + Express (HTTP Server, CommonJS)
- **数据源**: 腾讯财经(行情), 东方财富(财务), 新浪财经(列表)
- **AI**: Ollama (qwen3:4b, 支持自定义端口)
- **包管理**: pnpm

## 目录结构
```
├── index.html              # 入口HTML
├── vite.config.ts          # Vite配置 (含API代理到5001)
├── .coze                   # 部署配置
├── src/
│   ├── client/
│   │   ├── main.tsx        # React入口
│   │   └── App.tsx         # 主应用 (5大功能页面)
│   └── server/
│       ├── dev.cjs         # 统一启动脚本 (API+Vite)
│       ├── apiServer.cjs   # API服务器 (端口5001)
│       └── services/
│           └── dataService.cjs  # 核心业务逻辑
```

## 构建与运行命令
- **安装依赖**: `pnpm install`
- **开发启动**: `node src/server/dev.cjs` (同时启动API:5001 + Vite:5000)
- **Vite开发**: `pnpm dev` (仅前端)
- **构建**: `pnpm build`

## API接口
| 方法 | 路径 | 功能 |
|------|------|------|
| GET | /api/quote?code=xxx | 行情数据 |
| GET | /api/financial?code=xxx | 财务数据 |
| GET | /api/analyze?code=xxx | 综合分析(ST+退市+摘帽) |
| GET | /api/screen/potential-st?top=N | 潜在ST筛选(全市场扫描) |
| GET | /api/predict/delist?top=N | ST股票退市预测 |
| POST | /api/ai/analyze | AI分析(Ollama) |
| GET | /api/ai/status | AI连接状态 |
| POST | /api/ai/config | AI配置更新 |
| GET | /api/stock-count | 股票总数 |
| GET | /api/health | 健康检查 |

## 前端页面
1. **主页概览** - 系统介绍与AI连接状态
2. **潜在ST筛选** - 全市场扫描，结合财务数据筛选风险股
3. **退市风险预测** - 现有ST股票退市概率评估
4. **摘帽可能性** - ST股票2026年摘帽前景
5. **股票查询** - 单只股票综合分析
6. **AI分析** - Ollama大模型深度基本面分析

## 编码规范
- 后端: CommonJS (.cjs), 200ms限流, 指数退避重试
- 前端: TypeScript + React, 内联样式(深色主题)
- 缓存: 行情60秒, 财务1小时, 扫描结果30分钟

## 关键注意事项
- 新浪API直接返回JSON数组(非JSONP), 解析时需兼容两种格式
- 北交所代码前缀: 4/8/9开头(含920xxx)
- Ollama的qwen3:4b带think模式, 需过滤`<think...</think`标签
- 市场前缀映射: 0/3→sz, 4/8/9→bj, 6→sh (腾讯/东财格式不同大小写)
- 全市场扫描耗时约2分钟(5498只股票, 限流200ms)
