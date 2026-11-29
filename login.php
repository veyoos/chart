<?php
require_once __DIR__ . '/includes/auth.php';

if (is_logged_in()) {
    header('Location: dashboard.php');
    exit;
}

$error = '';
$success = '';
$username = trim((string)($_GET['user'] ?? ''));

if (isset($_GET['registered']) && $_GET['registered'] === '1') {
    $success = 'ثبت‌نام با موفقیت انجام شد. اکنون با نام کاربری و رمز عبور خود وارد شوید.';
} elseif (isset($_GET['logged_out']) && $_GET['logged_out'] === '1') {
    $success = 'با موفقیت از حساب کاربری خارج شدید.';
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $username = trim((string)($_POST['username'] ?? ''));
    $password = (string)($_POST['password'] ?? '');
    $token    = (string)($_POST['csrf_token'] ?? '');

    if (!verify_csrf($token)) {
        $error = 'نشست امنیتی منقضی شده است. لطفاً دوباره تلاش کنید.';
    } elseif ($username === '' || $password === '') {
        $error = 'لطفاً نام کاربری و رمز عبور را وارد نمایید.';
    } else {
        try {
            $pdo = get_db();
            $stmt = $pdo->prepare('SELECT id, username, password_hash FROM users WHERE username = :username LIMIT 1');
            $stmt->execute([':username' => $username]);
            $user = $stmt->fetch();

            if (!$user || !password_verify($password, $user['password_hash'])) {
                $error = 'نام کاربری یا رمز عبور اشتباه است.';
            } else {
                session_regenerate_id(true);
                $_SESSION['user_id']  = (int)$user['id'];
                $_SESSION['username'] = (string)$user['username'];
                header('Location: dashboard.php');
                exit;
            }
        } catch (Throwable $ex) {
            $error = 'خطا در اتصال به پایگاه داده: ' . $ex->getMessage();
        }
    }
}
?>
<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>ورود به سامانه طراحی چارت سازمانی</title>
    <link rel="stylesheet" href="assets/css/style.css">
</head>
<body class="auth-body">
    <header class="top-date-strip">
        <div class="container strip-inner">
            <div class="brand-mini">
                <span class="brand-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2">
                        <rect x="8" y="2" width="8" height="5" rx="1.5"></rect>
                        <rect x="2" y="16" width="7" height="5" rx="1.5"></rect>
                        <rect x="15" y="16" width="7" height="5" rx="1.5"></rect>
                        <path d="M12 7v4M5.5 16v-3a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v3"></path>
                    </svg>
                </span>
                <span>سامانه طراحی چارت سازمانی</span>
            </div>
            <div class="jalali-badge" title="تاریخ هجری شمسی">
                <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2">
                    <rect x="3" y="4" width="18" height="18" rx="3"></rect>
                    <line x1="16" y1="2" x2="16" y2="6"></line>
                    <line x1="8" y1="2" x2="8" y2="6"></line>
                    <line x1="3" y1="10" x2="21" y2="10"></line>
                </svg>
                <span><?= e(jalali_today_long()) ?></span>
                <span class="jalali-sep">|</span>
                <span><?= e(jalali_today_numeric()) ?></span>
            </div>
        </div>
    </header>

    <main class="auth-wrapper">
        <section class="neu-card auth-card">
            <div class="auth-logo-circle neu-circle">
                <svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="2">
                    <rect x="8" y="2" width="8" height="5" rx="1.5"></rect>
                    <rect x="2" y="16" width="7" height="5" rx="1.5"></rect>
                    <rect x="15" y="16" width="7" height="5" rx="1.5"></rect>
                    <path d="M12 7v4M5.5 16v-3a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v3"></path>
                </svg>
            </div>

            <h1 class="auth-title">ورود به سامانه</h1>
            <p class="auth-subtitle">نام کاربری و رمز عبور خود را وارد نمایید</p>

            <div class="neu-tabs" role="tablist">
                <a href="register.php" class="neu-tab" aria-selected="false">ثبت‌نام</a>
                <a href="login.php" class="neu-tab active" aria-selected="true">ورود به سامانه</a>
            </div>

            <?php if ($success !== ''): ?>
                <div class="neu-alert neu-alert-success" role="status">
                    <?= e($success) ?>
                </div>
            <?php endif; ?>

            <?php if ($error !== ''): ?>
                <div class="neu-alert neu-alert-danger" role="alert">
                    <?= e($error) ?>
                </div>
            <?php endif; ?>

            <form method="post" action="login.php" class="auth-form">
                <input type="hidden" name="csrf_token" value="<?= e(csrf_token()) ?>">

                <div class="form-group">
                    <label for="username" class="form-label">نام کاربری</label>
                    <div class="neu-input-wrap">
                        <span class="input-icon">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
                                <path d="M20 21a8 8 0 1 0-16 0"></path>
                                <circle cx="12" cy="7" r="4"></circle>
                            </svg>
                        </span>
                        <input
                            type="text"
                            id="username"
                            name="username"
                            class="neu-input"
                            placeholder="نام کاربری خود را وارد کنید"
                            value="<?= e($username) ?>"
                            required
                            <?= $username === '' ? 'autofocus' : '' ?>
                        >
                    </div>
                </div>

                <div class="form-group">
                    <label for="password" class="form-label">رمز عبور (پسورد)</label>
                    <div class="neu-input-wrap">
                        <span class="input-icon">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
                                <rect x="4" y="11" width="16" height="10" rx="2"></rect>
                                <path d="M8 11V7a4 4 0 0 1 8 0v4"></path>
                            </svg>
                        </span>
                        <input
                            type="password"
                            id="password"
                            name="password"
                            class="neu-input"
                            placeholder="رمز عبور خود را وارد کنید"
                            required
                            <?= $username !== '' ? 'autofocus' : '' ?>
                        >
                        <button type="button" class="pw-toggle" onclick="togglePassword('password', this)" title="نمایش / مخفی‌سازی رمز عبور">
                            نمایش
                        </button>
                    </div>
                </div>

                <button type="submit" class="neu-btn neu-btn-primary neu-btn-block">
                    ورود به پنل کاربری
                </button>
            </form>

            <div class="auth-footer">
                هنوز ثبت‌نام نکرده‌اید؟
                <a href="register.php" class="auth-link">ایجاد حساب کاربری جدید</a>
            </div>
        </section>
    </main>

    <script>
        function togglePassword(inputId, btn) {
            var el = document.getElementById(inputId);
            if (!el) return;
            if (el.type === 'password') {
                el.type = 'text';
                btn.textContent = 'مخفی';
            } else {
                el.type = 'password';
                btn.textContent = 'نمایش';
            }
        }
    </script>
</body>
</html>
