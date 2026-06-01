# Ebook API

Base URL: configured in frontend js/api.js

## Auth

POST /api/login

Request:

- username
- password

Response:

- token

## Books

GET /api/books

- List all books.

POST /api/books/import

- Multipart form-data: file (txt), title, author, description.

GET /api/books/{id}

- Book details.

PUT /api/books/{id}

- Update book metadata.
- Body (JSON): { title?, author?, description? }

DELETE /api/books/{id}

- Remove book from shelf (delete book, cascade chapters; also clears reading history).

GET /api/books/{id}/chapters

- Chapter list for book.

GET /api/chapters/{id}

- Chapter detail with content.

## Reading History

POST /api/history/sync

- Body: { items: [{ book_id, chapter_id, progress, updated_at }] }

GET /api/history/{book_id}

- Last stored progress for book.
