<?php

require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../src/Database.php';
require_once __DIR__ . '/../src/Utils/Response.php';
require_once __DIR__ . '/../src/Utils/TextParser.php';
require_once __DIR__ . '/../src/Controllers/AuthController.php';
require_once __DIR__ . '/../src/Controllers/BookController.php';
require_once __DIR__ . '/../src/Controllers/HistoryController.php';

$config = require __DIR__ . '/../config.php';

$origin = $config['cors']['allowed_origin'] ?? '*';
header('Access-Control-Allow-Origin: ' . $origin);
header('Access-Control-Allow-Headers: Content-Type, Authorization');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

$db = (new Database($config['db']))->getConnection();
$authController = new AuthController($config);
$bookController = new BookController($db);
$historyController = new HistoryController($db);

$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$basePath = rtrim(dirname($_SERVER['SCRIPT_NAME']), '/');
if ($basePath !== '' && str_starts_with($path, $basePath)) {
    $path = substr($path, strlen($basePath));
}
$path = '/' . ltrim($path, '/');
$method = $_SERVER['REQUEST_METHOD'];

$publicRoutes = [
    ['POST', '/api/login']
];

if (!in_array([$method, $path], $publicRoutes, true)) {
    $headers = function_exists('getallheaders') ? getallheaders() : [];
    $authHeader = $headers['Authorization'] ?? $headers['authorization'] ?? '';
    $token = trim(str_ireplace('Bearer', '', $authHeader));

    if ($token !== ($config['auth']['token'] ?? '')) {
        Response::error('Unauthorized', 401);
    }
}

if ($method === 'POST' && $path === '/api/login') {
    $authController->login();
}

if ($method === 'GET' && $path === '/api/books') {
    $bookController->listBooks();
}

if ($method === 'POST' && $path === '/api/books/import') {
    $bookController->importBook($config);
}

if ($method === 'GET' && preg_match('#^/api/books/(\d+)$#', $path, $matches)) {
    $bookController->getBook((int) $matches[1]);
}

if ($method === 'PUT' && preg_match('#^/api/books/(\d+)$#', $path, $matches)) {
    $bookController->updateBook((int) $matches[1]);
}

if ($method === 'DELETE' && preg_match('#^/api/books/(\d+)$#', $path, $matches)) {
    $bookController->deleteBook((int) $matches[1]);
}

if ($method === 'GET' && preg_match('#^/api/books/(\d+)/chapters$#', $path, $matches)) {
    $bookController->listChapters((int) $matches[1]);
}

if ($method === 'GET' && preg_match('#^/api/chapters/(\d+)$#', $path, $matches)) {
    $bookController->getChapter((int) $matches[1]);
}

if ($method === 'POST' && $path === '/api/history/sync') {
    $historyController->sync();
}

if ($method === 'GET' && preg_match('#^/api/history/(\d+)$#', $path, $matches)) {
    $historyController->getHistory((int) $matches[1]);
}

Response::error('Route not found', 404);
