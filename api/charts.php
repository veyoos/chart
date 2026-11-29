<?php
require_once __DIR__ . '/../includes/auth.php';

header('Content-Type: application/json; charset=utf-8');

if (!is_logged_in()) {
    http_response_code(401);
    echo json_encode(['ok' => false, 'error' => 'لطفاً ابتدا وارد حساب کاربری خود شوید.'], JSON_UNESCAPED_UNICODE);
    exit;
}

$user = current_user();
$pdo  = get_db();

$rawBody = file_get_contents('php://input');
$payload = [];
if (!empty($rawBody)) {
    $decoded = json_decode($rawBody, true);
    if (is_array($decoded)) {
        $payload = $decoded;
    }
}
if (empty($payload) && !empty($_POST)) {
    $payload = $_POST;
}

$csrfHeader = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? ($payload['csrf_token'] ?? '');
if (!verify_csrf((string)$csrfHeader)) {
    http_response_code(403);
    echo json_encode(['ok' => false, 'error' => 'توکن امنیتی نامعتبر است. صفحه را بازخوانی کنید.'], JSON_UNESCAPED_UNICODE);
    exit;
}

$action = (string)($payload['action'] ?? '');

try {
    if ($action === 'create') {
        $title = trim((string)($payload['title'] ?? ''));
        if ($title === '') {
            http_response_code(422);
            echo json_encode(['ok' => false, 'error' => 'لطفاً عنوان چارت را وارد نمایید.'], JSON_UNESCAPED_UNICODE);
            exit;
        }
        if (mb_strlen($title, 'UTF-8') > 200) {
            $title = mb_substr($title, 0, 200, 'UTF-8');
        }

        $initialData = json_encode([
            'nodes'    => [],
            'edges'    => [],
            'viewport' => ['zoom' => 1, 'panX' => 0, 'panY' => 0],
        ], JSON_UNESCAPED_UNICODE);

        $now = date('Y-m-d H:i:s');
        $stmt = $pdo->prepare('
            INSERT INTO charts (user_id, title, chart_data, created_at, updated_at)
            VALUES (:user_id, :title, :chart_data, :created_at, :updated_at)
        ');
        $stmt->execute([
            ':user_id'    => $user['id'],
            ':title'      => $title,
            ':chart_data' => $initialData,
            ':created_at' => $now,
            ':updated_at' => $now,
        ]);

        $newId = (int)$pdo->lastInsertId();
        echo json_encode([
            'ok'       => true,
            'id'       => $newId,
            'title'    => $title,
            'redirect' => 'editor.php?id=' . $newId,
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    if ($action === 'save') {
        $chartId   = (int)($payload['id'] ?? 0);
        $title     = isset($payload['title']) ? trim((string)$payload['title']) : null;
        $chartData = $payload['chart_data'] ?? null;

        if ($chartId <= 0) {
            http_response_code(422);
            echo json_encode(['ok' => false, 'error' => 'شناسه چارت معتبر نیست.'], JSON_UNESCAPED_UNICODE);
            exit;
        }

        $check = $pdo->prepare('SELECT id, title FROM charts WHERE id = :id AND user_id = :user_id LIMIT 1');
        $check->execute([':id' => $chartId, ':user_id' => $user['id']]);
        $existing = $check->fetch();
        if (!$existing) {
            http_response_code(404);
            echo json_encode(['ok' => false, 'error' => 'چارت مورد نظر یافت نشد.'], JSON_UNESCAPED_UNICODE);
            exit;
        }

        if (is_array($chartData)) {
            $chartJson = json_encode($chartData, JSON_UNESCAPED_UNICODE);
        } elseif (is_string($chartData)) {
            $decodedCheck = json_decode($chartData, true);
            if (!is_array($decodedCheck)) {
                http_response_code(422);
                echo json_encode(['ok' => false, 'error' => 'ساختار داده چارت معتبر نیست.'], JSON_UNESCAPED_UNICODE);
                exit;
            }
            $chartJson = json_encode($decodedCheck, JSON_UNESCAPED_UNICODE);
        } else {
            http_response_code(422);
            echo json_encode(['ok' => false, 'error' => 'اطلاعات چارت ارسال نشده است.'], JSON_UNESCAPED_UNICODE);
            exit;
        }

        $finalTitle = ($title !== null && $title !== '') ? mb_substr($title, 0, 200, 'UTF-8') : $existing['title'];
        $now = date('Y-m-d H:i:s');

        $upd = $pdo->prepare('
            UPDATE charts
               SET title = :title,
                   chart_data = :chart_data,
                   updated_at = :updated_at
             WHERE id = :id AND user_id = :user_id
        ');
        $upd->execute([
            ':title'      => $finalTitle,
            ':chart_data' => $chartJson,
            ':updated_at' => $now,
            ':id'         => $chartId,
            ':user_id'    => $user['id'],
        ]);

        echo json_encode([
            'ok'                => true,
            'message'           => 'چارت با موفقیت ذخیره شد.',
            'title'             => $finalTitle,
            'updated_at_jalali' => format_jalali_datetime($now, true),
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    if ($action === 'rename') {
        $chartId = (int)($payload['id'] ?? 0);
        $title   = trim((string)($payload['title'] ?? ''));
        if ($chartId <= 0 || $title === '') {
            http_response_code(422);
            echo json_encode(['ok' => false, 'error' => 'عنوان معتبر وارد نمایید.'], JSON_UNESCAPED_UNICODE);
            exit;
        }
        $now = date('Y-m-d H:i:s');
        $upd = $pdo->prepare('UPDATE charts SET title = :title, updated_at = :updated_at WHERE id = :id AND user_id = :user_id');
        $upd->execute([
            ':title'      => mb_substr($title, 0, 200, 'UTF-8'),
            ':updated_at' => $now,
            ':id'         => $chartId,
            ':user_id'    => $user['id'],
        ]);
        echo json_encode(['ok' => true, 'title' => $title], JSON_UNESCAPED_UNICODE);
        exit;
    }

    if ($action === 'delete') {
        $chartId = (int)($payload['id'] ?? 0);
        if ($chartId <= 0) {
            http_response_code(422);
            echo json_encode(['ok' => false, 'error' => 'شناسه چارت نامعتبر است.'], JSON_UNESCAPED_UNICODE);
            exit;
        }
        $del = $pdo->prepare('DELETE FROM charts WHERE id = :id AND user_id = :user_id');
        $del->execute([':id' => $chartId, ':user_id' => $user['id']]);
        echo json_encode(['ok' => true], JSON_UNESCAPED_UNICODE);
        exit;
    }

    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'عملیات درخواستی شناخته نشد.'], JSON_UNESCAPED_UNICODE);
} catch (Throwable $ex) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'خطای سرور: ' . $ex->getMessage()], JSON_UNESCAPED_UNICODE);
}
