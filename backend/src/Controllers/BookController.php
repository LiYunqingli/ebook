<?php

class BookController
{
    private PDO $db;

    public function __construct(PDO $db)
    {
        $this->db = $db;
    }

    public function listBooks(): void
    {
        $stmt = $this->db->query('SELECT id, title, author, description, total_chapters, created_at FROM books ORDER BY created_at DESC');
        Response::json(['data' => $stmt->fetchAll()]);
    }

    public function getBook(int $bookId): void
    {
        $stmt = $this->db->prepare('SELECT id, title, author, description, total_chapters, created_at FROM books WHERE id = ?');
        $stmt->execute([$bookId]);
        $book = $stmt->fetch();

        if (!$book) {
            Response::error('Book not found', 404);
        }

        Response::json(['data' => $book]);
    }

    public function listChapters(int $bookId): void
    {
        $stmt = $this->db->prepare('SELECT id, idx, title, word_count FROM chapters WHERE book_id = ? ORDER BY idx ASC');
        $stmt->execute([$bookId]);
        Response::json(['data' => $stmt->fetchAll()]);
    }

    public function getChapter(int $chapterId): void
    {
        $stmt = $this->db->prepare('SELECT id, book_id, idx, title, content, word_count FROM chapters WHERE id = ?');
        $stmt->execute([$chapterId]);
        $chapter = $stmt->fetch();

        if (!$chapter) {
            Response::error('Chapter not found', 404);
        }

        Response::json(['data' => $chapter]);
    }

    public function importBook(array $config): void
    {
        if (!isset($_FILES['file'])) {
            Response::error('Missing txt file');
        }

        $file = $_FILES['file'];
        $extension = strtolower(pathinfo($file['name'], PATHINFO_EXTENSION));
        $allowed = $config['upload']['allowed_ext'] ?? [];

        if (!in_array($extension, $allowed, true)) {
            Response::error('Only txt files are allowed');
        }

        if ($file['size'] > ($config['upload']['max_size'] ?? 0)) {
            Response::error('File too large');
        }

        $tempDir = $config['upload']['temp_dir'];
        if (!is_dir($tempDir)) {
            mkdir($tempDir, 0777, true);
        }

        $tempPath = $tempDir . '/' . uniqid('book_', true) . '.txt';
        if (!move_uploaded_file($file['tmp_name'], $tempPath)) {
            Response::error('Failed to save upload');
        }

        $raw = file_get_contents($tempPath);
        @unlink($tempPath);

        if ($raw === false) {
            Response::error('Failed to read file');
        }

        $encoding = mb_detect_encoding($raw, ['UTF-8', 'GBK', 'GB2312', 'BIG5'], true);
        if ($encoding && $encoding !== 'UTF-8') {
            $raw = mb_convert_encoding($raw, 'UTF-8', $encoding);
        }

        $chapters = TextParser::parseChapters($raw);
        $title = trim($_POST['title'] ?? pathinfo($file['name'], PATHINFO_FILENAME));
        $author = trim($_POST['author'] ?? '');
        $description = trim($_POST['description'] ?? '');

        if ($title === '') {
            $title = 'Untitled';
        }

        $this->db->beginTransaction();
        try {
            $stmt = $this->db->prepare('INSERT INTO books (title, author, description, total_chapters) VALUES (?, ?, ?, ?)');
            $stmt->execute([$title, $author, $description, count($chapters)]);
            $bookId = (int) $this->db->lastInsertId();

            $chapterStmt = $this->db->prepare('INSERT INTO chapters (book_id, idx, title, content, word_count) VALUES (?, ?, ?, ?, ?)');
            $index = 1;
            foreach ($chapters as $chapter) {
                $chapterStmt->execute([
                    $bookId,
                    $index,
                    $chapter['title'],
                    $chapter['content'],
                    $chapter['word_count']
                ]);
                $index++;
            }

            $this->db->commit();
            Response::json(['data' => ['book_id' => $bookId]]);
        } catch (Exception $e) {
            $this->db->rollBack();
            Response::error('Import failed', 500);
        }
    }

    public function updateBook(int $bookId): void
    {
        $stmt = $this->db->prepare('SELECT id, title, author, description, total_chapters, created_at FROM books WHERE id = ?');
        $stmt->execute([$bookId]);
        $book = $stmt->fetch();

        if (!$book) {
            Response::error('Book not found', 404);
        }

        $raw = file_get_contents('php://input');
        $payload = json_decode($raw ?: '', true);
        if (!is_array($payload)) {
            Response::error('Invalid JSON body');
        }

        $title = array_key_exists('title', $payload) ? trim((string) $payload['title']) : (string) $book['title'];
        $author = array_key_exists('author', $payload) ? trim((string) $payload['author']) : (string) ($book['author'] ?? '');
        $description = array_key_exists('description', $payload) ? trim((string) $payload['description']) : (string) ($book['description'] ?? '');

        if ($title === '') {
            Response::error('Title is required');
        }

        $updateStmt = $this->db->prepare('UPDATE books SET title = ?, author = ?, description = ? WHERE id = ?');
        $updateStmt->execute([$title, $author, $description, $bookId]);

        $book['title'] = $title;
        $book['author'] = $author;
        $book['description'] = $description;

        Response::json(['data' => $book]);
    }

    public function deleteBook(int $bookId): void
    {
        $this->db->beginTransaction();
        try {
            $historyStmt = $this->db->prepare('DELETE FROM reading_history WHERE book_id = ?');
            $historyStmt->execute([$bookId]);

            $stmt = $this->db->prepare('DELETE FROM books WHERE id = ?');
            $stmt->execute([$bookId]);

            if ($stmt->rowCount() === 0) {
                $this->db->rollBack();
                Response::error('Book not found', 404);
            }

            $this->db->commit();
            Response::json(['data' => ['deleted' => true]]);
        } catch (Exception $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            Response::error('Delete failed', 500);
        }
    }
}
