// API 配置
// 通过 nginx 代理访问，使用相对路径避免 CORS 问题
const API_BASE_URL = '';
const API_CALL_ENDPOINT = `/call`;
const API_DESCRIBE_ENDPOINT = `/describe`;

// DOM 元素
const elements = {
    // 文件上传
    fileInput: document.getElementById('file-input'),
    uploadArea: document.getElementById('upload-area'),
    uploadPlaceholder: document.querySelector('.upload-placeholder'),
    clearIcon: document.getElementById('clear-icon'),
    
    // 按钮
    detectBtn: document.getElementById('detect-btn'),
    
    // 结果
    resultSection: document.getElementById('result-section'),
    loading: document.getElementById('loading'),
    errorMessage: document.getElementById('error-message'),
    resultContent: document.getElementById('result-content'),
    ticketCount: document.getElementById('ticket-count'),
    avgScore: document.getElementById('avg-score'),
    imageGrid: document.getElementById('image-grid'),
    polygonsData: document.getElementById('polygons-data'),
    rawData: document.getElementById('raw-data'),
    
    // 详情标签
    detailTabBtns: document.querySelectorAll('.detail-tab-btn')
};

// 状态管理
let state = {
    currentFile: null, // 保存原始文件对象（用于上传）
    result: null
};

// 初始化
document.addEventListener('DOMContentLoaded', () => {
    initEventListeners();
    checkServerStatus();
    initModal();
    // 初始化结果区域为空状态
    elements.resultSection.classList.add('empty');
    elements.loading.classList.remove('show');
    elements.resultContent.classList.remove('show');
});

// 初始化事件监听器
function initEventListeners() {
    // 文件上传
    elements.uploadArea.addEventListener('click', (e) => {
        // 如果点击的不是清空图标，则触发文件选择
        if (!e.target.closest('.clear-icon')) {
            elements.fileInput.click();
        }
    });
    elements.uploadArea.addEventListener('dragover', handleDragOver);
    elements.uploadArea.addEventListener('dragleave', handleDragLeave);
    elements.uploadArea.addEventListener('drop', handleDrop);
    elements.fileInput.addEventListener('change', handleFileSelect);
    
    // 清空图标
    elements.clearIcon.addEventListener('click', (e) => {
        e.stopPropagation(); // 阻止触发uploadArea的click事件
        handleClear();
    });
    
    // 按钮
    elements.detectBtn.addEventListener('click', handleDetect);
    
    // 详情标签切换
    elements.detailTabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const detailType = btn.dataset.detail;
            switchDetailTab(detailType);
        });
    });
}

// 检查服务器状态
async function checkServerStatus() {
    try {
        const response = await fetch(API_DESCRIBE_ENDPOINT);
        if (response.ok) {
            console.log('服务器连接正常');
        }
    } catch (error) {
        console.warn('无法连接到服务器，请确保服务已启动');
    }
}

// 拖拽处理
function handleDragOver(e) {
    e.preventDefault();
    elements.uploadArea.classList.add('dragover');
}

function handleDragLeave(e) {
    e.preventDefault();
    elements.uploadArea.classList.remove('dragover');
}

function handleDrop(e) {
    e.preventDefault();
    elements.uploadArea.classList.remove('dragover');
    
    const files = e.dataTransfer.files;
    if (files.length > 0) {
        handleFile(files[0]);
    }
}

// 文件选择处理
function handleFileSelect(e) {
    const file = e.target.files[0];
    if (file) {
        handleFile(file);
    }
}

// 处理文件
function handleFile(file) {
    if (!file.type.startsWith('image/')) {
        showError('请选择图片文件');
        return;
    }
    
    // 保存文件对象用于后续上传
    state.currentFile = file;
    
    // 读取文件用于预览
    const reader = new FileReader();
    reader.onload = (e) => {
        const imageData = e.target.result;
        setImage(imageData);
    };
    reader.readAsDataURL(file);
}

