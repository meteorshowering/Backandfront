# MultiSubspace Data（Back & Front）

本仓库包含一个**RAG 可视化/交互分析工具**的前后端：

- **后端**：`ToRAGLENSBack/`，FastAPI + WebSocket（RAG 工作流、实验数据读写、静态资源挂载等）
- **前端**：`mapfront/`，Vue 3 + Vue CLI（交互界面、图表与报告面板等）

---

## 目录结构

- `ToRAGLENSBack/`：后端服务（默认 `127.0.0.1:8000`）
- `mapfront/`：前端工程（开发模式默认 `localhost:8080`）

---

## 环境要求

- **Node.js + npm**（用于启动前端）
- **Python 3.10+（建议 3.11/3.12）**（用于启动后端）

后端 Python 依赖见：`ToRAGLENSBack/requirements.txt`

---

## 启动（开发环境）

### 1) 启动后端（FastAPI）

在项目根目录执行：

```powershell
cd ToRAGLENSBack
python -m pip install -r requirements.txt
python server.py
```

启动后默认地址：

- HTTP：`http://127.0.0.1:8000`
- WebSocket：`ws://127.0.0.1:8000/ws/rag-tree`

> 说明：后端启动入口在 `ToRAGLENSBack/server.py`，其中包含静态目录挂载（如 `paper_md/`、`md-llmvis/images/`、`experiment_data/`）与 API/WebSocket 路由。

---

### 2) 启动前端（Vue CLI）

新开一个终端，在项目根目录执行：

```powershell
cd mapfront
npm install
npm run serve
```

启动成功后，终端会打印访问地址（通常是）：

- `http://localhost:8080/`

---

## 常见问题

### 后端端口被占用怎么办？

默认端口写在 `ToRAGLENSBack/server.py` 的启动处（`uvicorn.run(..., port=8000)`）。你可以改端口后重启服务。

### 前端启动后访问不到后端？

请先确认：

- 后端已在 `127.0.0.1:8000` 启动成功
- 浏览器/控制台没有被拦截（例如公司代理、浏览器安全策略等）

如果需要检查前端如何代理/请求后端，可从 `mapfront/src/` 中搜索 `axios` 或 `/api`、`/ws` 相关配置与调用点。

