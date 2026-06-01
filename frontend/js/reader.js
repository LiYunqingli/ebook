import { apiFetch, getToken } from './api.js';
import { saveProgress, getProgress, startHistorySync, mergeServerHistory } from './history.js';

const titleEls = document.querySelectorAll('[data-title]');
const contentEl = document.querySelector('[data-content]');
const statusEl = document.querySelector('[data-status]');
const prevBtns = document.querySelectorAll('[data-prev]');
const nextBtns = document.querySelectorAll('[data-next]');
// ⚠️ 必须用 button[data-theme]，避免匹配到 body[data-theme] 导致全页触发
const themeBtns = document.querySelectorAll('button[data-theme]');
const fontPlusBtns = document.querySelectorAll('[data-font-plus]');
const fontMinusBtns = document.querySelectorAll('[data-font-minus]');
const readerArticle = document.querySelector('[data-article]');
const modeButtons = document.querySelectorAll('[data-mode]');
const pageView = document.querySelector('[data-page-view]');
const readerShell = document.querySelector('.reader-shell');
const backLink = document.querySelector('[data-back]');
const catalogLink = document.querySelector('[data-catalog]');
// 支持桌面侧边栏 + 手机抽屉两个章节列表
const chapterListEls = document.querySelectorAll('[data-chapter-list]');
const chapterListEl = chapterListEls[0] || null;
const sidebarMetaEls = document.querySelectorAll('[data-sidebar-meta]');
const sidebarMetaEl = sidebarMetaEls[0] || null;

if (!getToken()) {
    window.location.href = 'login.html';
}

const params = new URLSearchParams(window.location.search);
const bookId = params.get('bookId');
let chapterId = params.get('chapterId');
let chapters = [];
let fontSize = 20;
let pages = [];
let currentPageIndex = 0;
let readingMode = localStorage.getItem('readingMode') || 'scroll';
let chapterTextCache = '';
let isMobileView = window.matchMedia('(max-width: 720px)').matches;
let tapStartX = 0;
let tapStartY = 0;
let lastTouchTime = 0;

/* ── 翻页模式：叠纸拖拽翻页 ── */
let sheetFront = null;
let sheetBack = null;
let isPageDragging = false;
let pageDragStartX = 0;
let pageDragCurrentX = 0;
let backSheetTargetIdx = -1;
const PAGE_FLIP_THRESHOLD_RATIO = 0.15;
const PAGE_EDGE_ZONE = 10;

/* ── 滚动模式自动拼接下一章 ── */
let appendedChapterIds = new Set();          // 已拼入的章节 ID
const SCROLL_APPEND_THRESHOLD = 400;         // 距底部多少像素时触发预加载
let scrollChapterObserver = null;            // IntersectionObserver
let scrollChainBaseChapterId = null;         // 拼接链的起始章节（用于 handleScroll 定位当前章）

let allChapters = [];              // 搜索过滤用的完整章节列表
let catalogSearchTimer = null;

/**
 * 根据关键词过滤章节列表（按标题匹配）
 * @param {string} keyword
 * @returns {Array}
 */
function filterChapters(keyword) {
    if (!keyword || !keyword.trim()) return allChapters;
    const kw = keyword.trim().toLowerCase();
    return allChapters.filter(ch => (ch.title || '').toLowerCase().includes(kw));
}

/**
 * 绑定目录搜索框事件（手机抽屉 + 桌面侧边栏）
 */
function initCatalogSearch() {
    const mobileInput = document.getElementById('catalog-search');
    const desktopInput = document.getElementById('catalog-search-desktop');

    function onInput(e) {
        const kw = e.target.value;
        // 同步两个搜索框的值
        if (mobileInput) mobileInput.value = kw;
        if (desktopInput) desktopInput.value = kw;
        // 防抖 200ms
        clearTimeout(catalogSearchTimer);
        catalogSearchTimer = setTimeout(() => {
            const result = filterChapters(kw);
            renderChapterList(result);
        }, 200);
    }

    if (mobileInput) mobileInput.addEventListener('input', onInput);
    if (desktopInput) desktopInput.addEventListener('input', onInput);
}

