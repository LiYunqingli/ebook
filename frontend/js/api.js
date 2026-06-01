const API_BASE = 'http://lihuarong.love:11520/backend/public';

function getToken() {
    return localStorage.getItem('authToken') || '';
}

function setToken(token) {
    localStorage.setItem('authToken', token);
}

async function apiFetch(path, options = {}) {
    const headers = options.headers ? { ...options.headers } : {};
    const token = getToken();

    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }

    const body = options.body;
    if (!(body instanceof FormData) && !headers['Content-Type']) {
        headers['Content-Type'] = 'application/json';
    }

    const response = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers
    });

    if (!response.ok) {
        let message = response.statusText;
        try {
            const data = await response.json();
            message = data.error || message;
        } catch (error) {
            message = response.statusText;
        }
        throw new Error(message);
    }

    return response.json();
}

async function login(username, password) {
    return apiFetch('/api/login', {
        method: 'POST',
        body: JSON.stringify({ username, password })
    });
}

export {
    API_BASE,
    apiFetch,
    login,
    getToken,
    setToken
};
