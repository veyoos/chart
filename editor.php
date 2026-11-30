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

        <!-- نوار ابزار فرعی: انتخاب فونت و سایز + ویرایش کادر یا خط اتصال + بزرگنمایی -->
        <div class="editor-subbar">
            <div class="subbar-right">
                <!-- انتخاب فونت و سایز فونت -->
                <div class="font-toolbar-group" title="انتخاب فونت و سایز متن عنوان‌ها">
                    <label for="fontFamilySelect">
                        <span>فونت:</span>
                        <select id="fontFamilySelect" class="neu-select-mini">
                            <option value="BYekan">B Yekan (یکان)</option>
                            <option value="BNazanin">B Nazanin (نازنین)</option>
                            <option value="BZar">B Zar (زر)</option>
                            <option value="BTitr">B Titr (تیتر)</option>
                            <option value="BMitra">B Mitra (میترا)</option>
                            <option value="BLotus">B Lotus (لوتوس)</option>
                            <option value="BRoya">B Roya (رویا)</option>
                            <option value="BHoma">B Homa (هما)</option>
                            <option value="BTraffic">B Traffic (ترافیک)</option>
                            <option value="Tahoma">Tahoma (تاهوما)</option>
                        </select>
                    </label>

                    <label for="fontSizeSelect">
                        <span>سایز:</span>
                        <select id="fontSizeSelect" class="neu-select-mini">
                            <option value="12">۱۲</option>
                            <option value="14">۱۴</option>
                            <option value="16" selected>۱۶</option>
                            <option value="18">۱۸</option>
                            <option value="20">۲۰</option>
                            <option value="22">۲۲</option>
                            <option value="24">۲۴</option>
                            <option value="28">۲۸</option>
                            <option value="32">۳۲</option>
                            <option value="36">۳۶</option>
                        </select>
                    </label>

                    <button type="button" id="fontSizeUpBtn" class="zoom-btn" title="افزایش سایز فونت">A+</button>
                    <button type="button" id="fontSizeDownBtn" class="zoom-btn" title="کاهش سایز فونت">A−</button>
                    <button type="button" id="applyFontAllBtn" class="neu-btn neu-btn-xs" title="اعمال این فونت و سایز به تمام عناوین چارت">
                        اعمال به همه
                    </button>
                </div>

                <span class="subbar-divider"></span>

                <div class="inspector-controls" id="nodeInspector">
                    <span class="inspector-label" id="inspectorHint">
                        روی کادر <strong>کلیک راست</strong> کنید (هم‌رده / پایین‌رده) | برای ویرایش <strong>خط اتصال</strong> روی خط کلیک کنید.
                    </span>

                    <!-- ابزار ویرایش کادر انتخاب‌شده -->
                    <div class="dimension-fields" id="dimensionFields" style="display:none;">
                        <span class="dim-badge">کادر انتخاب‌شده:</span>
                        <label class="dim-field">
                            <span>طول:</span>
                            <input type="number" id="nodeWidthInput" class="neu-input-mini" min="110" max="900" step="5">
                            <small>px</small>
                        </label>
                        <label class="dim-field">
                            <span>ارتفاع:</span>
                            <input type="number" id="nodeHeightInput" class="neu-input-mini" min="46" max="500" step="4">
                            <small>px</small>
                        </label>
                        <button type="button" id="autoFitWidthBtn" class="neu-btn neu-btn-xs" title="تنظیم خودکار طول کادر بر اساس طول متن عنوان">
                            تطبیق با متن
                        </button>
                        <button type="button" id="deleteSelectedBtn" class="neu-btn neu-btn-xs neu-btn-danger" title="حذف عنوان انتخاب‌شده">
                            حذف عنوان
                        </button>
                    </div>

                    <!-- ابزار ویرایش خط اتصال انتخاب‌شده (جابجایی به چپ و راست + کوتاه و بلند کردن خط) -->
                    <div class="edge-inspector-fields" id="edgeInspectorFields" style="display:none;">
                        <span class="edge-badge">ویرایش خط:</span>
                        <button type="button" id="edgeMoveRightBtn" class="neu-btn neu-btn-xs" title="جابجایی خط به سمت راست">
                            → راست
                        </button>
                        <button type="button" id="edgeMoveLeftBtn" class="neu-btn neu-btn-xs" title="جابجایی خط به سمت چپ">
                            چپ ←
                        </button>
                        <button type="button" id="edgeShorterBtn" class="neu-btn neu-btn-xs" title="کوتاه‌تر کردن طول خط">
                            − کوتاه‌تر
                        </button>
                        <button type="button" id="edgeLongerBtn" class="neu-btn neu-btn-xs" title="بلندتر کردن طول خط">
                            + بلندتر
                        </button>
                        <label class="dim-field" title="طول فعلی خط اتصال به پیکسل">
                            <span>طول خط:</span>
                            <input type="number" id="edgeLengthInput" class="neu-input-mini" min="16" max="1500" step="8">
                            <small>px</small>
                        </label>
                        <label class="dim-field" title="نوع نمایش خط">
                            <select id="edgeStyleSelect" class="neu-select-mini">
                                <option value="auto">خودکار</option>
                                <option value="solid">ممتد</option>
                                <option value="dashed">خط‌چین</option>
                            </select>
                        </label>
                        <button type="button" id="edgeResetBtn" class="neu-btn neu-btn-xs" title="بازگرداندن مسیر خط به حالت پیش‌فرض">
                            بازنشانی خط
                        </button>
                        <button type="button" id="edgeDeleteBtn" class="neu-btn neu-btn-xs neu-btn-danger" title="حذف این خط اتصال">
                            حذف خط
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
                        <marker id="arrowSubordinateSelected" markerWidth="10" markerHeight="10" refX="7" refY="5" orient="auto" markerUnits="userSpaceOnUse">
                            <path d="M 1 1.5 L 8 5 L 1 8.5 z" fill="#e67700"></path>
                        </marker>
                    </defs>
                    <g id="edgesGroup"></g>
                </svg>

                <!-- لایه کادرهای عنوان -->
                <div class="nodes-layer" id="nodesLayer"></div>

                <!-- لایه دستگیره‌های ویرایش خط اتصال انتخاب‌شده و خط پیش‌نمایش رسم خط -->
                <svg class="edge-handles-layer" id="edgeHandlesSvg" xmlns="http://www.w3.org/2000/svg">
                    <path id="tempLinkingPath" d="" fill="none" stroke="#f59f00" stroke-width="2.6" stroke-dasharray="6 5" style="display:none;pointer-events:none;"></path>
                    <g id="edgeHandlesGroup"></g>
                </svg>
            </div>

            <!-- نوار راهنمای حالت رسم خط بین دو عنوان -->
            <div class="neu-card linking-mode-banner" id="linkingModeBanner" style="display:none;">
                <span class="linking-pulse-dot"></span>
                <span id="linkingBannerText">حالت رسم خط: اکنون روی عنوان بعدی (مقصد) کلیک کنید...</span>
                <button type="button" id="cancelLinkingBtn" class="neu-btn neu-btn-xs neu-btn-danger">انصراف</button>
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
        <div class="context-menu-header" id="contextMenuTitle">عملیات عنوان</div>
        <button type="button" class="context-menu-item" id="ctxCreatePeer" role="menuitem">
            <span class="ctx-dot ctx-dot-peer"></span>
            <span>ساخت عنوان هم‌رده</span>
        </button>
        <button type="button" class="context-menu-item" id="ctxCreateSubordinate" role="menuitem">
            <span class="ctx-dot ctx-dot-sub"></span>
            <span>ساخت عنوان پایین‌رده</span>
        </button>
        <button type="button" class="context-menu-item" id="ctxDrawLine" role="menuitem">
            <span class="ctx-dot ctx-dot-draw"></span>
            <span>رسم خط</span>
        </button>
        <div class="context-menu-divider"></div>
        <button type="button" class="context-menu-item" id="ctxEditTitle" role="menuitem">
            <span>ویرایش متن عنوان</span>
        </button>
        <button type="button" class="context-menu-item context-item-danger" id="ctxDeleteNode" role="menuitem">
            <span>حذف این عنوان</span>
        </button>
    </div>

    <!-- پنجره پاپ‌آپ پرسش نوع خط اتصال (هم‌رده یا پایین‌رده) هنگام رسم خط -->
    <div class="modal-backdrop no-print" id="relationTypeModal" aria-hidden="true">
        <div class="neu-card modal-dialog relation-modal-dialog" role="dialog" aria-modal="true" aria-labelledby="relationModalTitle">
            <div class="modal-header">
                <h3 id="relationModalTitle">انتخاب نوع خط اتصال</h3>
                <button type="button" class="neu-icon-btn" id="closeRelationModalBtn" aria-label="بستن">✕</button>
            </div>
            <p class="modal-hint" id="relationModalDesc">
                خط اتصال بین این دو عنوان به چه صورت رسم شود؟
            </p>
            <div class="relation-choice-grid">
                <button type="button" class="neu-card relation-choice-btn" id="chooseRelationPeerBtn">
                    <span class="relation-line-preview preview-peer"></span>
                    <strong>عنوان هم‌رده</strong>
                    <small>اتصال افقی هم‌سطح</small>
                </button>
                <button type="button" class="neu-card relation-choice-btn" id="chooseRelationSubordinateBtn">
                    <span class="relation-line-preview preview-sub"></span>
                    <strong>عنوان پایین‌رده</strong>
                    <small>اتصال سلسله‌مراتبی پایین‌رده</small>
                </button>
            </div>
            <div class="modal-actions">
                <button type="button" class="neu-btn" id="cancelRelationModalBtn">انصراف</button>
            </div>
        </div>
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