if (backLink) {
    backLink.href = bookId ? `book.html?id=${bookId}` : 'index.html';
}

if (catalogLink) {
    catalogLink.href = bookId ? `book.html?id=${bookId}` : 'index.html';
}

/**
 * 初始化主题：读取 bgTheme 并委托给 window.setBgTheme（定义在 reader.html 内联脚本中）
 * 这样 article 内联样式 和 body[data-theme] 两套状态能保持一致
 */
function setTheme() {
    const saved = localStorage.getItem('bgTheme') || 'light';
    if (window.setBgTheme) {
        window.setBgTheme(saved);
    } else {
        // 降级兼容：至少更新 body data-theme
        const isDark = saved === 'dark' || saved === 'gray';
        document.body.dataset.theme = isDark ? 'dark' : 'light';
    }
}

/**
 * 主题按钮点击：在深色（dark/gray）和上次亮色主题之间切换
 * 不直接操作 localStorage('theme')，统一由 setBgTheme 管理
 */
function toggleTheme() {
    const current = localStorage.getItem('bgTheme') || 'light';
    const isDark = current === 'dark' || current === 'gray';

    if (isDark) {
        // 回到上次亮色主题（没有则默认 light）
        const last = localStorage.getItem('lastLightBgTheme') || 'light';
        if (window.setBgTheme) window.setBgTheme(last);
    } else {
        // 记住当前亮色，再切到深色
        localStorage.setItem('lastLightBgTheme', current);
        if (window.setBgTheme) window.setBgTheme('dark');
    }
}

function setReadingMode(mode) {
    const prevMode = readingMode;
    readingMode = mode;
    localStorage.setItem('readingMode', mode);
    document.body.classList.toggle('page-mode', mode === 'page');
    modeButtons.forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.mode === mode);
    });

    // 切换到 page 模式时清除拼接章节；切回 scroll 时保留（用户可能切回继续看）
    if (mode === 'page' && prevMode === 'scroll') {
        clearAppendedChapters();
    }

    if (chapterTextCache) {
        renderContent(chapterTextCache, false);
    }
}

const FONT_MIN = 16;
const FONT_MAX = 28;

function applyFontSize() {
    readerArticle.style.fontSize = `${fontSize}px`;
    if (window.syncFontBar) {
        window.syncFontBar(fontSize, FONT_MIN, FONT_MAX);
    }
}

async function loadChapters() {
    const response = await apiFetch(`/api/books/${bookId}/chapters`);
    chapters = response.data || [];
    allChapters = [...chapters];  // 保留完整列表用于搜索过滤

    if (sidebarMetaEls.length) {
        sidebarMetaEls.forEach(el => {
            el.textContent = chapters.length ? `共 ${chapters.length} 章` : '';
        });
    }

    renderChapterList(chapters);
}

/**
 * 渲染章节列表，支持传入过滤后的章节数组
 * @param {Array} list  要渲染的章节，默认用 chapters
 */
function renderChapterList(list) {
    const target = list || chapters;
    if (!chapterListEls.length) {
        return;
    }

    chapterListEls.forEach((listEl) => {
        listEl.innerHTML = '';
        target.forEach((chapter) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'reader-chapter-item';
            btn.dataset.chapterId = chapter.id;
            btn.textContent = chapter.title;
            btn.addEventListener('click', () => {
                if (String(chapter.id) === String(chapterId)) {
                    // 手机端点击后关闭抽屉
                    if (typeof closeCatalogDrawer === 'function') closeCatalogDrawer();
                    return;
                }
                loadChapter(chapter.id);
                if (typeof closeCatalogDrawer === 'function') closeCatalogDrawer();
            });
            listEl.appendChild(btn);
        });
    });

    updateActiveChapter();
}

