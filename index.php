<?php
require_once __DIR__ . '/includes/auth.php';

if (is_logged_in()) {
    header('Location: dashboard.php');
    exit;
}

try {
    $pdo = get_db();
    $userCount = (int)$pdo->query('SELECT COUNT(*) FROM users')->fetchColumn();
    if ($userCount === 0) {
        header('Location: register.php');
        exit;
    }
} catch (Throwable $e) {
    // در صورت خطا در بررسی اولیه، هدایت به صفحه ثبت‌نام/ورود
}

header('Location: login.php');
exit;
