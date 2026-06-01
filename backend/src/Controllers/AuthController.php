<?php

class AuthController
{
    private array $config;

    public function __construct(array $config)
    {
        $this->config = $config;
    }

    public function login(): void
    {
        $payload = json_decode(file_get_contents('php://input'), true);
        $username = $payload['username'] ?? '';
        $password = $payload['password'] ?? '';

        $configUser = $this->config['auth']['username'] ?? '';
        $configPass = $this->config['auth']['password'] ?? '';

        if ($username !== $configUser || $password !== $configPass) {
            Response::error('Invalid credentials', 401);
        }

        Response::json(['token' => $this->config['auth']['token']]);
    }
}