function updateActiveChapter() {
    chapterListEls.forEach((listEl) => {
        const items = listEl.querySelectorAll('[data-chapter-id]');
        items.forEach((item) => {
            item.classList.toggle('active', String(item.dataset.chapterId) === String(chapterId));
        });
    });
}

function findChapterIndex(id) {
    return chapters.findIndex((chapter) => String(chapter.id) === String(id));
}

async function loadChapter(targetId) {
    clearAppendedChapters();
    statusEl.textContent = '正在加载章节...';
    const response = await apiFetch(`/api/chapters/${targetId}`);
    const chapter = response.data;
    titleEls.forEach((el) => {
        el.textContent = chapter.title;
    });

    chapterTextCache = chapter.content;
    renderContent(chapterTextCache, true);

    statusEl.textContent = '';
    chapterId = chapter.id;
    updateNav();
    updateActiveChapter();
    scrollChainBaseChapterId = chapter.id;

    // 滚动模式加载后滚到顶部
    if (readingMode === 'scroll') {
        window.scrollTo({ top: 0, behavior: 'instant' });
    }
}

function updateNav() {
    const index = findChapterIndex(chapterId);
    prevBtns.forEach((btn) => {
        btn.disabled = index <= 0;
    });
    nextBtns.forEach((btn) => {
        btn.disabled = index < 0 || index >= chapters.length - 1;
    });
}

function handleScroll() {
    if (readingMode !== 'scroll') {
        return;
    }
    const scrollTop = document.documentElement.scrollTop || document.body.scrollTop;
    const height = document.documentElement.scrollHeight - document.documentElement.clientHeight;
    const progress = height > 0 ? Math.min(scrollTop / height, 1) : 0;
    // 有拼接章节时进度按当前可见章节计算
    if (appendedChapterIds.size > 0 && scrollChainBaseChapterId) {
        const currentChapId = findCurrentVisibleChapterId();
        if (currentChapId !== chapterId) {
            chapterId = currentChapId;
            updateNav();
            updateActiveChapter();
        }
        saveProgress(bookId, chapterId, Number(progress.toFixed(4)));
    } else {
        saveProgress(bookId, chapterId, Number(progress.toFixed(4)));
    }
    if (window.syncReadingProgress) {
        window.syncReadingProgress(progress);
    }
    // 手机滚动模式 → 检测是否接近底部以自动拼接下一章
    checkAutoAppend();
}

/* ── 清除已拼接章节，回到单章模式 ── */
function clearAppendedChapters() {
    const appendedEls = contentEl.querySelectorAll('.appended-chapter, .appended-chapter-loading');
    appendedEls.forEach(el => el.remove());
    appendedChapterIds.clear();
    scrollChainBaseChapterId = null;
    if (scrollChapterObserver) {
        scrollChapterObserver.disconnect();
        scrollChapterObserver = null;
    }
}

/**
 * 查找视口中当前可见的章节 ID
 * 优先用 IntersectionObserver 记录的，次用附加章节元素位置推算
 */
function findCurrentVisibleChapterId() {
    const allChapters = [
        { id: scrollChainBaseChapterId, el: null },
        ...Array.from(contentEl.querySelectorAll('.appended-chapter'))
            .map(el => ({ id: el.dataset.chapterId, el }))
    ];

    // 从最后一个往前找第一个顶部在视口内的章节（即用户正在看的章节）
    const viewTop = document.documentElement.scrollTop + 60; // 顶栏高度
    for (let i = allChapters.length - 1; i >= 0; i--) {
        const el = allChapters[i].el || contentEl; // 基础章用整个 contentEl 顶部
        const elTop = el ? el.getBoundingClientRect().top + document.documentElement.scrollTop : 0;
        if (elTop <= viewTop) {
            return allChapters[i].id;
        }
    }
    return scrollChainBaseChapterId;
}

