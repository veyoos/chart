<?php
require_once __DIR__ . '/includes/auth.php';
require_login();

$user    = current_user();
$pdo     = get_db();
$chartId = (int)($_GET['id'] ?? 0);

if ($chartId <= 0) {
    header('Location: dashboard.php');
    exit;
}

$stmt = $pdo->prepare('
    SELECT id, user_id, title, chart_data, created_at, updated_at
      FROM charts
     WHERE id = :id AND user_id = :user_id
     LIMIT 1
');
$stmt->execute([
    ':id'      => $chartId,
    ':user_id' => $user['id'],
]);
$chart = $stmt->fetch();

if (!$chart) {
    header('Location: dashboard.php');
    exit;
}

$decodedData = json_decode((string)$chart['chart_data'], true);
if (!is_array($decodedData)) {
    $decodedData = [
        'nodes'    => [],
        'edges'    => [],
        'viewport' => ['zoom' => 1, 'panX' => 0, 'panY' => 0],
    ];
}

$autoOpenPrint = isset($_GET['print']) && $_GET['print'] === '1';
$csrf          = csrf_token();
$todayLong     = jalali_today_long();
$todayNumeric  = jalali_today_numeric();
$lastSavedJal  = format_jalali_datetime($chart['updated_at'], true);
?>
<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>طراحی چارت: <?= e($chart['title']) ?></title>
    <link rel="stylesheet" href="assets/css/style.css">
    <style id="dynamicPrintPageStyle">
        @page {
            size: A4 landscape;
            margin: 8mm;
        }
    </style>
</head>
<body class="editor-body">
    <!-- نوار ابزار بالایی محیط طراحی (فقط در حالت نمایش صفحه، مخفی در چاپ) -->
    <header class="neu-navbar editor-header no-print">
        <div class="editor-header-inner">
            <div class="editor-brand-group">
                <a href="dashboard.php" class="neu-btn neu-btn-sm" title="بازگشت به لیست چارت‌ها">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2">
                        <polyline points="9 18 15 12 9 6"></polyline>
                    </svg>
                    <span>بازگشت به چارت‌ها</span>
                </a>

                <div class="chart-title-wrap neu-inset">
                    <span class="chart-title-label">عنوان چارت:</span>
                    <input
                        type="text"
                        id="chartTitleInput"
                        class="chart-title-inline"
                        value="<?= e($chart['title']) ?>"
                        maxlength="200"
                        title="برای ویرایش عنوان چارت کلیک کنید"
                    >
                </div>
            </div>

            <!-- ابزارهای اصلی طراحی -->
            <div class="editor-tools-group">
                <button type="button" id="createRootNodeBtn" class="neu-btn neu-btn-primary">
                    <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2.3">
                        <rect x="3" y="5" width="18" height="14" rx="4"></rect>
                        <line x1="12" y1="9" x2="12" y2="15"></line>
                        <line x1="9" y1="12" x2="15" y2="12"></line>
                    </svg>
                    <span>ساخت عنوان</span>
                </button>

                <button type="button" id="saveChartBtn" class="neu-btn neu-btn-success">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2">
                        <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path>
                        <polyline points="17 21 17 13 7 13 7 21"></polyline>
                        <polyline points="7 3 7 8 15 8"></polyline>
                    </svg>
                    <span>ذخیره چارت</span>
                </button>

                <button type="button" id="openPrintModalBtn" class="neu-btn">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2">
                        <polyline points="6 9 6 2 18 2 18 9"></polyline>
                        <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path>
                        <rect x="6" y="14" width="12" height="8"></rect>
                    </svg>
                    <span>چاپ چارت (A4 / A3)</span>
                </button>
            </div>

            <div class="editor-meta-group">
                <div class="neu-pill date-pill" title="تاریخ هجری شمسی">
                    <span><?= e($todayNumeric) ?></span>
                </div>
                <span class="save-status-badge neu-inset" id="saveStatusBadge">
                    آخرین ذخیره: <?= e($lastSavedJal) ?>
                </span>
            </div>
        </div>

        <!-- نوار ابزار فرعی: تنظیم طول و ارتفاع کادر انتخاب‌شده + بزرگنمایی + راهنما -->
        <div class="editor-subbar">
            <div class="subbar-right">
                <div class="inspector-controls" id="nodeInspector">
                    <span class="inspector-label" id="inspectorHint">
                        راهنما: با کلیک روی «ساخت عنوان» کادر بسازید؛ سپس روی هر کادر <strong>کلیک راست</strong> کنید تا «ساخت عنوان هم‌رده» یا «ساخت عنوان پایین‌رده» نمایش داده شود.
                    </span>

                    <div class="dimension-fields" id="dimensionFields" style="display:none;">
                        <span class="dim-badge">کادر انتخاب‌شده:</span>
                        <label class="dim-field">
                            <span>طول (عرض):</span>
                            <input type="number" id="nodeWidthInput" class="neu-input-mini" min="110" max="900" step="5">
                            <small>px</small>
                        </label>
                        <label class="dim-field">
                            <span>ارتفاع:</span>
                            <input type="number" id="nodeHeightInput" class="neu-input-mini" min="46" max="500" step="4">
                            <small>px</small>
                        </label>
                        <button type="button" id="autoFitWidthBtn" class="neu-btn neu-btn-xs" title="تنظیم خودکار طول کادر بر اساس طول متن عنوان">
                            تطبیق طول با متن
                        </button>
                        <button type="button" id="deleteSelectedBtn" class="neu-btn neu-btn-xs neu-btn-danger" title="حذف عنوان انتخاب‌شده">
                            حذف عنوان
                        </button>
                    </div>
                </div>
            </div>

            <div class="subbar-left">
                <div class="legend-items">
                    <span class="legend-item">
                        <i class="legend-line legend-sub"></i>
                        پایین‌رده
                    </span>
                    <span class="legend-item">
                        <i class="legend-line legend-peer"></i>
                        هم‌رده
                    </span>
                </div>

                <div class="zoom-controls neu-inset">
                    <button type="button" id="zoomInBtn" class="zoom-btn" title="بزرگنمایی">+</button>
                    <span id="zoomPercentLabel" class="zoom-label">۱۰۰٪</span>
                    <button type="button" id="zoomOutBtn" class="zoom-btn" title="کوچک‌نمایی">−</button>
                    <button type="button" id="zoomResetBtn" class="zoom-btn zoom-fit" title="نمایش کل چارت در صفحه طراحی">مرکز</button>
                </div>
            </div>
        </div>
    </header>

    <!-- بوم طراحی چارت سازمانی -->
    <main class="canvas-shell no-print" id="canvasShell">
        <div class="canvas-viewport neu-inset" id="canvasViewport">
            <div class="canvas-stage" id="canvasStage">
                <!-- لایه خطوط اتصال SVG -->
                <svg class="connections-layer" id="connectionsSvg" xmlns="http://www.w3.org/2000/svg">
                    <defs>
                        <marker id="arrowSubordinate" markerWidth="10" markerHeight="10" refX="7" refY="5" orient="auto" markerUnits="userSpaceOnUse">
                            <path d="M 1 1.5 L 8 5 L 1 8.5 z" fill="#4361ee"></path>
                        </marker>
                    </defs>
                    <g id="edgesGroup"></g>
                </svg>

                <!-- لایه کادرهای عنوان -->
                <div class="nodes-layer" id="nodesLayer"></div>
            </div>

            <!-- پیام راهنمای بوم خالی -->
            <div class="canvas-empty-hint" id="canvasEmptyHint">
                <div class="neu-card empty-hint-card">
                    <h3>محیط طراحی آماده است</h3>
                    <p>برای شروع، روی دکمه <strong>«ساخت عنوان»</strong> در نوار بالا کلیک کنید.</p>
                    <button type="button" class="neu-btn neu-btn-primary" onclick="document.getElementById('createRootNodeBtn').click()">
                        + ساخت اولین عنوان
                    </button>
                </div>
            </div>
        </div>
    </main>

    <!-- منوی کلیک راست اختصاصی روی کادر عنوان -->
    <div class="neu-card context-menu no-print" id="nodeContextMenu" role="menu" aria-hidden="true">
        <div class="context-menu-header" id="contextMenuTitle">افزودن عنوان مرتبط</div>
        <button type="button" class="context-menu-item" id="ctxCreatePeer" role="menuitem">
            <span class="ctx-dot ctx-dot-peer"></span>
            <span>ساخت عنوان هم‌رده</span>
        </button>
        <button type="button" class="context-menu-item" id="ctxCreateSubordinate" role="menuitem">
            <span class="ctx-dot ctx-dot-sub"></span>
            <span>ساخت عنوان پایین‌رده</span>
        </button>
        <div class="context-menu-divider"></div>
        <button type="button" class="context-menu-item" id="ctxEditTitle" role="menuitem">
            <span>ویرایش متن عنوان</span>
        </button>
        <button type="button" class="context-menu-item context-item-danger" id="ctxDeleteNode" role="menuitem">
            <span>حذف این عنوان</span>
        </button>
    </div>

    <!-- پنجره پاپ‌آپ تنظیمات چاپ A4 و A3 -->
    <div class="modal-backdrop no-print" id="printModal" aria-hidden="true">
        <div class="neu-card modal-dialog print-modal-dialog" role="dialog" aria-modal="true" aria-labelledby="printModalTitle">
            <div class="modal-header">
                <h3 id="printModalTitle">چاپ چارت سازمانی (نمایش کامل در یک صفحه)</h3>
                <button type="button" class="neu-icon-btn" id="closePrintModalBtn" aria-label="بستن">✕</button>
            </div>

            <div class="print-options-grid">
                <div class="form-group">
                    <label class="form-label">انتخاب سایز کاغذ</label>
                    <div class="neu-radio-group">
                        <label class="neu-radio-card active" id="sizeCardA4">
                            <input type="radio" name="paperSize" value="A4" checked>
                            <strong>سایز A4</strong>
                            <small>۲۹۷ × ۲۱۰ میلی‌متر</small>
                        </label>
                        <label class="neu-radio-card" id="sizeCardA3">
                            <input type="radio" name="paperSize" value="A3">
                            <strong>سایز A3</strong>
                            <small>۴۲۰ × ۲۹۷ میلی‌متر</small>
                        </label>
                    </div>
                </div>

                <div class="form-group">
                    <label class="form-label">جهت صفحه چاپ</label>
                    <div class="neu-radio-group">
                        <label class="neu-radio-card active" id="orientCardLandscape">
                            <input type="radio" name="paperOrientation" value="landscape" checked>
                            <strong>افقی (Landscape)</strong>
                            <small>مناسب چارت‌های عریض</small>
                        </label>
                        <label class="neu-radio-card" id="orientCardPortrait">
                            <input type="radio" name="paperOrientation" value="portrait">
                            <strong>عمودی (Portrait)</strong>
                            <small>مناسب چارت‌های مرتفع</small>
                        </label>
                    </div>
                </div>
            </div>

            <div class="print-preview-box neu-inset">
                <div class="print-preview-caption">پیش‌نمایش جایگیری کامل چارت در صفحه انتخابی:</div>
                <div class="print-preview-stage" id="printPreviewStage"></div>
            </div>

            <div class="modal-actions">
                <button type="button" id="confirmPrintBtn" class="neu-btn neu-btn-primary">
                    چاپ چارت
                </button>
                <button type="button" id="cancelPrintBtn" class="neu-btn">
                    بستن
                </button>
            </div>
        </div>
    </div>

    <!-- اعلان ذخیره (Toast) -->
    <div class="neu-toast no-print" id="editorToast" role="status" aria-live="polite"></div>

    <!-- المان مخفی اندازه‌گیری دقیق طول متن با فونت BYekan -->
    <span id="textMeasureSpan" class="text-measure-span" aria-hidden="true"></span>

    <!-- خروجی اختصاصی تک‌صفحه‌ای هنگام چاپ (A4 / A3) -->
    <section class="print-only-sheet" id="printOnlySheet" aria-hidden="true">
        <div class="print-sheet-header">
            <h1 class="print-chart-title" id="printSheetTitle"><?= e($chart['title']) ?></h1>
            <div class="print-chart-meta">
                <span>تاریخ چاپ: <?= e($todayLong) ?> (<?= e($todayNumeric) ?>)</span>
                <span id="printSheetSizeBadge">سایز کاغذ: A4</span>
            </div>
        </div>
        <div class="print-sheet-body" id="printSheetBody"></div>
    </section>

    <script>
        window.CHART_BOOT = {
            chartId: <?= (int)$chart['id'] ?>,
            chartTitle: <?= json_encode($chart['title'], JSON_UNESCAPED_UNICODE) ?>,
            initialData: <?= json_encode($decodedData, JSON_UNESCAPED_UNICODE) ?>,
            csrfToken: <?= json_encode($csrf) ?>,
            autoOpenPrint: <?= $autoOpenPrint ? 'true' : 'false' ?>,
            jalaliToday: <?= json_encode($todayNumeric, JSON_UNESCAPED_UNICODE) ?>
        };
    </script>
    <script src="assets/js/editor.js"></script>
</body>
</html>
