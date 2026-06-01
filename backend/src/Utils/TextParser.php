<?php

class TextParser
{
    public static function parseChapters(string $text): array
    {
        $text = str_replace("\r\n", "\n", $text);
        $lines = explode("\n", $text);
        $chapters = [];
        $currentTitle = 'Full Text';
        $currentContent = [];

        foreach ($lines as $line) {
            $clean = trim($line);

            if ($clean !== '' && self::isHeading($clean)) {
                if (!empty($currentContent)) {
                    $chapters[] = self::buildChapter($currentTitle, $currentContent);
                    $currentContent = [];
                }

                $currentTitle = $clean;
                continue;
            }

            $currentContent[] = $line;
        }

        if (!empty($currentContent)) {
            $chapters[] = self::buildChapter($currentTitle, $currentContent);
        }

        if (empty($chapters)) {
            $chapters[] = self::buildChapter('Full Text', [$text]);
        }

        return $chapters;
    }

    private static function buildChapter(string $title, array $contentLines): array
    {
        $content = trim(implode("\n", $contentLines));
        $wordCount = mb_strlen(preg_replace('/\s+/u', '', $content), 'UTF-8');

        return [
            'title' => $title,
            'content' => $content,
            'word_count' => $wordCount
        ];
    }

    private static function isHeading(string $line): bool
    {
        $patterns = [
            '/^第\s*[0-9一二三四五六七八九十百千]+(章|节|回|卷|部|篇|集|话)\s*.*$/u',
            '/^(序章|楔子|引子|前言|后记|尾声|终章)\s*.*$/u',
            '/^(上卷|中卷|下卷)\s*.*$/u'
        ];

        foreach ($patterns as $pattern) {
            if (preg_match($pattern, $line)) {
                return true;
            }
        }

        return false;
    }
}