/* ── 滚动到底自动拼接下一章 ── */
function checkAutoAppend() {
    if (readingMode !== 'scroll') return;
    if (!isMobileView) return;
    const scrollBottom = document.documentElement.scrollHeight
        - document.documentElement.scrollTop
        - document.documentElement.clientHeight;
    if (scrollBottom < SCROLL_APPEND_THRESHOLD) {
        appendNextChapter();
    }
}

async function appendNextChapter() {
    if (!scrollChainBaseChapterId) {
        scrollChainBaseChapterId = chapterId;
    }
    // 找出链中最后一个章节
    const lastId = appendedChapterIds.size > 0
        ? Array.from(appendedChapterIds).pop()
        : scrollChainBaseChapterId;

    const index = findChapterIndex(lastId);
    if (index < 0 || index >= chapters.length - 1) return;

    const nextId = chapters[index + 1].id;
    if (appendedChapterIds.has(nextId)) return;

    // 加载中提示
    const loadingDiv = document.createElement('div');
    loadingDiv.className = 'appended-chapter-loading';
    loadingDiv.textContent = '加载下一章...';
    contentEl.appendChild(loadingDiv);

    try {
        const response = await apiFetch(`/api/chapters/${nextId}`);
        const chapter = response.data;
        loadingDiv.remove();

        const wrapper = document.createElement('div');
        wrapper.className = 'appended-chapter';
        wrapper.dataset.chapterId = chapter.id;

        const title = document.createElement('h3');
        title.className = 'appended-chapter-title';
        title.textContent = chapter.title;
        wrapper.appendChild(title);

        chapter.content.split('\n').forEach(line => {
            const p = document.createElement('p');
            p.textContent = line.trim() === '' ? ' ' : line;
            wrapper.appendChild(p);
        });

        contentEl.appendChild(wrapper);
        appendedChapterIds.add(nextId);

        // 更新标题栏显示
        titleEls.forEach(el => { el.textContent = chapter.title; });

        // 如果还有下一章且仍在底部，继续预加载
        const nextIndex = findChapterIndex(nextId);
        if (nextIndex >= 0 && nextIndex < chapters.length - 1) {
            const scrollBottom2 = document.documentElement.scrollHeight
                - document.documentElement.scrollTop
                - document.documentElement.clientHeight;
            if (scrollBottom2 < SCROLL_APPEND_THRESHOLD) {
                appendNextChapter();
            }
        }
    } catch (e) {
        loadingDiv.remove();
    }
}

function savePageProgress() {
    if (readingMode !== 'page' || pages.length === 0) {
        return;
    }

    const progress = (currentPageIndex + 1) / pages.length;
    saveProgress(bookId, chapterId, Number(progress.toFixed(4)));
}

function restoreProgress() {
    const stored = getProgress(bookId);
    if (stored && stored.chapter_id) {
        chapterId = stored.chapter_id;
    }
}

function applyStoredPageProgress() {
    const stored = getProgress(bookId);
    if (!stored || !stored.progress || pages.length === 0) {
        return;
    }

    const targetIndex = Math.max(0, Math.min(pages.length - 1, Math.floor(stored.progress * pages.length)));
    currentPageIndex = targetIndex;
}

function renderScrollContent(text) {
    contentEl.innerHTML = '';
    text.split('\n').forEach((line) => {
        const p = document.createElement('p');
        p.textContent = line.trim() === '' ? ' ' : line;
        contentEl.appendChild(p);
    });
}