// 设置图片
function setImage(imageSource) {
    // 移除现有的图片（如果有）
    const existingImg = elements.uploadArea.querySelector('img');
    if (existingImg) {
        existingImg.remove();
    }
    
    // 创建并显示图片
    const img = document.createElement('img');
    img.src = imageSource;
    img.onload = () => {
        // 隐藏占位符，显示图片和清空图标
        elements.uploadPlaceholder.style.display = 'none';
        elements.uploadArea.appendChild(img);
        elements.uploadArea.classList.add('has-image');
        elements.clearIcon.style.display = 'flex';
        elements.detectBtn.disabled = false;
        hideError();
    };
}

// 开始检测
async function handleDetect() {
    if (!state.currentFile) {
        showError('请先选择或上传图片');
        return;
    }
    
    // 显示加载状态，隐藏空状态
    elements.resultSection.classList.remove('empty');
    elements.errorMessage.classList.remove('show');
    elements.resultContent.classList.remove('show');
    
    // 使用 requestAnimationFrame 确保 DOM 更新后再显示加载状态
    requestAnimationFrame(() => {
        elements.loading.classList.add('show');
    });
    
    elements.detectBtn.disabled = true;
    
    try {
        // 使用 FormData 上传文件
        const formData = new FormData();
        formData.append('file', state.currentFile);
        
        const response = await fetch(API_CALL_ENDPOINT, {
            method: 'POST',
            body: formData
        });
        
        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`服务器错误 (${response.status}): ${errorText}`);
        }
        
        const result = await response.json();
        state.result = result;
        displayResult(result);
        
    } catch (error) {
        console.error('检测失败:', error);
        showError('检测失败：' + error.message);
    } finally {
        elements.loading.classList.remove('show');
        elements.detectBtn.disabled = false;
    }
}

// 角度标签转换函数
function formatAngleLabel(label) {
    const angleMap = {
        0: '0°',
        1: '90°',
        2: '180°',
        3: '270°'
    };
    return angleMap[label] !== undefined ? angleMap[label] : `未知(${label})`;
}

// 复印件/原件转换函数
function formatCopyType(layout) {
    return layout === 1 ? '复印件' : '原件';
}

// 显示结果
function displayResult(result) {
    // 解析结果
    const polygons = result.polygons || [];
    const outputImgs = result.output_imgs || [];
    const scores = result.scores || [];
    const labels = result.labels || [];
    const layouts = result.layout || [];
    
    // 显示检测信息
    const ticketCount = polygons.length;
    elements.ticketCount.textContent = ticketCount;
    
    if (scores.length > 0) {
        const avgScore = (scores.reduce((a, b) => a + b, 0) / scores.length * 100).toFixed(2);
        elements.avgScore.textContent = avgScore + '%';
    } else {
        elements.avgScore.textContent = '-';
    }
    
    // 显示矫正后的图片
    elements.imageGrid.innerHTML = '';
    if (outputImgs.length > 0) {
        outputImgs.forEach((imgData, index) => {
            const layout = index < layouts.length ? layouts[index] : 0;
            const imgItem = createImageItem(imgData, index, scores[index], labels[index], layout);
            elements.imageGrid.appendChild(imgItem);
        });
    } else {
        elements.imageGrid.innerHTML = '<p style="text-align: center; color: #999;">未检测到票证</p>';
    }
    
    // 显示多边形数据
    let polygonsText = '';
    if (polygons.length > 0) {
        polygonsText = polygons.map((poly, index) => {
            // poly 是一个数组，包含 8 个坐标值（4 个点的 x, y 坐标）
            const coords = Array.isArray(poly) ? poly : [];
            const formattedCoords = coords.map(c => {
                const num = typeof c === 'number' ? c : parseFloat(c);
                return isNaN(num) ? c : num.toFixed(2);
            }).join(', ');
            const score = index < scores.length ? (scores[index] * 100).toFixed(2) : 'N/A';
            const label = index < labels.length ? formatAngleLabel(labels[index]) : 'N/A';
            const layout = index < layouts.length ? formatCopyType(layouts[index]) : 'N/A';
            return `票证 ${index + 1}:\n  坐标: [${formattedCoords}]\n  置信度: ${score}%\n  角度: ${label}\n  类型: ${layout}`;
        }).join('\n\n');
    } else {
        polygonsText = '无检测结果';
    }
    elements.polygonsData.textContent = polygonsText;
    
    // 显示原始 JSON
    elements.rawData.textContent = JSON.stringify(result, null, 2);
    
    // 使用 requestAnimationFrame 确保内容更新后再显示，实现平滑过渡
    requestAnimationFrame(() => {
        elements.resultContent.classList.add('show');
    });
}

