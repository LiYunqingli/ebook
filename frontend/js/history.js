import { apiFetch, getToken } from './api.js';

const HISTORY_KEY = 'readingHistory';
const DIRTY_KEY = 'readingHistoryDirty';
let syncTimer = null;

function loadHistory() {
    try {
        return JSON.parse(localStorage.getItem(HISTORY_KEY)) || {};
    } catch (error) {
        return {};
    }
}

function saveHistory(history) {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
}

function markDirty(isDirty) {
    localStorage.setItem(DIRTY_KEY, isDirty ? '1' : '0');
}

function isDirty() {
    return localStorage.getItem(DIRTY_KEY) === '1';
}

function saveProgress(bookId, chapterId, progress) {
    const history = loadHistory();
    history[bookId] = {
        book_id: bookId,
        chapter_id: chapterId,
        progress,
        updated_at: new Date().toISOString().replace('T', ' ').slice(0, 19)
    };
    saveHistory(history);
    markDirty(true);
}

function getProgress(bookId) {
    const history = loadHistory();
    return history[bookId] || null;
}

async function mergeServerHistory(bookId) {
    if (!getToken()) {
        return;
    }

    try {
        const response = await apiFetch(`/api/history/${bookId}`);
        const server = response.data;
        if (!server) {
            return;
        }

        const history = loadHistory();
        const local = history[bookId];
        if (!local || (local.updated_at && server.updated_at > local.updated_at)) {
            history[bookId] = server;
            saveHistory(history);
        }
    } catch (error) {
        console.error(error);
    }
}

async function syncHistory() {
    if (!getToken() || !isDirty()) {
        return;
    }

    const history = loadHistory();
    const items = Object.values(history);
    if (items.length === 0) {
        return;
    }

    try {
        await apiFetch('/api/history/sync', {
            method: 'POST',
            body: JSON.stringify({ items })
        });
        markDirty(false);
    } catch (error) {
        console.error(error);
    }
}

function startHistorySync() {
    if (syncTimer) {
        return;
    }
    syncTimer = setInterval(syncHistory, 30000);
}

export {
    saveProgress,
    getProgress,
    syncHistory,
    startHistorySync,
    mergeServerHistory
};
