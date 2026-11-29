<?php
require_once __DIR__ . '/includes/auth.php';
require_login();

$user = current_user();
$pdo  = get_db();

$stmt = $pdo->prepare('
    SELECT id, title, chart_data, created_at, updated_at
      FROM charts
     WHERE user_id = :user_id
     ORDER BY updated_at DESC, id DESC
');
$stmt->execute([':user_id' => $user['id']]);
$charts = $stmt->fetchAll();

// محاسبه تعداد عناوین هر چارت برای نمایش خلاصه
foreach ($charts as &$chart) {
    $decoded = json_decode((string)$chart['chart_data'], true);
    $nodeCount = (is_array($decoded) && isset($decoded['nodes']) && is_array($decoded['nodes']))
        ? count($decoded['nodes'])
        : 0;
    $chart['node_count'] = $nodeCount;
}
unset($chart);

$csrf = csrf_token();
?>
<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>پنل کاربری | سامانه طراحی چارت سازمانی</title>
    <link rel="stylesheet" href="assets/css/style.css">
</head>
<body>
    <header class="neu-navbar">
        <div class="container navbar-inner">
            <div class="navbar-brand">
                <div class="neu-icon-box">
                    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2">
                        <rect x="8" y="2" width="8" height="5" rx="1.5"></rect>
                        <rect x="2" y="16" width="7" height="5" rx="1.5"></rect>
                        <rect x="15" y="16" width="7" height="5" rx="1.5"></rect>
                        <path d="M12 7v4M5.5 16v-3a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v3"></path>
                    </svg>
                </div>
                <div>
                    <div class="brand-heading">سامانه طراحی چارت سازمانی</div>
                    <div class="brand-sub">مدیریت و ترسیم ساختار سازمانی</div>
                </div>
            </div>

            <div class="navbar-actions">
                <div class="neu-pill date-pill" title="تاریخ امروز هجری شمسی">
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

                <div class="neu-pill user-pill">
                    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M20 21a8 8 0 1 0-16 0"></path>
                        <circle cx="12" cy="7" r="4"></circle>
                    </svg>
                    <span><?= e($user['username']) ?></span>
                </div>

                <a href="logout.php" class="neu-btn neu-btn-sm neu-btn-danger" title="خروج از حساب کاربری">
                    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
                        <polyline points="16 17 21 12 16 7"></polyline>
                        <line x1="21" y1="12" x2="9" y2="12"></line>
                    </svg>
                    <span>خروج</span>
                </a>
            </div>
        </div>
    </header>

    <main class="container dashboard-layout">
        <!-- قسمت اول: ساخت چارت جدید -->
        <aside class="dashboard-create-col">
            <section class="neu-card create-hero-card">
                <div class="neu-circle hero-circle">
                    <svg viewBox="0 0 24 24" width="38" height="38" fill="none" stroke="currentColor" stroke-width="2">
                        <line x1="12" y1="5" x2="12" y2="19"></line>
                        <line x1="5" y1="12" x2="19" y2="12"></line>
                    </svg>
                </div>
                <h2 class="section-title">ساخت چارت جدید</h2>
                <p class="section-desc">
                    برای طراحی یک چارت سازمانی جدید، روی دکمه زیر کلیک کنید، عنوان چارت را وارد نمایید و وارد محیط طراحی شوید.
                </p>
                <button type="button" id="openCreateModalBtn" class="neu-btn neu-btn-primary neu-btn-lg neu-btn-block">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.3">
                        <line x1="12" y1="5" x2="12" y2="19"></line>
                        <line x1="5" y1="12" x2="19" y2="12"></line>
                    </svg>
                    <span>ساخت چارت</span>
                </button>

                <div class="neu-inset stats-mini-box">
                    <div class="stat-row">
                        <span>تعداد کل چارت‌های شما:</span>
                        <strong><?= e(to_persian_digits(count($charts))) ?> چارت</strong>
                    </div>
                    <div class="stat-row">
                        <span>تاریخ خورشیدی:</span>
                        <strong><?= e(jalali_today_numeric()) ?></strong>
                    </div>
                </div>
            </section>
        </aside>

        <!-- قسمت دوم: لیست چارت‌های ساخته‌شده قبلی با عنوان -->
        <section class="dashboard-list-col">
            <div class="neu-card charts-panel">
                <div class="panel-header">
                    <div>
                        <h2 class="section-title">چارت‌های ساخته‌شده قبلی</h2>
                        <p class="section-desc">فهرست چارت‌هایی که قبلاً طراحی و ذخیره کرده‌اید</p>
                    </div>
                    <span class="neu-badge"><?= e(to_persian_digits(count($charts))) ?> مورد</span>
                </div>

                <?php if (empty($charts)): ?>
                    <div class="neu-inset empty-state">
                        <div class="empty-icon">
                            <svg viewBox="0 0 24 24" width="44" height="44" fill="none" stroke="currentColor" stroke-width="1.7">
                                <rect x="8" y="2" width="8" height="5" rx="1.5"></rect>
                                <rect x="2" y="16" width="7" height="5" rx="1.5"></rect>
                                <rect x="15" y="16" width="7" height="5" rx="1.5"></rect>
                                <path d="M12 7v4M5.5 16v-3a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v3"></path>
                            </svg>
                        </div>
                        <h3>هنوز چارتی نساخته‌اید</h3>
                        <p>از بخش «ساخت چارت» اولین چارت سازمانی خود را ایجاد کنید.</p>
                        <button type="button" class="neu-btn neu-btn-primary" onclick="openCreateModal()">
                            ساخت اولین چارت
                        </button>
                    </div>
                <?php else: ?>
                    <div class="charts-grid" id="chartsGrid">
                        <?php foreach ($charts as $item): ?>
                            <article class="neu-card chart-item-card" data-chart-id="<?= (int)$item['id'] ?>">
                                <div class="chart-item-top">
                                    <div class="chart-item-icon neu-icon-box">
                                        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2">
                                            <rect x="8" y="2" width="8" height="5" rx="1.5"></rect>
                                            <rect x="2" y="16" width="7" height="5" rx="1.5"></rect>
                                            <rect x="15" y="16" width="7" height="5" rx="1.5"></rect>
                                            <path d="M12 7v4M5.5 16v-3a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v3"></path>
                                        </svg>
                                    </div>
                                    <span class="neu-badge badge-nodes">
                                        <?= e(to_persian_digits($item['node_count'])) ?> عنوان
                                    </span>
                                </div>

                                <h3 class="chart-item-title">
                                    <a href="editor.php?id=<?= (int)$item['id'] ?>">
                                        <?= e($item['title']) ?>
                                    </a>
                                </h3>

                                <div class="chart-item-meta">
                                    <div>
                                        <span>تاریخ ایجاد:</span>
                                        <strong><?= e(format_jalali_datetime($item['created_at'], false)) ?></strong>
                                    </div>
                                    <div>
                                        <span>آخرین ذخیره:</span>
                                        <strong><?= e(format_jalali_datetime($item['updated_at'], true)) ?></strong>
                                    </div>
                                </div>

                                <div class="chart-item-actions">
                                    <a href="editor.php?id=<?= (int)$item['id'] ?>" class="neu-btn neu-btn-primary neu-btn-sm">
                                        طراحی و مشاهده
                                    </a>
                                    <a href="editor.php?id=<?= (int)$item['id'] ?>&print=1" class="neu-btn neu-btn-sm" title="چاپ چارت در سایز A4 یا A3">
                                        چاپ
                                    </a>
                                    <button
                                        type="button"
                                        class="neu-btn neu-btn-sm neu-btn-danger"
                                        onclick="deleteChart(<?= (int)$item['id'] ?>, <?= e(json_encode($item['title'], JSON_UNESCAPED_UNICODE)) ?>)"
                                        title="حذف چارت"
                                    >
                                        حذف
                                    </button>
                                </div>
                            </article>
                        <?php endforeach; ?>
                    </div>
                <?php endif; ?>
            </div>
        </section>
    </main>

    <!-- پنجره پاپ‌آپ ساخت چارت جدید -->
    <div class="modal-backdrop" id="createChartModal" aria-hidden="true">
        <div class="neu-card modal-dialog" role="dialog" aria-modal="true" aria-labelledby="createModalTitle">
            <div class="modal-header">
                <h3 id="createModalTitle">ساخت چارت سازمانی جدید</h3>
                <button type="button" class="neu-icon-btn" onclick="closeCreateModal()" aria-label="بستن">
                    ✕
                </button>
            </div>
            <form id="createChartForm">
                <p class="modal-hint">عنوان چارت سازمانی مورد نظر خود را وارد کرده و روی دکمه «ایجاد» کلیک کنید:</p>
                <div class="form-group">
                    <label for="newChartTitle" class="form-label">عنوان چارت</label>
                    <div class="neu-input-wrap">
                        <input
                            type="text"
                            id="newChartTitle"
                            name="title"
                            class="neu-input"
                            placeholder="مثال: چارت سازمانی شرکت توسعه فناوری"
                            maxlength="200"
                            required
                        >
                    </div>
                </div>
                <div id="createModalError" class="neu-alert neu-alert-danger" style="display:none;"></div>

                <div class="modal-actions">
                    <button type="submit" id="submitCreateChartBtn" class="neu-btn neu-btn-primary">
                        ایجاد
                    </button>
                    <button type="button" class="neu-btn" onclick="closeCreateModal()">
                        انصراف
                    </button>
                </div>
            </form>
        </div>
    </div>

    <script>
        const CSRF_TOKEN = <?= json_encode($csrf) ?>;
        const modalEl = document.getElementById('createChartModal');
        const titleInput = document.getElementById('newChartTitle');
        const errorBox = document.getElementById('createModalError');
        const submitBtn = document.getElementById('submitCreateChartBtn');

        function openCreateModal() {
            errorBox.style.display = 'none';
            errorBox.textContent = '';
            titleInput.value = '';
            modalEl.classList.add('open');
            modalEl.setAttribute('aria-hidden', 'false');
            setTimeout(() => titleInput.focus(), 60);
        }

        function closeCreateModal() {
            modalEl.classList.remove('open');
            modalEl.setAttribute('aria-hidden', 'true');
        }

        document.getElementById('openCreateModalBtn').addEventListener('click', openCreateModal);

        modalEl.addEventListener('click', function (e) {
            if (e.target === modalEl) {
                closeCreateModal();
            }
        });

        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && modalEl.classList.contains('open')) {
                closeCreateModal();
            }
        });

        document.getElementById('createChartForm').addEventListener('submit', async function (e) {
            e.preventDefault();
            const title = titleInput.value.trim();
            if (!title) {
                errorBox.textContent = 'لطفاً عنوان چارت را وارد نمایید.';
                errorBox.style.display = 'block';
                titleInput.focus();
                return;
            }

            submitBtn.disabled = true;
            submitBtn.textContent = 'در حال ایجاد...';
            errorBox.style.display = 'none';

            try {
                const res = await fetch('api/charts.php', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-CSRF-Token': CSRF_TOKEN
                    },
                    body: JSON.stringify({
                        action: 'create',
                        title: title,
                        csrf_token: CSRF_TOKEN
                    })
                });
                const data = await res.json();
                if (!res.ok || !data.ok) {
                    throw new Error(data.error || 'خطا در ایجاد چارت');
                }
                window.location.href = data.redirect;
            } catch (err) {
                errorBox.textContent = err.message || 'خطا در ارتباط با سرور';
                errorBox.style.display = 'block';
                submitBtn.disabled = false;
                submitBtn.textContent = 'ایجاد';
            }
        });

        async function deleteChart(id, title) {
            if (!confirm('آیا از حذف چارت «' + title + '» اطمینان دارید؟')) {
                return;
            }
            try {
                const res = await fetch('api/charts.php', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-CSRF-Token': CSRF_TOKEN
                    },
                    body: JSON.stringify({
                        action: 'delete',
                        id: id,
                        csrf_token: CSRF_TOKEN
                    })
                });
                const data = await res.json();
                if (data.ok) {
                    window.location.reload();
                } else {
                    alert(data.error || 'خطا در حذف چارت');
                }
            } catch (err) {
                alert('خطا در ارتباط با سرور');
            }
        }
    </script>
</body>
</html>