function buildPages(text) {
    pages = [];
    const measure = document.createElement('div');
    measure.style.cssText = 'visibility:hidden;position:absolute;inset:0;overflow:hidden;';
    // 与 page-mode 下 .page-sheet 内边距保持一致
    if (isMobileView) {
        measure.style.padding = '16px 20px 24px 20px';
    } else {
        measure.style.padding = '5vh 2rem 3vh 2rem';
    }
    pageView.appendChild(measure);

    const maxHeight = pageView.clientHeight || 1;
    let currentPage = [];

    const lines = text.split('\n');
    lines.forEach((line) => {
        const p = document.createElement('p');
        p.textContent = line.trim() === '' ? ' ' : line;
        measure.appendChild(p);
        const newHeight = measure.scrollHeight;

        if (newHeight > maxHeight && currentPage.length > 0) {
            measure.removeChild(p);
            pages.push(currentPage.join(''));
            currentPage = [];
            measure.innerHTML = '';
            measure.appendChild(p);
        }

        currentPage.push(p.outerHTML);
    });

    if (currentPage.length > 0) {
        pages.push(currentPage.join(''));
    }

    pageView.removeChild(measure);
    currentPageIndex = 0;
}

/* ── 双 sheet 刷新：front 显示当前页，back 预渲染下一页 ── */
function refreshSheets() {
    if (!sheetFront) return;
    sheetFront.style.transition = '';
    sheetFront.style.transform = '';
    sheetFront.classList.remove('page-drag-left', 'page-drag-right', 'page-sheet--animating');
    sheetBack.style.transition = '';
    sheetBack.style.transform = '';

    sheetFront.innerHTML = pages[currentPageIndex] || '<p></p>';

    const nextIdx = currentPageIndex + 1;
    sheetBack.innerHTML = (nextIdx < pages.length) ? pages[nextIdx] : '';
    backSheetTargetIdx = nextIdx < pages.length ? nextIdx : -1;
}

/* ── 瞬发翻页（边缘点击 / 旧 API）  direction: 1=下一页, -1=上一页 ── */
function flipPage(direction) {
    if (!sheetFront || readingMode !== 'page') return;

    const targetIdx = currentPageIndex + direction;

    // 跨章节边界
    if (targetIdx >= pages.length) {
        const chIdx = findChapterIndex(chapterId);
        if (chIdx >= 0 && chIdx < chapters.length - 1) {
            loadChapter(chapters[chIdx + 1].id);
        }
        return;
    }
    if (targetIdx < 0) {
        const chIdx = findChapterIndex(chapterId);
        if (chIdx > 0) {
            loadChapter(chapters[chIdx - 1].id);
        }
        return;
    }

    sheetBack.innerHTML = pages[targetIdx] || '';

    sheetFront.classList.add('page-sheet--animating');
    if (direction > 0) {
        sheetFront.classList.add('page-drag-left');
        sheetFront.style.transform = 'translateX(-100%)';
    } else {
        sheetFront.classList.add('page-drag-right');
        sheetFront.style.transform = 'translateX(100%)';
    }

    setTimeout(() => {
        currentPageIndex = targetIdx;
        refreshSheets();
        savePageProgress();
    }, 340);
}

function renderContent(text, resetPage) {
    if (readingMode === 'scroll') {
        renderScrollContent(text);
        return;
    }

    buildPages(text);
    if (resetPage && pages.length > 0) {
        applyStoredPageProgress();
    }
    refreshSheets();
}

prevBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
        const index = findChapterIndex(chapterId);
        if (index <= 0) return;

        const prevId = chapters[index - 1].id;

        // 滚动模式 + 上一章已在拼接链中 → 直接滚动到该章节位置
        if (readingMode === 'scroll' && appendedChapterIds.has(prevId)) {
            const targetEl = contentEl.querySelector(`.appended-chapter[data-chapter-id="${prevId}"]`);
            if (targetEl) {
                targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
                chapterId = prevId;
                updateNav();
                updateActiveChapter();
                return;
            }
        }

        loadChapter(prevId);
    });
});

nextBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
        const index = findChapterIndex(chapterId);
        if (index < 0 || index >= chapters.length - 1) return;

        const nextId = chapters[index + 1].id;

        // 滚动模式 + 下一章已在拼接链中 → 直接滚动到该章节位置
        if (readingMode === 'scroll' && appendedChapterIds.has(nextId)) {
            const targetEl = contentEl.querySelector(`.appended-chapter[data-chapter-id="${nextId}"]`);
            if (targetEl) {
                targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
                chapterId = nextId;
                updateNav();
                updateActiveChapter();
                return;
            }
        }

        loadChapter(nextId);
    });
});



fontPlusBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
        fontSize = Math.min(fontSize + 2, FONT_MAX);
        applyFontSize();
        if (readingMode === 'page' && chapterTextCache) {
            renderContent(chapterTextCache, false);
        }
    });
});

fontMinusBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
        fontSize = Math.max(fontSize - 2, FONT_MIN);
        applyFontSize();
        if (readingMode === 'page' && chapterTextCache) {
            renderContent(chapterTextCache, false);
        }
    });
});

themeBtns.forEach((btn) => {
    btn.addEventListener('click', toggleTheme);
});

modeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
        setReadingMode(btn.dataset.mode);
    });
});

window.addEventListener('scroll', () => {
    window.requestAnimationFrame(handleScroll);
});

function goNextPage() { flipPage(1); }
function goPrevPage() { flipPage(-1); }

/* ═════════════════════════════════════════
   拖拽翻页 + 边缘点击（Pointer Events）
   10px 边缘 → 瞬发翻页；中心 → 拖拽松手切换或轻触显示/隐藏控件
   ═════════════════════════════════════════ */
function initPageDrag() {
    sheetFront = pageView.querySelector('[data-sheet-front]');
    sheetBack = pageView.querySelector('[data-sheet-back]');

    pageView.addEventListener('pointerdown', onPagePointerDown);
    pageView.addEventListener('pointermove', onPagePointerMove);
    pageView.addEventListener('pointerup', onPagePointerUp);
    pageView.addEventListener('pointercancel', onPagePointerUp);

    // 阻止 pageView 上的浏览器默认手势（双指缩放等）
    pageView.addEventListener('touchstart', (e) => {
        if (readingMode !== 'page') return;
        e.preventDefault();
    }, { passive: false });
}

function onPagePointerDown(e) {
    if (readingMode !== 'page') return;
    const x = e.clientX;
    const width = window.innerWidth;

    // 边缘 10px 点击 → 瞬发翻页
    if (x <= PAGE_EDGE_ZONE) { e.preventDefault(); goPrevPage(); return; }
    if (x >= width - PAGE_EDGE_ZONE) { e.preventDefault(); goNextPage(); return; }

    // 中心区：开始拖拽
    if (pages.length === 0) return;
    isPageDragging = true;
    pageDragStartX = x;
    pageDragCurrentX = 0;
    sheetFront.style.transition = 'none';
    sheetFront.setPointerCapture(e.pointerId);
    e.preventDefault();
}

function onPagePointerMove(e) {
    if (!isPageDragging) return;
    pageDragCurrentX = e.clientX - pageDragStartX;
    sheetFront.style.transform = `translateX(${pageDragCurrentX}px)`;

    // 拖拽方向阴影
    if (pageDragCurrentX < -3) {
        sheetFront.classList.add('page-drag-left');
        sheetFront.classList.remove('page-drag-right');
    } else if (pageDragCurrentX > 3) {
        sheetFront.classList.add('page-drag-right');
        sheetFront.classList.remove('page-drag-left');
    } else {
        sheetFront.classList.remove('page-drag-left', 'page-drag-right');
    }

    // 按方向预填 back sheet 内容
    if (pageDragCurrentX < 0 && backSheetTargetIdx !== currentPageIndex + 1) {
        const ni = currentPageIndex + 1;
        if (ni < pages.length) { sheetBack.innerHTML = pages[ni]; backSheetTargetIdx = ni; }
    } else if (pageDragCurrentX > 0 && backSheetTargetIdx !== currentPageIndex - 1) {
        const pi = currentPageIndex - 1;
        if (pi >= 0) { sheetBack.innerHTML = pages[pi]; backSheetTargetIdx = pi; }
    }
}

