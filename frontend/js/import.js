import { API_BASE, getToken } from './api.js';

/* ═══════════════════════════════════════
   DOM 引用
   ═══════════════════════════════════════ */
const dropZone    = document.getElementById('dropZone');
const fileInput   = document.getElementById('fileInput');
const defaultView = document.querySelector('[data-drop-default]');
const selectedView = document.querySelector('[data-drop-selected]');
const fileNameEl  = document.querySelector('[data-file-name]');
const fileSizeEl  = document.querySelector('[data-file-size]');
const inputTitle  = document.getElementById('inputTitle');
const inputAuthor = document.getElementById('inputAuthor');
const inputDesc   = document.getElementById('inputDesc');
const importBtn   = document.getElementById('importBtn');
const statusBar   = document.getElementById('statusBar');

let selectedFile = null;

/* ═══════════════════════════════════════
   鉴权
   ═══════════════════════════════════════ */
if (!getToken()) {
    window.location.href = 'login.html';
}

/* ═══════════════════════════════════════
   文件选择：点击 + 拖拽
   ═══════════════════════════════════════ */

function formatFileSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
}

function switchToSelected(file) {
    selectedFile = file;
    dropZone.classList.add('has-file');
    defaultView.classList.add('hidden');
    selectedView.classList.remove('hidden');
    fileNameEl.textContent = file.name;
    fileSizeEl.textContent = formatFileSize(file.size);

    // 从文件名自动填书名
    if (!inputTitle.value.trim()) {
        const baseName = file.name.replace(/\.txt$/i, '').trim();
        if (baseName) inputTitle.value = baseName;
    }

    importBtn.disabled = false;
    clearStatus();
}

function switchToDefault() {
    selectedFile = null;
    dropZone.classList.remove('has-file');
    defaultView.classList.remove('hidden');
    selectedView.classList.add('hidden');
    fileInput.value = '';
    importBtn.disabled = true;
    clearStatus();
}

// 点击全区触发文件选择
dropZone.addEventListener('click', (e) => {
    if (e.target.closest('.change-file-btn')) {
        // 重新选择按钮：重置后打开选择
        switchToDefault();
        fileInput.click();
        return;
    }
    if (dropZone.classList.contains('has-file')) return;
    fileInput.click();
});

fileInput.addEventListener('change', () => {
    const file = fileInput.files[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.txt')) {
        showStatus('error', '仅支持 TXT 文件，请重新选择。');
        return;
    }
    switchToSelected(file);
});

// 拖拽
dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.stopPropagation();
    dropZone.classList.add('drag-over');
});

dropZone.addEventListener('dragleave', (e) => {
    e.preventDefault();
    e.stopPropagation();
    dropZone.classList.remove('drag-over');
});

dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    e.stopPropagation();
    dropZone.classList.remove('drag-over');

    const file = e.dataTransfer.files[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.txt')) {
        showStatus('error', '仅支持 TXT 文件，请重新选择。');
        return;
    }

    // 同步到 file input（以便 FormData 能取到）
    const dt = new DataTransfer();
    dt.items.add(file);
    fileInput.files = dt.files;

    switchToSelected(file);
});

// 键盘可访问
dropZone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (dropZone.classList.contains('has-file')) return;
        fileInput.click();
    }
});

/* ═══════════════════════════════════════
   状态栏
   ═══════════════════════════════════════ */
function clearStatus() {
    statusBar.className = 'status-bar';
    statusBar.innerHTML = '';
}

function showStatus(type, message) {
    statusBar.className = 'status-bar visible ' + type;
    statusBar.innerHTML = message;
}

/* ═══════════════════════════════════════
   提交
   ═══════════════════════════════════════ */
importBtn.addEventListener('click', async () => {
    if (!selectedFile) return;

    importBtn.classList.add('loading');
    importBtn.disabled = true;
    showStatus('info', '正在上传并解析章节…');

    const formData = new FormData();
    formData.append('file', selectedFile);
    formData.append('title', inputTitle.value.trim());
    formData.append('author', inputAuthor.value.trim());
    formData.append('description', inputDesc.value.trim());

    try {
        const response = await fetch(`${API_BASE}/api/books/import`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${getToken()}`
            },
            body: formData
        });

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            throw new Error(errorData.error || `上传失败 (${response.status})`);
        }

        const data = await response.json();
        const chapterCount = data.chapter_count || 0;
        showStatus('success',
            `✅ 导入完成！《${data.title || inputTitle.value.trim() || selectedFile.name}》已添加到书架，共 ${chapterCount} 章。<br>
            <a href="book.html?book_id=${data.book_id}" class="underline hover:no-underline">查看章节 →</a>`);

        // 重置表单
        inputTitle.value = '';
        inputAuthor.value = '';
        inputDesc.value = '';
        switchToDefault();
    } catch (error) {
        showStatus('error', `❌ ${error.message}`);
    } finally {
        importBtn.classList.remove('loading');
    }
});
