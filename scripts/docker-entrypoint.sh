#!/bin/sh
set -e

echo "[zhiceyun] 正在检查数据库迁移与初始化..."
node scripts/bootstrap-db.mjs

echo "[zhiceyun] 启动 Next.js 服务..."
exec node server.js
