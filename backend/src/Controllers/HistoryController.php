<?php

class HistoryController
{
    private PDO $db;

    public function __construct(PDO $db)
    {
        $this->db = $db;
    }

    public function sync(): void
    {
        $payload = json_decode(file_get_contents('php://input'), true);
        $items = $payload['items'] ?? [];

        if (!is_array($items) || empty($items)) {
            Response::error('No history to sync');
        }

        $stmt = $this->db->prepare(
            'INSERT INTO reading_history (book_id, chapter_id, progress, updated_at) VALUES (?, ?, ?, ?) '
            . 'ON DUPLICATE KEY UPDATE chapter_id = VALUES(chapter_id), progress = VALUES(progress), updated_at = VALUES(updated_at)'
        );

        foreach ($items as $item) {
            $bookId = (int) ($item['book_id'] ?? 0);
            $chapterId = (int) ($item['chapter_id'] ?? 0);
            $progress = (float) ($item['progress'] ?? 0);
            $updatedAt = $item['updated_at'] ?? date('Y-m-d H:i:s');

            if ($bookId <= 0) {
                continue;
            }

            $stmt->execute([$bookId, $chapterId, $progress, $updatedAt]);
        }

        Response::json(['status' => 'ok']);
    }

    public function getHistory(int $bookId): void
    {
        $stmt = $this->db->prepare('SELECT book_id, chapter_id, progress, updated_at FROM reading_history WHERE book_id = ?');
        $stmt->execute([$bookId]);
        $history = $stmt->fetch();

        Response::json(['data' => $history]);
    }
}
