# Nginx Deploy Notes

This project uses a PHP entrypoint for routing. When serving from /backend/public, Nginx must rewrite requests to index.php.

## Baota (Nginx) Pseudo-Static Rule

```
location /backend/public/ {
    try_files $uri $uri/ /backend/public/index.php?$query_string;
}
```

## Notes

- Use this when your server is Nginx (Baota panel).
- Apache does not need this rule if .htaccess is enabled.
