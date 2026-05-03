# NL2SQL · 智能数据分析助理

自然语言提问 → 后端 **LangChain SQL Agent** 生成只读 SQL → 查询 SQLite → **SSE** 流式返回思考 / SQL / 文本 / 表格 / **ECharts** 图表配置，并持久化会话。

## 技术栈

| 层级 | 选型 |
|------|------|
| 前端 | React 19、Vite 8、TypeScript、Tailwind CSS 4、Zustand、ECharts、react-markdown |
| 后端 | FastAPI、SQLAlchemy（异步）、LangChain、豆包（方舟推理接入点） |
| 数据 | SQLite（业务库 + 会话库），电商示例数据可 seed |

## 环境要求

- Node.js 20+
- Python 3.11+（推荐）
- 可选：火山方舟 **DOUBAO / ARK** API Key 与推理接入点 ID（无 Key 时部分能力会返回明确错误提示）

## 快速启动

### 1. 后端

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
pip install -r requirements.txt
# 复制并编辑 .env（数据库路径、豆包 Key、接入点等）
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

健康检查：<http://localhost:8000/api/health>

### 2. 前端

```bash
cd frontend
npm install
npm run dev
```

开发服默认 <http://localhost:5173>，`/api` 由 Vite 代理到 `http://localhost:8000`。

生产构建：`npm run build`，产物在 `frontend/dist`。

## 目录结构（摘要）

```text
nl2sql-app/
├── backend/app/          # FastAPI 应用：api/、agent/、services/、db/、schemas/
├── frontend/src/
│   ├── components/       # Layout、Chat、Sidebar、Visualization、System（ErrorBoundary / Toaster）
│   ├── hooks/            # useChat、useSSE、useIsNarrowScreen
│   ├── services/api.ts   # REST + streamChat（含首次连接重试、未完成流检测）
│   └── stores/           # conversation、chat、chart、toast
└── README.md
```

## 前端说明（Phase 5）

- **全局**：`ErrorBoundary`、`Toaster`（接口/流式错误提示）、**Ctrl+N（⌘N）** 新建对话（输入框内不触发）。
- **窄屏（&lt;768px）**：左右栏改为**抽屉**，顶栏进入会话列表 / 图表。
- **消息列表**：条数较多时启用 **虚拟滚动**；流式完成后继续滚到底部吸附。
- **图表**：ECharts `theme="dark"` + 已有 `lazyUpdate`；历史条目靠 **IntersectionObserver** 延迟展示文案。
- **SQL**：代码块旁 **一键复制**。

## 许可与贡献

私有/学习项目可按仓库约定使用；对接生产环境前请自行补全鉴权、配额与审计。
