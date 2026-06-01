import { login, setToken } from './api.js';

const form = document.querySelector('[data-login-form]');
const statusEl = document.querySelector('[data-status]');

form.addEventListener('submit', async (event) => {
    event.preventDefault();
    statusEl.textContent = '正在登录...';

    const formData = new FormData(form);
    const username = formData.get('username');
    const password = formData.get('password');

    try {
        const response = await login(username, password);
        setToken(response.token);
        window.location.href = 'index.html';
    } catch (error) {
        statusEl.textContent = error.message;
    }
});
