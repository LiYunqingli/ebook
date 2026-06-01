<?php

return [
    'db' => [
        'host' => '127.0.0.1',
        'name' => 'ebook',
        'user' => 'root',
        'pass' => 'CHANGE_ME',
        'charset' => 'utf8mb4'
    ],
    'auth' => [
        'username' => 'admin',
        'password' => 'CHANGE_ME',
        'token' => 'change-me-please'
    ],
    'upload' => [
        'max_size' => 20971520,
        'allowed_ext' => ['txt'],
        'temp_dir' => __DIR__ . '/storage'
    ],
    'cors' => [
        'allowed_origin' => '*'
    ]
];