function onPagePointerUp(e) {
    if (!isPageDragging) return;
    isPageDragging = false;
    sheetFront.releasePointerCapture(e.pointerId);

    const width = pageView.clientWidth || window.innerWidth;
    const threshold = Math.min(width * PAGE_FLIP_THRESHOLD_RATIO, 80);
    const dragX = pageDragCurrentX;

    // 轻触（几乎没移动）→ 切换控件显示
    if (Math.abs(dragX) < 5) {
        sheetFront.style.transform = '';
        sheetFront.classList.remove('page-drag-left', 'page-drag-right');
        toggleControls();
        return;
    }

    sheetFront.classList.add('page-sheet--animating');

    if (dragX < -threshold && backSheetTargetIdx === currentPageIndex + 1) {
        // ← 向左拖到位 → 翻到下一页
        sheetFront.style.transform = 'translateX(-100%)';
        const target = backSheetTargetIdx;
        setTimeout(() => {
            currentPageIndex = target;
            refreshSheets();
            savePageProgress();
        }, 340);
    } else if (dragX > threshold && backSheetTargetIdx === currentPageIndex - 1) {
        // → 向右拖到位 → 翻到上一页
        sheetFront.style.transform = 'translateX(100%)';
        const target = backSheetTargetIdx;
        setTimeout(() => {
            currentPageIndex = target;
            refreshSheets();
            savePageProgress();
        }, 340);
    } else {
        // 没到位 → 弹回
        sheetFront.style.transform = '';
        setTimeout(() => {
            sheetFront.classList.remove('page-drag-left', 'page-drag-right', 'page-sheet--animating');
            sheetFront.style.transition = '';
        }, 340);
    }
}

function toggleControls() {
    if (!isMobileView) {
        return;
    }
    document.body.classList.toggle('controls-hidden');
}

function updateMobileView() {
    isMobileView = window.matchMedia('(max-width: 720px)').matches;
    if (!isMobileView) {
        document.body.classList.remove('controls-hidden');
    }
}

readerShell.addEventListener('touchstart', (event) => {
    if (!isMobileView) {
        return;
    }
    const touch = event.touches[0];
    tapStartX = touch.clientX;
    tapStartY = touch.clientY;
});

readerShell.addEventListener('touchend', (event) => {
    if (!isMobileView) return;
    // 翻页模式由 pageView 的 pointer 事件处理，这里只负责滚动模式的控件切换
    if (readingMode === 'page') return;
    lastTouchTime = Date.now();
    if (event.target.closest('.reader-topbar') || event.target.closest('.reader-bottombar')) return;
    const touch = event.changedTouches[0];
    const diffX = Math.abs(touch.clientX - tapStartX);
    const diffY = Math.abs(touch.clientY - tapStartY);
    if (diffX < 12 && diffY < 12) {
        toggleControls();
    }
});

readerShell.addEventListener('click', (event) => {
    if (!isMobileView) return;
    // 翻页模式由 pageView 的 pointer 事件处理
    if (readingMode === 'page') return;
    if (Date.now() - lastTouchTime < 500) return;
    if (event.target.closest('.reader-topbar') || event.target.closest('.reader-bottombar')) return;
    toggleControls();
});

window.addEventListener('resize', () => {
    updateMobileView();
    if (readingMode === 'page' && chapterTextCache) {
        renderContent(chapterTextCache, false);
    }
});

async function init() {
    setTheme();
    applyFontSize();
    setReadingMode(readingMode);
    updateMobileView();
    initPageDrag();       // ← 翻页拖拽 + 边缘点击
    initCatalogSearch();  // ← 目录搜索绑定
    if (isMobileView) {
        document.body.classList.add('controls-hidden');
    }
    startHistorySync();
    await mergeServerHistory(bookId);
    restoreProgress();
    await loadChapters();

    if (!chapterId && chapters.length > 0) {
        chapterId = chapters[0].id;
    }

    if (chapterId) {
        await loadChapter(chapterId);
    } else {
        statusEl.textContent = '未找到章节。';
    }
}

init();
