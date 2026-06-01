import { apiFetch, getToken } from './api.js';
import { startHistorySync } from './history.js';

/* ═══════════════════════════════════════
   DOM 引用
   ═══════════════════════════════════════ */
const grid        = document.querySelector('[data-book-grid]');
const statusEl    = document.querySelector('[data-status]');
const emptyEl     = document.querySelector('[data-empty-shelf]');
const noResultEl  = document.querySelector('[data-no-result]');
const searchInput = document.getElementById('shelf-search');
const searchCount = document.getElementById('search-result-count');
const bookCountEl = document.querySelector('[data-book-count]');

let allBooks = [];

/* ═══════════════════════════════════════
   鉴权
   ═══════════════════════════════════════ */
if (!getToken()) {
    window.location.href = 'login.html';
}

/* ═══════════════════════════════════════
   转义
   ═══════════════════════════════════════ */
function esc(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/* ═══════════════════════════════════════
   格式化日期：年月日
   ═══════════════════════════════════════ */
function formatDate(dateStr) {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    const y = d.getFullYear();
    const m = d.getMonth() + 1;
    const day = d.getDate();
    return `${y}年${m}月${day}日`;
}

/* ═══════════════════════════════════════
   渲染书卡
   ═══════════════════════════════════════ */
function renderBookCard(book) {
    const desc = book.description || '';

    return `
    <div class="book-card" data-book-id="${book.id}" tabindex="0" role="link" aria-label="打开《${esc(book.title)}》">
        <div class="book-title" title="${esc(book.title)}">${esc(book.title)}</div>
        <div class="book-meta-row">
            <span>${esc(book.author) || '未知作者'}</span>
            <span class="dot"></span>
            <span>${book.total_chapters || 0} 章</span>
        </div>
        ${desc ? `<div class="book-desc">${esc(desc)}</div>` : ''}
        <div class="book-footer">
            <span class="book-date">${formatDate(book.created_at)}</span>
            <a class="card-btn secondary" href="book.html?id=${book.id}" data-stop>详情</a>
            <a class="card-btn primary" href="reader.html?bookId=${book.id}" data-stop>阅读</a>
        </div>
    </div>`;
}

/* ═══════════════════════════════════════
   渲染书架
   ═══════════════════════════════════════ */
function renderShelf(books) {
    grid.innerHTML = '';

    if (books.length === 0) {
        emptyEl.classList.add('visible');
        noResultEl.classList.add('hidden');
        grid.classList.add('hidden');
        statusEl.style.display = 'none';
    } else {
        emptyEl.classList.remove('visible');
        noResultEl.classList.add('hidden');
        grid.classList.remove('hidden');
        grid.innerHTML = books.map(renderBookCard).join('');
    }

    bookCountEl.textContent = books.length;

    grid.querySelectorAll('.book-card').forEach(card => {
        card.addEventListener('click', (e) => {
            // 按钮自带链接，不触发整卡跳转
            if (e.target.closest('[data-stop]')) return;
            const bookId = card.dataset.bookId;
            if (bookId) {
                window.location.href = `reader.html?bookId=${bookId}`;
            }
        });
        card.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                card.click();
            }
        });
    });
}

/* ═══════════════════════════════════════
   搜索过滤
   ═══════════════════════════════════════ */
let searchTimer = null;

function filterBooks(query) {
    const q = query.trim().toLowerCase();

    if (!q) {
        searchCount.classList.add('hidden');
        noResultEl.classList.add('hidden');
        grid.classList.remove('hidden');
        emptyEl.classList.remove('visible');
        renderShelf(allBooks);
        return;
    }

    const filtered = allBooks.filter(b =>
        b.title.toLowerCase().includes(q) ||
        (b.author && b.author.toLowerCase().includes(q))
    );

    searchCount.textContent = `${filtered.length} 本`;
    searchCount.classList.remove('hidden');

    if (filtered.length === 0) {
        grid.classList.add('hidden');
        emptyEl.classList.remove('visible');
        noResultEl.classList.remove('hidden');
    } else {
        grid.classList.remove('hidden');
        emptyEl.classList.remove('visible');
        noResultEl.classList.add('hidden');
        renderShelf(filtered);
    }
}

searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
        filterBooks(searchInput.value);
    }, 200);
});

/* ═══════════════════════════════════════
   加载书籍
   ═══════════════════════════════════════ */
async function loadBooks() {
    try {
        const response = await apiFetch('/api/books');
        const books = response.data || [];
        allBooks = books;

        statusEl.style.display = 'none';

        if (books.length === 0) {
            bookCountEl.textContent = '0';
            emptyEl.classList.add('visible');
            grid.classList.add('hidden');
            searchInput.style.display = 'none';
            return;
        }

        renderShelf(books);
    } catch (error) {
        statusEl.textContent = '加载失败：' + error.message;
        statusEl.style.display = 'block';
    }
}

/* ═══════════════════════════════════════
   启动
   ═══════════════════════════════════════ */
startHistorySync();
loadBooks();
