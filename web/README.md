# 票证检测矫正 Web 测试页面

这是一个用于测试 ModelScope 票证检测矫正服务的 Web 界面。

## 功能特性

- 📤 **图片上传**：支持拖拽或点击上传本地图片文件
- 🔗 **URL 输入**：支持通过图片 URL 加载图片
- 👁️ **实时预览**：上传后立即显示原始图片预览
- 🔍 **智能检测**：调用 ModelScope API 进行票证检测和矫正
- 📊 **结果展示**：显示检测到的票证数量、置信度等信息
- 🖼️ **矫正图片**：展示矫正后的票证图片
- 💾 **图片下载**：支持下载矫正后的图片
- 📋 **详细信息**：查看多边形坐标和原始 JSON 数据

## 使用方法

### 1. 启动 ModelScope 服务

首先，确保 ModelScope 服务正在运行：

```bash
./docker_run.sh
```

服务将在 `http://localhost:8502` 上运行。

### 2. 打开 Web 页面

在浏览器中打开 `web/index.html` 文件。

**注意**：由于浏览器的 CORS 策略，直接打开 HTML 文件可能会遇到跨域问题。建议使用以下方式之一：

#### 方式一：使用 Python 简单 HTTP 服务器

```bash
cd web
python3 -m http.server 8080
```

然后在浏览器中访问：`http://localhost:8080`

#### 方式二：使用 Node.js http-server

```bash
# 安装 http-server（如果未安装）
npm install -g http-server

# 启动服务器
cd web
http-server -p 8080
```

然后在浏览器中访问：`http://localhost:8080`

### 3. 使用界面

1. **选择输入方式**：
   - 点击"上传图片"标签，然后拖拽或点击上传本地图片
   - 或点击"图片 URL"标签，输入图片 URL 地址

2. **开始检测**：
   - 图片加载成功后，"开始检测"按钮将变为可用
   - 点击"开始检测"按钮进行票证检测

3. **查看结果**：
   - 检测完成后，将显示检测到的票证数量、置信度等信息
   - 矫正后的图片将显示在结果区域
   - 可以点击"下载图片"按钮下载矫正后的图片
   - 在"详细信息"区域可以查看多边形坐标和原始 JSON 数据

4. **清空重置**：
   - 点击"清空"按钮可以重置所有内容

## 文件结构

```
web/
├── index.html      # 主页面
├── style.css       # 样式文件
├── app.js          # JavaScript 逻辑
└── README.md       # 说明文档
```

## API 说明

Web 页面调用以下 API 端点：

- **GET** `/describe` - 获取模型信息（用于检查服务状态）
- **POST** `/call` - 执行票证检测矫正

### 请求格式

```json
{
  "input": "图片URL或base64编码的图片"
}
```

### 响应格式

```json
{
  "polygons": [[x1, y1, x2, y2, x3, y3, x4, y4], ...],
  "output_imgs": ["base64编码的图片1", "base64编码的图片2", ...],
  "scores": [0.95, 0.87, ...],
  "labels": [0, 1, ...],
  "layout": [...]
}
```

## 浏览器兼容性

- Chrome/Edge (推荐)
- Firefox
- Safari

## 注意事项

1. 确保 ModelScope 服务已启动并运行在 `localhost:8502`
2. 如果遇到 CORS 错误，请使用 HTTP 服务器而不是直接打开 HTML 文件
3. 图片文件大小建议不超过 10MB
4. 支持的图片格式：JPG、PNG、GIF 等常见格式

## 故障排除

### 问题：无法连接到服务器

**解决方案**：
- 检查 ModelScope 服务是否正在运行：`docker ps`
- 检查服务日志：`docker logs modelscope_server`
- 确认端口 8502 未被占用

### 问题：CORS 错误

**解决方案**：
- 使用 HTTP 服务器而不是直接打开 HTML 文件
- 参考上面的"打开 Web 页面"部分

### 问题：图片无法显示

**解决方案**：
- 检查图片 URL 是否可访问
- 确认图片格式是否支持
- 查看浏览器控制台的错误信息


