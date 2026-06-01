import { apiFetch, getToken } from './api.js';

const statusEl = document.querySelector('[data-status]');
const titleEl = document.querySelector('[data-title]');
const authorEl = document.querySelector('[data-author-text]');
const countEl = document.querySelector('[data-chapter-count-text]');
const listEl = document.querySelector('[data-chapter-list]');
const emptyEl = document.querySelector('[data-empty]');
const searchInput = document.getElementById('chapter-search');
const searchCountEl = document.getElementById('search-count');

const settingsBtn = document.getElementById('book-settings-btn');
const settingsModal = document.getElementById('book-settings-modal');
const settingsBackdrop = document.getElementById('book-settings-backdrop');
const settingsCloseBtn = document.getElementById('book-settings-close');
const settingsCancelBtn = document.getElementById('book-settings-cancel');
const settingsSaveBtn = document.getElementById('book-settings-save');
const settingsRemoveBtn = document.getElementById('book-remove-btn');
const settingsErrorEl = document.getElementById('book-settings-error');

const editTitleInput = document.getElementById('book-edit-title');
const editAuthorInput = document.getElementById('book-edit-author');
const editDescriptionInput = document.getElementById('book-edit-description');

if (!getToken()) {
    window.location.href = 'login.html';
}

const params = new URLSearchParams(window.location.search);
const bookId = params.get('id');
let chapters = [];
let currentBook = null;

function showSettingsError(message) {
    if (!settingsErrorEl) return;
    settingsErrorEl.textContent = message;
    settingsErrorEl.classList.toggle('hidden', !message);
}

function openSettingsModal() {
    if (!settingsModal || !currentBook) return;
    showSettingsError('');
    editTitleInput.value = currentBook.title || '';
    editAuthorInput.value = currentBook.author || '';
    editDescriptionInput.value = currentBook.description || '';
    settingsModal.classList.remove('hidden');
    settingsModal.setAttribute('aria-hidden', 'false');
    editTitleInput.focus();
}

function closeSettingsModal() {
    if (!settingsModal) return;
    settingsModal.classList.add('hidden');
    settingsModal.setAttribute('aria-hidden', 'true');
}

async function saveBookSettings() {
    if (!currentBook) return;
    const title = editTitleInput.value.trim();
    const author = editAuthorInput.value.trim();
    const description = editDescriptionInput.value.trim();

    if (!title) {
        showSettingsError('书名不能为空');
        return;
    }

    settingsSaveBtn.disabled = true;
    settingsSaveBtn.classList.add('opacity-70', 'cursor-not-allowed');
    try {
        const response = await apiFetch(`/api/books/${bookId}`, {
            method: 'PUT',
            body: JSON.stringify({ title, author, description })
        });

        currentBook = response.data;

        // 更新头部信息
        titleEl.textContent = currentBook.title;
        document.title = `${currentBook.title} - 电子书馆`;
        authorEl.textContent = currentBook.author || '未知作者';

        closeSettingsModal();
    } catch (error) {
        showSettingsError(error.message);
    } finally {
        settingsSaveBtn.disabled = false;
        settingsSaveBtn.classList.remove('opacity-70', 'cursor-not-allowed');
    }
}

async function removeFromShelf() {
    if (!currentBook) return;
    const ok = window.confirm('确定将该书从书架移除吗？这会删除书籍与章节内容。');
    if (!ok) return;

    settingsRemoveBtn.disabled = true;
    settingsRemoveBtn.classList.add('opacity-70', 'cursor-not-allowed');
    try {
        await apiFetch(`/api/books/${bookId}`, { method: 'DELETE' });
        window.location.href = 'index.html';
    } catch (error) {
        showSettingsError(error.message);
    } finally {
        settingsRemoveBtn.disabled = false;
        settingsRemoveBtn.classList.remove('opacity-70', 'cursor-not-allowed');
    }
}

