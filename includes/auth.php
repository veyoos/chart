<?php
/**
 * توابع احراز هویت و امنیت نشست کاربر
 */

require_once __DIR__ . '/../config/db.php';

/**
 * ایمن‌سازی رشته برای نمایش در HTML
 */
function e(?string $value): string
{
    return htmlspecialchars((string)$value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/**
 * تولید یا دریافت توکن CSRF
 */
function csrf_token(): string
{
    if (empty($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(24));
    }
    return $_SESSION['csrf_token'];
}

/**
 * بررسی اعتبار توکن CSRF
 */
function verify_csrf(?string $token): bool
{
    if (empty($_SESSION['csrf_token']) || empty($token)) {
        return false;
    }
    return hash_equals($_SESSION['csrf_token'], $token);
}

/**
 * بررسی وضعیت ورود کاربر
 */
function is_logged_in(): bool
{
    return !empty($_SESSION['user_id']) && !empty($_SESSION['username']);
}

/**
 * هدایت کاربر به صفحه ورود در صورت عدم لاگین
 */
function require_login(): void
{
    if (!is_logged_in()) {
        header('Location: login.php');
        exit;
    }
}

/**
 * اطلاعات کاربر جاری
 */
function current_user(): array
{
    return [
        'id'       => (int)($_SESSION['user_id'] ?? 0),
        'username' => (string)($_SESSION['username'] ?? ''),
    ];
}
