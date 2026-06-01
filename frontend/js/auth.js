import { getToken } from './api.js';

function requireAuth() {
    if (!getToken()) {
        window.location.href = 'login.html';
    }
}

export { requireAuth };