// 创建图片项
function createImageItem(imgData, index, score, label, layout) {
    const item = document.createElement('div');
    item.className = 'corrected-image-item';
    
    // 处理图片数据（API 返回的是 base64 编码的字符串）
    let imgSrc;
    if (typeof imgData === 'string') {
        // 如果是 base64 字符串
        if (imgData.startsWith('data:')) {
            // 已经是完整的 data URL
            imgSrc = imgData;
        } else {
            // 纯 base64 字符串，添加 data URL 前缀
            imgSrc = `data:image/jpeg;base64,${imgData}`;
        }
    } else {
        // 其他情况，尝试转换为字符串
        imgSrc = '';
        console.warn('无法处理的图片数据格式:', typeof imgData);
    }
    
    const img = document.createElement('img');
    img.alt = `矫正后的票证 ${index + 1}`;
    // 图片加载完成后再显示，避免布局抖动
    img.onload = () => {
        img.classList.add('loaded');
    };
    img.src = imgSrc;
    
    const info = document.createElement('div');
    info.className = 'image-info';
    const angleText = formatAngleLabel(label);
    const copyType = formatCopyType(layout);
    info.textContent = `置信度: ${(score * 100).toFixed(2)}% | 角度: ${angleText} | ${copyType}`;
    
    const downloadBtn = document.createElement('button');
    downloadBtn.className = 'download-btn';
    downloadBtn.textContent = '下载图片';
    downloadBtn.onclick = () => downloadImage(imgSrc, `ticket_${index + 1}.jpg`);
    
    item.appendChild(img);
    item.appendChild(info);
    item.appendChild(downloadBtn);
    
    return item;
}

// 下载图片
function downloadImage(dataUrl, filename) {
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

// 切换详情标签
function switchDetailTab(detailType) {
    elements.detailTabBtns.forEach(btn => {
        if (btn.dataset.detail === detailType) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });
    
    document.querySelectorAll('.detail-tab-content').forEach(content => {
        content.classList.remove('active');
    });
    
    if (detailType === 'polygons') {
        elements.polygonsData.classList.add('active');
    } else {
        elements.rawData.classList.add('active');
    }
}

// 清空
function handleClear() {
    state.currentFile = null;
    state.result = null;
    
    // 移除图片，恢复占位符
    const img = elements.uploadArea.querySelector('img');
    if (img) {
        img.remove();
    }
    elements.uploadPlaceholder.style.display = 'block';
    elements.uploadArea.classList.remove('has-image');
    elements.clearIcon.style.display = 'none';
    
    // 恢复结果区域为空状态
    elements.resultSection.classList.add('empty');
    elements.loading.classList.remove('show');
    elements.resultContent.classList.remove('show');
    elements.fileInput.value = '';
    elements.detectBtn.disabled = true;
    hideError();
}

// 显示错误
function showError(message) {
    elements.errorMessage.textContent = message;
    elements.resultSection.classList.remove('empty');
    elements.loading.classList.remove('show');
    elements.resultContent.classList.remove('show');
    
    // 使用 requestAnimationFrame 确保 DOM 更新后再显示错误
    requestAnimationFrame(() => {
        elements.errorMessage.classList.add('show');
    });
}

// 隐藏错误
function hideError() {
    elements.errorMessage.classList.remove('show');
}

// 初始化模态框
function initModal() {
    const modal = document.getElementById('algorithm-modal');
    const link = document.getElementById('algorithm-info-link');
    const closeBtn = document.getElementById('modal-close');
    
    if (link) {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            if (modal) {
                modal.classList.add('show');
            }
        });
    }
    
    if (closeBtn) {
        closeBtn.addEventListener('click', () => {
            if (modal) {
                modal.classList.remove('show');
            }
        });
    }
    
    // 点击模态框外部关闭
    if (modal) {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                modal.classList.remove('show');
            }
        });
    }
    
    // ESC键关闭模态框
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && modal && modal.classList.contains('show')) {
            modal.classList.remove('show');
        }
    });
}

