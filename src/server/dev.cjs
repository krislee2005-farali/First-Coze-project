/**
 * 开发服务器启动脚本
 * 同时启动 API 服务器和 Vite 前端开发服务器
 */

const { spawn } = require('child_process');
const path = require('path');

const PORT = process.env.DEPLOY_RUN_PORT || 5000;
const API_PORT = 5001;

let processes = [];

function cleanup() {
  processes.forEach(p => {
    try { p.kill('SIGTERM'); } catch {}
  });
  process.exit(0);
}

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);
process.on('exit', cleanup);

// 1. 启动 API 服务器
console.log(`[dev] 启动 API 服务器 (端口 ${API_PORT})...`);
const apiServer = spawn('node', [path.join(__dirname, 'apiServer.cjs')], {
  env: { ...process.env, PORT: API_PORT },
  stdio: ['pipe', 'pipe', 'pipe']
});

apiServer.stdout.on('data', (data) => {
  const lines = data.toString().split('\n').filter(Boolean);
  lines.forEach(line => console.log(`[api] ${line}`));
});

apiServer.stderr.on('data', (data) => {
  const lines = data.toString().split('\n').filter(Boolean);
  lines.forEach(line => console.log(`[api:err] ${line}`));
});

apiServer.on('error', (err) => {
  console.error(`[api] 启动失败: ${err.message}`);
});

processes.push(apiServer);

// 2. 启动 Vite 前端开发服务器
console.log(`[dev] 启动 Vite 前端 (端口 ${PORT})...`);
const vite = spawn('npx', ['vite', '--port', PORT, '--host'], {
  stdio: ['pipe', 'pipe', 'pipe']
});

vite.stdout.on('data', (data) => {
  const lines = data.toString().split('\n').filter(Boolean);
  lines.forEach(line => console.log(`[vite] ${line}`));
});

vite.stderr.on('data', (data) => {
  const lines = data.toString().split('\n').filter(Boolean);
  lines.forEach(line => console.log(`[vite:err] ${line}`));
});

vite.on('error', (err) => {
  console.error(`[vite] 启动失败: ${err.message}`);
});

processes.push(vite);

console.log(`[dev] 所有服务启动中...`);