if (settingsBtn) {
    settingsBtn.addEventListener('click', openSettingsModal);
}
if (settingsBackdrop) {
    settingsBackdrop.addEventListener('click', closeSettingsModal);
}
if (settingsCloseBtn) {
    settingsCloseBtn.addEventListener('click', closeSettingsModal);
}
if (settingsCancelBtn) {
    settingsCancelBtn.addEventListener('click', closeSettingsModal);
}
if (settingsSaveBtn) {
    settingsSaveBtn.addEventListener('click', saveBookSettings);
}
if (settingsRemoveBtn) {
    settingsRemoveBtn.addEventListener('click', removeFromShelf);
}

window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && settingsModal && !settingsModal.classList.contains('hidden')) {
        closeSettingsModal();
    }
});

/* ── 渲染单条章节行 ── */
function renderChapterRow(chapter, index) {
    const row = document.createElement('div');
    row.className = 'chapter-row';
    row.dataset.chapterId = chapter.id;

    row.innerHTML = `
        <span class="chapter-badge">${index + 1}</span>
        <span class="chapter-title-text">${escapeHtml(chapter.title)}</span>
        <span class="chapter-meta">${formatWordCount(chapter.word_count)}</span>
        <svg class="chapter-arrow w-4 h-4 flex-shrink-0" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/>
        </svg>
    `;

    row.addEventListener('click', () => {
        window.location.href = `reader.html?bookId=${bookId}&chapterId=${chapter.id}`;
    });

    return row;
}

function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

function formatWordCount(count) {
    const n = parseInt(count, 10);
    if (!n) return '';
    if (n >= 10000) return (n / 10000).toFixed(1).replace(/\.0$/, '') + '万字';
    return n.toLocaleString() + ' 字';
}

/* ── 渲染全部章节列表 ── */
function renderChapterList(filterText) {
    listEl.innerHTML = '';
    let matchCount = 0;

    chapters.forEach((chapter, index) => {
        // 搜索过滤
        if (filterText && !chapter.title.toLowerCase().includes(filterText.toLowerCase())) {
            return;
        }
        matchCount++;

        if (matchCount > 1) {
            const divider = document.createElement('div');
            divider.className = 'chapter-divider';
            listEl.appendChild(divider);
        }

        const row = renderChapterRow(chapter, index);
        listEl.appendChild(row);
    });

    // 搜索计数
    if (filterText) {
        searchCountEl.classList.remove('hidden');
        if (matchCount === 0) {
            searchCountEl.textContent = '无结果';
        } else {
            searchCountEl.textContent = `找到 ${matchCount} 章`;
        }
    } else {
        searchCountEl.classList.add('hidden');
    }

    // 空状态
    emptyEl.classList.toggle('hidden', matchCount > 0);
}

/* ── 搜索 ── */
let searchTimer = null;
searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
        renderChapterList(searchInput.value.trim());
    }, 200);
});

async function loadBook() {
    statusEl.innerHTML = `
        <div class="inline-flex items-center gap-2 text-muted dark:text-[#b9a998] text-sm">
            <svg class="animate-spin w-4 h-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
            </svg>
            正在加载...
        </div>
    `;

    try {
        const bookResponse = await apiFetch(`/api/books/${bookId}`);
        const chaptersResponse = await apiFetch(`/api/books/${bookId}/chapters`);

        const book = bookResponse.data;
        chapters = chaptersResponse.data || [];
        currentBook = book;

        // 更新头部信息
        titleEl.textContent = book.title;
        document.title = `${book.title} - 电子书馆`;
        authorEl.textContent = book.author || '未知作者';
        countEl.textContent = `${book.total_chapters || chapters.length} 章`;

        // 渲染列表
        renderChapterList('');

        // 隐藏加载状态
        statusEl.innerHTML = '';
    } catch (error) {
        statusEl.innerHTML = `
            <div class="text-sm text-red-500">
                ⚠ ${escapeHtml(error.message)}
            </div>
        `;
    }
}

loadBook();
