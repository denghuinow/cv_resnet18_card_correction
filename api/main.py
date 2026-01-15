"""
票证检测矫正 API 服务
提供静态文件服务、图片上传处理和 ModelScope API 代理
"""
import os
import uuid
import shutil
from pathlib import Path
from typing import Optional

import httpx
from fastapi import FastAPI, File, UploadFile, Form, Request, HTTPException
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware

# 配置
UPLOAD_DIR = Path("/tmp/uploads")
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
MODELSCOPE_SERVER_URL = os.getenv("MODELSCOPE_SERVER_URL", "http://server:8000")
SERVICE_BASE_URL = os.getenv("SERVICE_BASE_URL", "http://api:8001")

app = FastAPI(
    title="票证检测矫正 API",
    description="提供图片上传和 ModelScope API 代理服务",
    version="1.0.0"
)

# 配置 CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# API 路由（必须在静态文件路由之前定义）

@app.post("/call")
async def call_modelscope(
    request: Request,
    file: Optional[UploadFile] = File(None),
    url: Optional[str] = Form(None),
    input: Optional[str] = None  # 支持 JSON 格式的 input 字段
):
    """
    代理 ModelScope 的 /call 接口
    
    支持两种方式：
    1. multipart/form-data: 上传文件或提供 URL
    2. application/json: 直接提供 input 字段（URL 或 base64）
    """
    try:
        # 检查请求内容类型
        content_type = request.headers.get("content-type", "")
        
        # 如果是 JSON 请求，直接转发
        if "application/json" in content_type:
            body = await request.json()
            input_value = body.get("input")
            
            if not input_value:
                raise HTTPException(status_code=400, detail="Missing 'input' field in request body")
            
            # 如果是 URL，直接使用；如果是 base64，也直接转发（让 ModelScope 处理）
            async with httpx.AsyncClient(timeout=60.0) as client:
                response = await client.post(
                    f"{MODELSCOPE_SERVER_URL}/call",
                    json={"input": input_value},
                    headers={"Content-Type": "application/json"}
                )
                response.raise_for_status()
                return response.json()
        
        # 如果是 multipart/form-data
        image_url = None
        
        if file:
            # 处理文件上传
            if not file.content_type or not file.content_type.startswith("image/"):
                raise HTTPException(status_code=400, detail="File must be an image")
            
            # 生成唯一文件名
            file_ext = Path(file.filename).suffix if file.filename else ".jpg"
            unique_filename = f"{uuid.uuid4()}{file_ext}"
            file_path = UPLOAD_DIR / unique_filename
            
            # 保存文件
            with open(file_path, "wb") as f:
                shutil.copyfileobj(file.file, f)
            
            # 生成可访问的 URL
            image_url = f"{SERVICE_BASE_URL}/files/{unique_filename}"
        
        elif url:
            # 使用提供的 URL
            image_url = url.strip()
        
        elif input:
            # 从 Form 数据中获取 input
            image_url = input.strip()
        
        if not image_url:
            raise HTTPException(
                status_code=400,
                detail="Please provide either a file upload, URL, or input field"
            )
        
        # 调用 ModelScope API
        async with httpx.AsyncClient(timeout=60.0) as client:
            response = await client.post(
                f"{MODELSCOPE_SERVER_URL}/call",
                json={"input": image_url},
                headers={"Content-Type": "application/json"}
            )
            response.raise_for_status()
            return response.json()
    
    except httpx.HTTPStatusError as e:
        error_text = e.response.text if hasattr(e.response, 'text') else str(e)
        raise HTTPException(
            status_code=e.response.status_code,
            detail=f"ModelScope API error: {error_text}"
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Internal server error: {str(e)}")


@app.get("/files/{filename}")
async def get_file(filename: str):
    """
    提供上传的图片文件访问（供 ModelScope 服务器访问）
    """
    file_path = UPLOAD_DIR / filename
    
    # 安全检查：确保文件在 UPLOAD_DIR 内
    try:
        file_path.resolve().relative_to(UPLOAD_DIR.resolve())
    except ValueError:
        raise HTTPException(status_code=403, detail="Access denied")
    
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="File not found")
    
    return FileResponse(
        str(file_path),
        media_type="image/jpeg"  # 可以根据文件扩展名判断
    )


@app.get("/describe")
async def describe():
    """
    代理 ModelScope 的 /describe 接口
    """
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.get(f"{MODELSCOPE_SERVER_URL}/describe")
            response.raise_for_status()
            return response.json()
    except httpx.HTTPStatusError as e:
        error_text = e.response.text if hasattr(e.response, 'text') else str(e)
        raise HTTPException(
            status_code=e.response.status_code,
            detail=f"ModelScope API error: {error_text}"
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Internal server error: {str(e)}")


@app.get("/health")
async def health():
    """健康检查接口"""
    return {"status": "ok", "service": "card_correction_api"}


# 静态文件服务（放在最后，避免与 API 路由冲突）
web_dir = Path("/app/web")
if web_dir.exists():
    # 根路径返回 index.html
    @app.get("/")
    async def read_root():
        index_path = web_dir / "index.html"
        if index_path.exists():
            return FileResponse(str(index_path))
        return {"message": "Web interface not found"}
    
    # 提供静态文件访问（如 style.css, app.js 等）
    # 注意：这个路由必须放在所有 API 路由之后
    @app.get("/{filename:path}")
    async def get_static_file(filename: str):
        """提供静态文件访问"""
        # 排除 API 路径
        api_paths = ["call", "describe", "docs", "openapi.json", "health", "files"]
        if filename.split("/")[0] in api_paths:
            raise HTTPException(status_code=404, detail="Not found")
        
        file_path = web_dir / filename
        if file_path.exists() and file_path.is_file():
            # 根据文件扩展名设置媒体类型
            media_type = None
            if filename.endswith(".css"):
                media_type = "text/css"
            elif filename.endswith(".js"):
                media_type = "application/javascript"
            elif filename.endswith(".html"):
                media_type = "text/html"
            elif filename.endswith(".jpg") or filename.endswith(".jpeg"):
                media_type = "image/jpeg"
            elif filename.endswith(".png"):
                media_type = "image/png"
            
            return FileResponse(str(file_path), media_type=media_type)
        
        raise HTTPException(status_code=404, detail="File not found")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8001)

