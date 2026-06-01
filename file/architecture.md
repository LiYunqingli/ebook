# System Architecture

- Frontend (frontend/): static HTML/CSS/JS pages, module-based JS.
- Backend (backend/): PHP API layer with a small router.
- Database (database/): SQL schema for MySQL.

Data Flow:

1. User logs in using config credentials.
2. Import uploads a txt file to the backend, which parses chapters and stores them.
3. Reader page loads chapters and writes progress to localStorage.
4. Local history sync runs every 30 seconds and updates the server database.
