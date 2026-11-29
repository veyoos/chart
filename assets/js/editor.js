/**
 * موتور تعاملی طراحی چارت سازمانی
 * قابلیت‌ها:
 * - ساخت عنوان (مستطیل با لبه‌های گرد) و تغییر خودکار طول با متن عنوان
 * - قابلیت تنظیم دستی طول (عرض) و ارتفاع از طریق دستگیره‌ها و نوار ابزار
 * - منوی کلیک راست روی هر کادر با دو گزینه اصلی: ساخت عنوان هم‌رده / ساخت عنوان پایین‌رده
 * - اتصال خودکار با خط متناسب با نوع ارتباط (هم‌رده یا پایین‌رده)
 * - جابجایی آزادانه کادرها در تمام جهات بدون قطع شدن خطوط اتصال
 * - ذخیره چارت در دیتابیس MySQL (phpMyAdmin)
 * - چاپ کل چارت در یک صفحه کامل در دو سایز A4 و A3
 */

(function () {
    'use strict';

    const boot = window.CHART_BOOT || {};
    const CHART_ID = boot.chartId || 0;
    const CSRF_TOKEN = boot.csrfToken || '';

    const MIN_NODE_WIDTH = 150;
    const MIN_NODE_HEIGHT = 56;
    const DEFAULT_NODE_HEIGHT = 62;
    const TEXT_HORIZONTAL_PADDING = 52;

    // وضعیت داده‌های چارت
    const state = {
        nodes: [],
        edges: [],
        viewport: {
            zoom: 1,
            panX: 0,
            panY: 0
        },
        selectedNodeId: null,
        editingNodeId: null,
        contextNodeId: null,
        dirty: false,
        saving: false
    };

    // المان‌های کلیدی DOM
    const canvasViewport = document.getElementById('canvasViewport');
    const canvasStage = document.getElementById('canvasStage');
    const nodesLayer = document.getElementById('nodesLayer');
    const edgesGroup = document.getElementById('edgesGroup');
    const emptyHint = document.getElementById('canvasEmptyHint');
    const textMeasureSpan = document.getElementById('textMeasureSpan');
    const chartTitleInput = document.getElementById('chartTitleInput');
    const createRootNodeBtn = document.getElementById('createRootNodeBtn');
    const saveChartBtn = document.getElementById('saveChartBtn');
    const saveStatusBadge = document.getElementById('saveStatusBadge');
    const toastEl = document.getElementById('editorToast');

    // المان‌های بازرس ابعاد
    const inspectorHint = document.getElementById('inspectorHint');
    const dimensionFields = document.getElementById('dimensionFields');
    const nodeWidthInput = document.getElementById('nodeWidthInput');
    const nodeHeightInput = document.getElementById('nodeHeightInput');
    const autoFitWidthBtn = document.getElementById('autoFitWidthBtn');
    const deleteSelectedBtn = document.getElementById('deleteSelectedBtn');

    // المان‌های بزرگنمایی
    const zoomInBtn = document.getElementById('zoomInBtn');
    const zoomOutBtn = document.getElementById('zoomOutBtn');
    const zoomResetBtn = document.getElementById('zoomResetBtn');
    const zoomPercentLabel = document.getElementById('zoomPercentLabel');

    // المان‌های منوی کلیک راست
    const contextMenu = document.getElementById('nodeContextMenu');
    const ctxCreatePeer = document.getElementById('ctxCreatePeer');
    const ctxCreateSubordinate = document.getElementById('ctxCreateSubordinate');
    const ctxEditTitle = document.getElementById('ctxEditTitle');
    const ctxDeleteNode = document.getElementById('ctxDeleteNode');

    // المان‌های چاپ A4 و A3
    const openPrintModalBtn = document.getElementById('openPrintModalBtn');
    const printModal = document.getElementById('printModal');
    const closePrintModalBtn = document.getElementById('closePrintModalBtn');
    const cancelPrintBtn = document.getElementById('cancelPrintBtn');
    const confirmPrintBtn = document.getElementById('confirmPrintBtn');
    const printPreviewStage = document.getElementById('printPreviewStage');
    const printSheetBody = document.getElementById('printSheetBody');
    const printSheetTitle = document.getElementById('printSheetTitle');
    const printSheetSizeBadge = document.getElementById('printSheetSizeBadge');
    const dynamicPrintPageStyle = document.getElementById('dynamicPrintPageStyle');

    const nodeDomMap = new Map();

    // تبدیل ارقام انگلیسی به فارسی برای نمایش در رابط کاربری
    function toPersianDigits(val) {
        const fa = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
        return String(val).replace(/\d/g, (d) => fa[Number(d)]);
    }

    // تولید شناسه یکتا
    function uid(prefix) {
        return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
    }

    // نمایش پیام اعلان (Toast)
    let toastTimer = null;
    function showToast(msg, isError = false) {
        if (!toastEl) return;
        toastEl.textContent = msg;
        toastEl.classList.toggle('toast-error', !!isError);
        toastEl.classList.add('visible');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
            toastEl.classList.remove('visible');
        }, 3000);
    }

    function markDirty() {
        state.dirty = true;
        if (saveStatusBadge) {
            saveStatusBadge.textContent = 'تغییرات ذخیره نشده *';
            saveStatusBadge.classList.add('unsaved');
        }
    }

    // اندازه‌گیری طول پیکسلی متن عنوان با فونت BYekan
    function measureTitleWidth(text) {
        const sample = (text && text.trim() !== '') ? text : 'عنوان جدید';
        const lines = sample.split('\n');
        let maxPx = 0;
        for (const line of lines) {
            textMeasureSpan.textContent = line || ' ';
            const w = textMeasureSpan.getBoundingClientRect().width;
            if (w > maxPx) maxPx = w;
        }
        return Math.max(MIN_NODE_WIDTH, Math.ceil(maxPx + TEXT_HORIZONTAL_PADDING));
    }

    function measureTitleMinHeight(text) {
        const lines = (text || ' ').split('\n').length;
        return Math.max(MIN_NODE_HEIGHT, 34 + lines * 26);
    }

    function getNodeById(id) {
        return state.nodes.find((n) => n.id === id) || null;
    }

    // بررسی همپوشانی دو مستطیل برای جلوگیری از افتادن کادر جدید روی کادرهای قبلی
    function rectsOverlap(a, b, gap = 22) {
        return !(
            a.x + a.width + gap <= b.x ||
            b.x + b.width + gap <= a.x ||
            a.y + a.height + gap <= b.y ||
            b.y + b.height + gap <= a.y
        );
    }

    function findNonOverlappingSpot(initialX, initialY, width, height, direction) {
        let candidate = { x: Math.round(initialX), y: Math.round(initialY), width, height };
        let safety = 0;
        while (state.nodes.some((n) => rectsOverlap(candidate, n, 20)) && safety < 60) {
            if (direction === 'horizontal-rtl') {
                // ابتدا سمت چپ، سپس پله‌ای چپ/راست
                candidate.x -= (width + 44);
            } else if (direction === 'horizontal-ltr') {
                candidate.x += (width + 44);
            } else {
                // برای پایین‌رده‌ها، چیدمان افقی کنار سایر پایین‌رده‌ها
                const step = (safety % 2 === 0 ? -1 : 1) * Math.ceil((safety + 1) / 2) * (width + 44);
                candidate.x = Math.round(initialX + step);
            }
            safety++;
        }
        return { x: candidate.x, y: candidate.y };
    }

    // اعمال تبدیل بزرگنمایی و جابجایی بوم
    function updateViewportTransform() {
        const { panX, panY, zoom } = state.viewport;
        canvasStage.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom})`;
        const pct = Math.round(zoom * 100);
        zoomPercentLabel.textContent = toPersianDigits(pct) + '٪';
    }

    function updateEmptyHint() {
        if (emptyHint) {
            emptyHint.style.display = state.nodes.length === 0 ? 'flex' : 'none';
        }
    }

    // به‌روزرسانی نوار ابعاد هنگام انتخاب کادر
    function updateInspector() {
        const node = getNodeById(state.selectedNodeId);
        if (!node) {
            inspectorHint.style.display = 'inline';
            dimensionFields.style.display = 'none';
            return;
        }
        inspectorHint.style.display = 'none';
        dimensionFields.style.display = 'inline-flex';
        if (document.activeElement !== nodeWidthInput) {
            nodeWidthInput.value = Math.round(node.width);
        }
        if (document.activeElement !== nodeHeightInput) {
            nodeHeightInput.value = Math.round(node.height);
        }
    }

    function selectNode(nodeId) {
        if (state.selectedNodeId === nodeId) {
            updateInspector();
            return;
        }
        state.selectedNodeId = nodeId;
        for (const [id, dom] of nodeDomMap.entries()) {
            dom.el.classList.toggle('selected', id === nodeId);
        }
        updateInspector();
    }

    // ورود به حالت ویرایش متن داخل کادر
    function startEditingNode(nodeId, selectAll = false) {
        const node = getNodeById(nodeId);
        const dom = nodeDomMap.get(nodeId);
        if (!node || !dom) return;

        selectNode(nodeId);
        state.editingNodeId = nodeId;
        dom.el.classList.add('editing');
        dom.editor.value = node.text;
        dom.editor.style.display = 'block';
        dom.label.style.visibility = 'hidden';

        setTimeout(() => {
            dom.editor.focus();
            if (selectAll) {
                dom.editor.select();
            } else {
                const len = dom.editor.value.length;
                dom.editor.setSelectionRange(len, len);
            }
        }, 15);
    }

    function finishEditingNode(nodeId) {
        if (!nodeId) return;
        const node = getNodeById(nodeId);
        const dom = nodeDomMap.get(nodeId);
        if (!node || !dom) return;

        const trimmed = dom.editor.value.trim();
        node.text = trimmed !== '' ? trimmed : 'بدون عنوان';
        dom.label.textContent = node.text;
        dom.editor.style.display = 'none';
        dom.label.style.visibility = 'visible';
        dom.el.classList.remove('editing');

        if (state.editingNodeId === nodeId) {
            state.editingNodeId = null;
        }

        syncNodeAutoDimensions(node);
        syncNodeDomPositionAndSize(node);
        renderEdges();
        updateInspector();
    }

    // همگام‌سازی طول مستطیل با طول متن عنوان
    function syncNodeAutoDimensions(node) {
        const neededW = measureTitleWidth(node.text);
        const neededH = measureTitleMinHeight(node.text);

        if (node.customWidth == null) {
            // تغییر خودکار طول مستطیل متناسب با طول عنوان (هم افزایش و هم کاهش)
            const centerX = node.x + node.width / 2;
            node.width = neededW;
            node.x = Math.round(centerX - node.width / 2);
        } else if (neededW > node.width) {
            // اگر کاربر طول دستی داده ولی متن طولانی‌تر شد، مستطیل باز هم بزرگ شود تا متن بیرون نزند
            node.width = neededW;
            node.customWidth = neededW;
        }

        if (neededH > node.height) {
            node.height = neededH;
        }
    }

    function syncNodeDomPositionAndSize(node) {
        const dom = nodeDomMap.get(node.id);
        if (!dom) return;
        dom.el.style.transform = `translate(${node.x}px, ${node.y}px)`;
        dom.el.style.width = `${node.width}px`;
        dom.el.style.height = `${node.height}px`;
        dom.label.textContent = node.text;
    }

    // ایجاد المان DOM برای هر کادر مستطیلی با لبه‌های گرد
    function mountNodeDom(node) {
        const el = document.createElement('div');
        el.className = 'chart-node';
        el.dataset.nodeId = node.id;

        const label = document.createElement('div');
        label.className = 'node-title-label';
        label.textContent = node.text;

        const editor = document.createElement('textarea');
        editor.className = 'node-title-editor';
        editor.rows = 1;
        editor.dir = 'rtl';
        editor.value = node.text;
        editor.placeholder = 'عنوان را وارد کنید...';
        editor.style.display = 'none';

        // دکمه منوی سریع (علاوه بر کلیک راست، برای راحتی بیشتر در صفحات لمسی)
        const quickMenuBtn = document.createElement('button');
        quickMenuBtn.type = 'button';
        quickMenuBtn.className = 'node-quick-menu-btn';
        quickMenuBtn.title = 'منوی ساخت عنوان هم‌رده / پایین‌رده (کلیک راست)';
        quickMenuBtn.textContent = '⋮';

        // دستگیره‌های تغییر طول و ارتفاع (چپ، راست، پایین، گوشه‌ها)
        const handleE = document.createElement('span');
        handleE.className = 'resize-handle resize-e';
        handleE.dataset.resize = 'e';
        handleE.title = 'تغییر طول کادر';

        const handleW = document.createElement('span');
        handleW.className = 'resize-handle resize-w';
        handleW.dataset.resize = 'w';
        handleW.title = 'تغییر طول کادر';

        const handleS = document.createElement('span');
        handleS.className = 'resize-handle resize-s';
        handleS.dataset.resize = 's';
        handleS.title = 'تغییر ارتفاع کادر';

        const handleSE = document.createElement('span');
        handleSE.className = 'resize-handle resize-se';
        handleSE.dataset.resize = 'se';
        handleSE.title = 'تغییر طول و ارتفاع';

        const handleSW = document.createElement('span');
        handleSW.className = 'resize-handle resize-sw';
        handleSW.dataset.resize = 'sw';
        handleSW.title = 'تغییر طول و ارتفاع';

        el.appendChild(label);
        el.appendChild(editor);
        el.appendChild(quickMenuBtn);
        el.appendChild(handleE);
        el.appendChild(handleW);
        el.appendChild(handleS);
        el.appendChild(handleSE);
        el.appendChild(handleSW);

        nodesLayer.appendChild(el);
        nodeDomMap.set(node.id, { el, label, editor });
        syncNodeDomPositionAndSize(node);

        // رویداد تغییر متن لحظه‌ای -> تغییر طول مستطیل با طول عنوان در لحظه تایپ
        editor.addEventListener('input', () => {
            node.text = editor.value;
            syncNodeAutoDimensions(node);
            syncNodeDomPositionAndSize(node);
            renderEdges();
            updateInspector();
            markDirty();
        });

        editor.addEventListener('keydown', (e) => {
            e.stopPropagation();
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                finishEditingNode(node.id);
            } else if (e.key === 'Escape') {
                e.preventDefault();
                finishEditingNode(node.id);
            }
        });

        editor.addEventListener('blur', () => {
            if (state.editingNodeId === node.id) {
                finishEditingNode(node.id);
            }
        });

        editor.addEventListener('pointerdown', (e) => {
            e.stopPropagation();
        });

        // کلیک راست روی کادر -> نمایش گزینه‌های ساخت عنوان هم‌رده و پایین‌رده
        el.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (state.editingNodeId && state.editingNodeId !== node.id) {
                finishEditingNode(state.editingNodeId);
            }
            selectNode(node.id);
            openContextMenu(node.id, e.clientX, e.clientY);
        });

        quickMenuBtn.addEventListener('pointerdown', (e) => {
            e.stopPropagation();
        });
        quickMenuBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            selectNode(node.id);
            const rect = quickMenuBtn.getBoundingClientRect();
            openContextMenu(node.id, rect.left, rect.bottom + 4);
        });

        // دابل‌کلیک برای ویرایش متن
        el.addEventListener('dblclick', (e) => {
            if (e.target.dataset && e.target.dataset.resize) return;
            e.preventDefault();
            e.stopPropagation();
            hideContextMenu();
            startEditingNode(node.id, false);
        });

        // جابجایی آزاد کادر یا تغییر طول و ارتفاع با ماوس / لمس
        el.addEventListener('pointerdown', (e) => {
            if (e.button !== 0) return;
            hideContextMenu();

            const resizeDir = e.target.dataset ? e.target.dataset.resize : null;
            if (resizeDir) {
                e.preventDefault();
                e.stopPropagation();
                if (state.editingNodeId) finishEditingNode(state.editingNodeId);
                selectNode(node.id);
                beginNodeResize(e, node, resizeDir);
                return;
            }

            if (state.editingNodeId === node.id) {
                return;
            }
            if (state.editingNodeId && state.editingNodeId !== node.id) {
                finishEditingNode(state.editingNodeId);
            }

            e.preventDefault();
            e.stopPropagation();
            selectNode(node.id);
            beginNodeDragOrClickEdit(e, node);
        });
    }

    // جابجایی آزاد کادر در تمام جهات + کلیک ساده برای ویرایش سریع عنوان
    function beginNodeDragOrClickEdit(startEvent, node) {
        const startClientX = startEvent.clientX;
        const startClientY = startEvent.clientY;
        const origX = node.x;
        const origY = node.y;
        const clickedLabel = startEvent.target.classList.contains('node-title-label');
        let moved = false;

        const dom = nodeDomMap.get(node.id);
        if (dom) dom.el.classList.add('dragging');

        function onPointerMove(ev) {
            const dxScreen = ev.clientX - startClientX;
            const dyScreen = ev.clientY - startClientY;
            if (!moved && Math.hypot(dxScreen, dyScreen) < 4) {
                return;
            }
            moved = true;
            const dx = dxScreen / state.viewport.zoom;
            const dy = dyScreen / state.viewport.zoom;
            node.x = Math.round(origX + dx);
            node.y = Math.round(origY + dy);
            syncNodeDomPositionAndSize(node);
            // به‌روزرسانی آنی خطوط متصل بدون قطع شدن
            renderEdges();
        }

        function onPointerUp() {
            window.removeEventListener('pointermove', onPointerMove);
            window.removeEventListener('pointerup', onPointerUp);
            if (dom) dom.el.classList.remove('dragging');

            if (moved) {
                markDirty();
            } else if (clickedLabel) {
                startEditingNode(node.id, false);
            }
        }

        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUp);
    }

    // تغییر دستی طول و ارتفاع کادر توسط دستگیره‌های کنار و گوشه
    function beginNodeResize(startEvent, node, dir) {
        const startClientX = startEvent.clientX;
        const startClientY = startEvent.clientY;
        const origX = node.x;
        const origW = node.width;
        const origH = node.height;

        function onPointerMove(ev) {
            const dx = (ev.clientX - startClientX) / state.viewport.zoom;
            const dy = (ev.clientY - startClientY) / state.viewport.zoom;

            if (dir.includes('e')) {
                const newW = Math.max(110, Math.round(origW + dx));
                node.width = newW;
                node.customWidth = newW;
            }
            if (dir.includes('w')) {
                const newW = Math.max(110, Math.round(origW - dx));
                node.x = Math.round(origX + (origW - newW));
                node.width = newW;
                node.customWidth = newW;
            }
            if (dir.includes('s')) {
                const minH = measureTitleMinHeight(node.text);
                node.height = Math.max(46, Math.min(500, Math.max(minH - 8, Math.round(origH + dy))));
            }

            syncNodeDomPositionAndSize(node);
            renderEdges();
            updateInspector();
            markDirty();
        }

        function onPointerUp() {
            window.removeEventListener('pointermove', onPointerMove);
            window.removeEventListener('pointerup', onPointerUp);
        }

        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUp);
    }

    // محاسبه مسیر خمیده با گوشه‌های نرم بین دو نقطه
    function buildRoundedOrthogonalPath(x1, y1, x2, y2, mode) {
        if (mode === 'vertical') {
            const midY = (y1 + y2) / 2;
            const dx = x2 - x1;
            const dy1 = midY - y1;
            const dy2 = y2 - midY;
            const r = Math.min(12, Math.abs(dx) / 2, Math.abs(dy1), Math.abs(dy2));
            if (r < 2) {
                return `M ${x1} ${y1} L ${x1} ${midY} L ${x2} ${midY} L ${x2} ${y2}`;
            }
            const sx = dx >= 0 ? 1 : -1;
            const sy1 = dy1 >= 0 ? 1 : -1;
            const sy2 = dy2 >= 0 ? 1 : -1;
            return [
                `M ${x1} ${y1}`,
                `L ${x1} ${midY - sy1 * r}`,
                `Q ${x1} ${midY} ${x1 + sx * r} ${midY}`,
                `L ${x2 - sx * r} ${midY}`,
                `Q ${x2} ${midY} ${x2} ${midY + sy2 * r}`,
                `L ${x2} ${y2}`
            ].join(' ');
        } else {
            const midX = (x1 + x2) / 2;
            const dy = y2 - y1;
            const dx1 = midX - x1;
            const dx2 = x2 - midX;
            const r = Math.min(12, Math.abs(dy) / 2, Math.abs(dx1), Math.abs(dx2));
            if (r < 2) {
                return `M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`;
            }
            const sy = dy >= 0 ? 1 : -1;
            const sx1 = dx1 >= 0 ? 1 : -1;
            const sx2 = dx2 >= 0 ? 1 : -1;
            return [
                `M ${x1} ${y1}`,
                `L ${midX - sx1 * r} ${y1}`,
                `Q ${midX} ${y1} ${midX} ${y1 + sy * r}`,
                `L ${midX} ${y2 - sy * r}`,
                `Q ${midX} ${y2} ${midX + sx2 * r} ${y2}`,
                `L ${x2} ${y2}`
            ].join(' ');
        }
    }

    // محاسبه هوشمند نقاط اتصال خط بین دو کادر (پشتیبانی کامل از جابجایی آزاد در هر زاویه)
    function computeEdgeGeometry(fromNode, toNode, type) {
        const fcx = fromNode.x + fromNode.width / 2;
        const fcy = fromNode.y + fromNode.height / 2;
        const tcx = toNode.x + toNode.width / 2;
        const tcy = toNode.y + toNode.height / 2;

        if (type === 'peer') {
            // اولویت اتصال افقی (چپ و راست) برای عناوین هم‌رده
            if (toNode.x >= fromNode.x + fromNode.width - 8) {
                const x1 = fromNode.x + fromNode.width;
                const y1 = fcy;
                const x2 = toNode.x;
                const y2 = tcy;
                return { x1, y1, x2, y2, d: buildRoundedOrthogonalPath(x1, y1, x2, y2, 'horizontal') };
            }
            if (fromNode.x >= toNode.x + toNode.width - 8) {
                const x1 = fromNode.x;
                const y1 = fcy;
                const x2 = toNode.x + toNode.width;
                const y2 = tcy;
                return { x1, y1, x2, y2, d: buildRoundedOrthogonalPath(x1, y1, x2, y2, 'horizontal') };
            }
            // اگر کاربر کادر هم‌رده را مستقیماً به بالا یا پایین کشید، خط قطع نشود و از بالا/پایین متصل بماند
            if (tcy >= fcy) {
                const x1 = fcx;
                const y1 = fromNode.y + fromNode.height;
                const x2 = tcx;
                const y2 = toNode.y;
                return { x1, y1, x2, y2, d: buildRoundedOrthogonalPath(x1, y1, x2, y2, 'vertical') };
            } else {
                const x1 = fcx;
                const y1 = fromNode.y;
                const x2 = tcx;
                const y2 = toNode.y + toNode.height;
                return { x1, y1, x2, y2, d: buildRoundedOrthogonalPath(x1, y1, x2, y2, 'vertical') };
            }
        }

        // نوع پایین‌رده (subordinate): اولویت اتصال عمودی سلسله‌مراتبی (پایین والد به بالای فرزند)
        if (toNode.y >= fromNode.y + fromNode.height - 8) {
            const x1 = fcx;
            const y1 = fromNode.y + fromNode.height;
            const x2 = tcx;
            const y2 = toNode.y;
            return { x1, y1, x2, y2, d: buildRoundedOrthogonalPath(x1, y1, x2, y2, 'vertical') };
        }
        if (fromNode.y >= toNode.y + toNode.height - 8) {
            const x1 = fcx;
            const y1 = fromNode.y;
            const x2 = tcx;
            const y2 = toNode.y + toNode.height;
            return { x1, y1, x2, y2, d: buildRoundedOrthogonalPath(x1, y1, x2, y2, 'vertical') };
        }
        // اگر هم‌تراز افقی قرار گرفتند، از طرفین بدون شکستگی متصل بمانند
        if (tcx >= fcx) {
            const x1 = fromNode.x + fromNode.width;
            const y1 = fcy;
            const x2 = toNode.x;
            const y2 = tcy;
            return { x1, y1, x2, y2, d: buildRoundedOrthogonalPath(x1, y1, x2, y2, 'horizontal') };
        } else {
            const x1 = fromNode.x;
            const y1 = fcy;
            const x2 = toNode.x + toNode.width;
            const y2 = tcy;
            return { x1, y1, x2, y2, d: buildRoundedOrthogonalPath(x1, y1, x2, y2, 'horizontal') };
        }
    }

    // ترسیم تمام خطوط اتصال روی بوم SVG
    function renderEdges() {
        while (edgesGroup.firstChild) {
            edgesGroup.removeChild(edgesGroup.firstChild);
        }

        const svgNS = 'http://www.w3.org/2000/svg';
        for (const edge of state.edges) {
            const fromNode = getNodeById(edge.from);
            const toNode = getNodeById(edge.to);
            if (!fromNode || !toNode) continue;

            const geom = computeEdgeGeometry(fromNode, toNode, edge.type);
            const isPeer = edge.type === 'peer';
            const color = isPeer ? '#0ca678' : '#4361ee';

            const path = document.createElementNS(svgNS, 'path');
            path.setAttribute('d', geom.d);
            path.setAttribute('fill', 'none');
            path.setAttribute('stroke', color);
            path.setAttribute('stroke-width', '2.6');
            path.setAttribute('stroke-linecap', 'round');
            path.setAttribute('stroke-linejoin', 'round');
            if (isPeer) {
                path.setAttribute('stroke-dasharray', '7 5');
            } else {
                path.setAttribute('marker-end', 'url(#arrowSubordinate)');
            }

            const startDot = document.createElementNS(svgNS, 'circle');
            startDot.setAttribute('cx', String(geom.x1));
            startDot.setAttribute('cy', String(geom.y1));
            startDot.setAttribute('r', '4');
            startDot.setAttribute('fill', color);

            edgesGroup.appendChild(path);
            edgesGroup.appendChild(startDot);

            if (isPeer) {
                const endDot = document.createElementNS(svgNS, 'circle');
                endDot.setAttribute('cx', String(geom.x2));
                endDot.setAttribute('cy', String(geom.y2));
                endDot.setAttribute('r', '4');
                endDot.setAttribute('fill', color);
                edgesGroup.appendChild(endDot);
            }
        }
    }

    // دکمه «ساخت عنوان» در نوار بالا
    function createStandaloneNode() {
        hideContextMenu();
        if (state.editingNodeId) {
            finishEditingNode(state.editingNodeId);
        }

        const rect = canvasViewport.getBoundingClientRect();
        const defaultText = 'عنوان جدید';
        const width = measureTitleWidth(defaultText);
        const height = DEFAULT_NODE_HEIGHT;

        const centerStageX = (rect.width / 2 - state.viewport.panX) / state.viewport.zoom - width / 2;
        const topStageY = ((state.nodes.length === 0 ? rect.height * 0.22 : rect.height * 0.42) - state.viewport.panY) / state.viewport.zoom;

        const pos = findNonOverlappingSpot(centerStageX, topStageY, width, height, 'children');

        const newNode = {
            id: uid('node'),
            text: defaultText,
            x: pos.x,
            y: pos.y,
            width: width,
            height: height,
            customWidth: null
        };

        state.nodes.push(newNode);
        mountNodeDom(newNode);
        updateEmptyHint();
        renderEdges();
        markDirty();
        startEditingNode(newNode.id, true);
    }

    // ساخت عنوان مرتبط از طریق منوی کلیک راست (هم‌رده یا پایین‌رده)
    function createConnectedNode(sourceNodeId, relationType) {
        hideContextMenu();
        const source = getNodeById(sourceNodeId);
        if (!source) return;

        if (state.editingNodeId) {
            finishEditingNode(state.editingNodeId);
        }

        const defaultText = relationType === 'peer' ? 'عنوان هم‌رده' : 'عنوان پایین‌رده';
        const width = measureTitleWidth(defaultText);
        const height = DEFAULT_NODE_HEIGHT;

        let targetX, targetY, dirMode;
        if (relationType === 'peer') {
            // هم‌رده: در همان سطح افقی کنار عنوان فعلی
            targetX = source.x - width - 74;
            targetY = source.y + Math.round((source.height - height) / 2);
            dirMode = 'horizontal-rtl';
        } else {
            // پایین‌رده: در سطح پایین‌تر زیر عنوان فعلی
            targetX = source.x + Math.round((source.width - width) / 2);
            targetY = source.y + source.height + 88;
            dirMode = 'children';
        }

        const pos = findNonOverlappingSpot(targetX, targetY, width, height, dirMode);

        const newNode = {
            id: uid('node'),
            text: defaultText,
            x: pos.x,
            y: pos.y,
            width: width,
            height: height,
            customWidth: null
        };

        const newEdge = {
            id: uid('edge'),
            from: source.id,
            to: newNode.id,
            type: relationType // 'peer' یا 'subordinate'
        };

        state.nodes.push(newNode);
        state.edges.push(newEdge);

        mountNodeDom(newNode);
        updateEmptyHint();
        renderEdges();
        markDirty();
        startEditingNode(newNode.id, true);
    }

    // حذف یک کادر و خطوط متصل به آن
    function deleteNodeById(nodeId) {
        hideContextMenu();
        if (!nodeId) return;
        const idx = state.nodes.findIndex((n) => n.id === nodeId);
        if (idx === -1) return;

        state.nodes.splice(idx, 1);
        state.edges = state.edges.filter((e) => e.from !== nodeId && e.to !== nodeId);

        const dom = nodeDomMap.get(nodeId);
        if (dom && dom.el.parentNode) {
            dom.el.parentNode.removeChild(dom.el);
        }
        nodeDomMap.delete(nodeId);

        if (state.selectedNodeId === nodeId) {
            state.selectedNodeId = null;
        }
        if (state.editingNodeId === nodeId) {
            state.editingNodeId = null;
        }

        updateEmptyHint();
        renderEdges();
        updateInspector();
        markDirty();
    }

    // مدیریت منوی کلیک راست
    function openContextMenu(nodeId, clientX, clientY) {
        state.contextNodeId = nodeId;
        contextMenu.classList.add('open');
        contextMenu.setAttribute('aria-hidden', 'false');

        const menuW = 225;
        const menuH = 195;
        const maxX = window.innerWidth - menuW - 12;
        const maxY = window.innerHeight - menuH - 12;
        const left = Math.max(12, Math.min(clientX, maxX));
        const top = Math.max(12, Math.min(clientY, maxY));

        contextMenu.style.left = `${left}px`;
        contextMenu.style.top = `${top}px`;
    }

    function hideContextMenu() {
        state.contextNodeId = null;
        contextMenu.classList.remove('open');
        contextMenu.setAttribute('aria-hidden', 'true');
    }

    // ذخیره چارت در سرور PHP / MySQL
    async function saveChart() {
        if (state.saving) return;
        if (state.editingNodeId) {
            finishEditingNode(state.editingNodeId);
        }

        const title = chartTitleInput.value.trim() || 'چارت سازمانی';
        state.saving = true;
        saveChartBtn.disabled = true;

        try {
            const response = await fetch('api/charts.php', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-Token': CSRF_TOKEN
                },
                body: JSON.stringify({
                    action: 'save',
                    id: CHART_ID,
                    title: title,
                    csrf_token: CSRF_TOKEN,
                    chart_data: {
                        nodes: state.nodes,
                        edges: state.edges,
                        viewport: state.viewport
                    }
                })
            });

            const result = await response.json();
            if (!response.ok || !result.ok) {
                throw new Error(result.error || 'خطا در ذخیره‌سازی چارت');
            }

            state.dirty = false;
            saveStatusBadge.textContent = 'آخرین ذخیره: ' + (result.updated_at_jalali || '');
            saveStatusBadge.classList.remove('unsaved');
            printSheetTitle.textContent = result.title || title;
            document.title = 'طراحی چارت: ' + (result.title || title);
            showToast('چارت سازمانی با موفقیت ذخیره شد.');
        } catch (err) {
            showToast(err.message || 'خطا در ارتباط با سرور هنگام ذخیره چارت', true);
        } finally {
            state.saving = false;
            saveChartBtn.disabled = false;
        }
    }

    // بزرگنمایی و جای‌دهی کل چارت در مرکز بوم طراحی
    function setZoom(newZoom) {
        const clamped = Math.max(0.3, Math.min(2.0, Number(newZoom.toFixed(2))));
        const rect = canvasViewport.getBoundingClientRect();
        const cx = rect.width / 2;
        const cy = rect.height / 2;

        const worldX = (cx - state.viewport.panX) / state.viewport.zoom;
        const worldY = (cy - state.viewport.panY) / state.viewport.zoom;

        state.viewport.zoom = clamped;
        state.viewport.panX = Math.round(cx - worldX * clamped);
        state.viewport.panY = Math.round(cy - worldY * clamped);
        updateViewportTransform();
    }

    function fitChartToViewport() {
        if (state.nodes.length === 0) {
            state.viewport.zoom = 1;
            state.viewport.panX = 0;
            state.viewport.panY = 0;
            updateViewportTransform();
            return;
        }

        const bbox = computeChartBoundingBox();
        const rect = canvasViewport.getBoundingClientRect();
        const pad = 70;
        const availW = Math.max(200, rect.width - pad * 2);
        const availH = Math.max(160, rect.height - pad * 2);

        const scale = Math.min(1.15, availW / bbox.width, availH / bbox.height);
        const clampedZoom = Math.max(0.3, Math.min(1.2, Number(scale.toFixed(2))));

        state.viewport.zoom = clampedZoom;
        state.viewport.panX = Math.round((rect.width - bbox.width * clampedZoom) / 2 - bbox.minX * clampedZoom);
        state.viewport.panY = Math.round((rect.height - bbox.height * clampedZoom) / 2 - bbox.minY * clampedZoom);
        updateViewportTransform();
    }

    // محاسبه محدوده کامل کل چارت برای نمایش کامل در یک صفحه چاپ A4 یا A3
    function computeChartBoundingBox() {
        if (state.nodes.length === 0) {
            return { minX: 0, minY: 0, maxX: 600, maxY: 360, width: 600, height: 360 };
        }
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;

        for (const n of state.nodes) {
            if (n.x < minX) minX = n.x;
            if (n.y < minY) minY = n.y;
            if (n.x + n.width > maxX) maxX = n.x + n.width;
            if (n.y + n.height > maxY) maxY = n.y + n.height;
        }

        const margin = 36;
        minX -= margin;
        minY -= margin;
        maxX += margin;
        maxY += margin;

        return {
            minX,
            minY,
            maxX,
            maxY,
            width: Math.max(240, maxX - minX),
            height: Math.max(160, maxY - minY)
        };
    }

    function escapeXml(str) {
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&apos;');
    }

    // تولید SVG برداری کامل از کل چارت که دقیقاً در یک صفحه A4 یا A3 جا می‌گیرد
    function buildFullChartVectorSvgMarkup() {
        if (state.nodes.length === 0) {
            return `<div class="print-empty-msg">هیچ عنوانی در این چارت ثبت نشده است.</div>`;
        }

        const bbox = computeChartBoundingBox();
        const parts = [];

        parts.push(
            `<svg xmlns="http://www.w3.org/2000/svg" class="print-chart-svg" viewBox="${bbox.minX} ${bbox.minY} ${bbox.width} ${bbox.height}" preserveAspectRatio="xMidYMid meet">`
        );
        parts.push(`
            <defs>
                <marker id="printArrowSub" markerWidth="10" markerHeight="10" refX="7" refY="5" orient="auto" markerUnits="userSpaceOnUse">
                    <path d="M 1 1.5 L 8 5 L 1 8.5 z" fill="#2b4acb"></path>
                </marker>
            </defs>
        `);

        // ترسیم تمام خطوط اتصال
        for (const edge of state.edges) {
            const fromNode = getNodeById(edge.from);
            const toNode = getNodeById(edge.to);
            if (!fromNode || !toNode) continue;

            const geom = computeEdgeGeometry(fromNode, toNode, edge.type);
            const isPeer = edge.type === 'peer';
            const stroke = isPeer ? '#0a8754' : '#2b4acb';
            const extra = isPeer
                ? `stroke-dasharray="7 5"`
                : `marker-end="url(#printArrowSub)"`;

            parts.push(
                `<path d="${geom.d}" fill="none" stroke="${stroke}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" ${extra} />`
            );
            parts.push(`<circle cx="${geom.x1}" cy="${geom.y1}" r="4" fill="${stroke}" />`);
            if (isPeer) {
                parts.push(`<circle cx="${geom.x2}" cy="${geom.y2}" r="4" fill="${stroke}" />`);
            }
        }

        // ترسیم تمام کادرهای مستطیلی با لبه‌های گرد و فونت BYekan
        for (const node of state.nodes) {
            parts.push(`
                <g class="print-node-group">
                    <rect
                        x="${node.x}"
                        y="${node.y}"
                        width="${node.width}"
                        height="${node.height}"
                        rx="16"
                        ry="16"
                        fill="#f4f7fc"
                        stroke="#3b5bdb"
                        stroke-width="2"
                    />
                    <foreignObject x="${node.x}" y="${node.y}" width="${node.width}" height="${node.height}">
                        <div xmlns="http://www.w3.org/1999/xhtml" class="print-fo-label">${escapeXml(node.text)}</div>
                    </foreignObject>
                </g>
            `);
        }

        parts.push(`</svg>`);
        return parts.join('');
    }

    // تنظیمات چاپ در دو سایز A4 و A3
    function getSelectedPrintConfig() {
        const sizeInput = document.querySelector('input[name="paperSize"]:checked');
        const orientInput = document.querySelector('input[name="paperOrientation"]:checked');
        const size = sizeInput ? sizeInput.value : 'A4';
        const orientation = orientInput ? orientInput.value : 'landscape';
        return { size, orientation };
    }

    function applyPrintConfigAndPreview() {
        const { size, orientation } = getSelectedPrintConfig();

        document.getElementById('sizeCardA4').classList.toggle('active', size === 'A4');
        document.getElementById('sizeCardA3').classList.toggle('active', size === 'A3');
        document.getElementById('orientCardLandscape').classList.toggle('active', orientation === 'landscape');
        document.getElementById('orientCardPortrait').classList.toggle('active', orientation === 'portrait');

        // به‌روزرسانی قانون @page مرورگر برای سایز A4 یا A3
        dynamicPrintPageStyle.textContent = `
            @page {
                size: ${size} ${orientation};
                margin: ${size === 'A3' ? '10mm' : '8mm'};
            }
        `;

        const orientFa = orientation === 'landscape' ? 'افقی' : 'عمودی';
        printSheetTitle.textContent = chartTitleInput.value.trim() || 'چارت سازمانی';
        printSheetSizeBadge.textContent = `سایز کاغذ: ${size} (${orientFa})`;

        const svgMarkup = buildFullChartVectorSvgMarkup();
        printSheetBody.innerHTML = svgMarkup;

        // نمایش پیش‌نمایش دقیق نسبت ابعاد کاغذ در پنجره پاپ‌آپ چاپ
        const ratioClass = orientation === 'landscape' ? 'preview-sheet landscape' : 'preview-sheet portrait';
        printPreviewStage.innerHTML = `
            <div class="${ratioClass}" data-size="${size}">
                <div class="preview-sheet-head">
                    <strong>${escapeXml(printSheetTitle.textContent)}</strong>
                    <span>${size} - ${orientFa} | ${escapeXml(boot.jalaliToday || '')}</span>
                </div>
                <div class="preview-sheet-canvas">${svgMarkup}</div>
            </div>
        `;
    }

    function openPrintModal() {
        hideContextMenu();
        if (state.editingNodeId) {
            finishEditingNode(state.editingNodeId);
        }
        applyPrintConfigAndPreview();
        printModal.classList.add('open');
        printModal.setAttribute('aria-hidden', 'false');
    }

    function closePrintModal() {
        printModal.classList.remove('open');
        printModal.setAttribute('aria-hidden', 'true');
    }

    // جابجایی بوم طراحی (Pan) با کشیدن فضای خالی بوم
    function setupCanvasInteractions() {
        canvasViewport.addEventListener('pointerdown', (e) => {
            if (e.target !== canvasViewport && e.target !== canvasStage && e.target.id !== 'connectionsSvg') {
                return;
            }
            hideContextMenu();
            if (state.editingNodeId) {
                finishEditingNode(state.editingNodeId);
            }
            selectNode(null);

            if (e.button !== 0) return;
            const startX = e.clientX;
            const startY = e.clientY;
            const origPanX = state.viewport.panX;
            const origPanY = state.viewport.panY;
            canvasViewport.classList.add('panning');

            function onMove(ev) {
                state.viewport.panX = Math.round(origPanX + (ev.clientX - startX));
                state.viewport.panY = Math.round(origPanY + (ev.clientY - startY));
                updateViewportTransform();
            }

            function onUp() {
                window.removeEventListener('pointermove', onMove);
                window.removeEventListener('pointerup', onUp);
                canvasViewport.classList.remove('panning');
            }

            window.addEventListener('pointermove', onMove);
            window.addEventListener('pointerup', onUp);
        });

        // زوم با چرخ ماوس
        canvasViewport.addEventListener('wheel', (e) => {
            if (e.ctrlKey || e.metaKey || true) {
                e.preventDefault();
                const delta = e.deltaY < 0 ? 0.08 : -0.08;
                setZoom(state.viewport.zoom + delta);
            }
        }, { passive: false });

        // بستن منوی کلیک راست با کلیک بیرون
        document.addEventListener('pointerdown', (e) => {
            if (!contextMenu.contains(e.target)) {
                hideContextMenu();
            }
        });

        // کلیدهای میانبر صفحه کلید (Ctrl+S برای ذخیره، Delete برای حذف کادر انتخاب‌شده)
        document.addEventListener('keydown', (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                e.preventDefault();
                saveChart();
                return;
            }
            if (e.key === 'Escape') {
                hideContextMenu();
                if (printModal.classList.contains('open')) {
                    closePrintModal();
                }
            }
            if ((e.key === 'Delete' || e.key === 'Backspace') && state.selectedNodeId && !state.editingNodeId) {
                const activeTag = document.activeElement ? document.activeElement.tagName : '';
                if (activeTag !== 'INPUT' && activeTag !== 'TEXTAREA') {
                    e.preventDefault();
                    deleteNodeById(state.selectedNodeId);
                }
            }
        });
    }

    function setupToolbarAndMenuEvents() {
        createRootNodeBtn.addEventListener('click', createStandaloneNode);
        saveChartBtn.addEventListener('click', saveChart);

        chartTitleInput.addEventListener('input', () => {
            markDirty();
        });

        // رویدادهای منوی کلیک راست
        ctxCreatePeer.addEventListener('click', () => {
            if (state.contextNodeId) {
                createConnectedNode(state.contextNodeId, 'peer');
            }
        });

        ctxCreateSubordinate.addEventListener('click', () => {
            if (state.contextNodeId) {
                createConnectedNode(state.contextNodeId, 'subordinate');
            }
        });

        ctxEditTitle.addEventListener('click', () => {
            const targetId = state.contextNodeId;
            hideContextMenu();
            if (targetId) {
                startEditingNode(targetId, true);
            }
        });

        ctxDeleteNode.addEventListener('click', () => {
            const targetId = state.contextNodeId;
            hideContextMenu();
            if (targetId) {
                deleteNodeById(targetId);
            }
        });

        // کنترل‌های عددی طول و ارتفاع کادر انتخاب‌شده
        nodeWidthInput.addEventListener('input', () => {
            const node = getNodeById(state.selectedNodeId);
            if (!node) return;
            const val = parseInt(nodeWidthInput.value, 10);
            if (!Number.isNaN(val) && val >= 110 && val <= 900) {
                node.width = val;
                node.customWidth = val;
                syncNodeDomPositionAndSize(node);
                renderEdges();
                markDirty();
            }
        });

        nodeHeightInput.addEventListener('input', () => {
            const node = getNodeById(state.selectedNodeId);
            if (!node) return;
            const val = parseInt(nodeHeightInput.value, 10);
            if (!Number.isNaN(val) && val >= 46 && val <= 500) {
                node.height = val;
                syncNodeDomPositionAndSize(node);
                renderEdges();
                markDirty();
            }
        });

        autoFitWidthBtn.addEventListener('click', () => {
            const node = getNodeById(state.selectedNodeId);
            if (!node) return;
            node.customWidth = null;
            syncNodeAutoDimensions(node);
            syncNodeDomPositionAndSize(node);
            renderEdges();
            updateInspector();
            markDirty();
        });

        deleteSelectedBtn.addEventListener('click', () => {
            if (state.selectedNodeId) {
                deleteNodeById(state.selectedNodeId);
            }
        });

        // دکمه‌های بزرگنمایی
        zoomInBtn.addEventListener('click', () => setZoom(state.viewport.zoom + 0.12));
        zoomOutBtn.addEventListener('click', () => setZoom(state.viewport.zoom - 0.12));
        zoomResetBtn.addEventListener('click', fitChartToViewport);

        // رویدادهای پنجره چاپ A4 و A3
        openPrintModalBtn.addEventListener('click', openPrintModal);
        closePrintModalBtn.addEventListener('click', closePrintModal);
        cancelPrintBtn.addEventListener('click', closePrintModal);

        printModal.addEventListener('click', (e) => {
            if (e.target === printModal) closePrintModal();
        });

        document.querySelectorAll('input[name="paperSize"], input[name="paperOrientation"]').forEach((el) => {
            el.addEventListener('change', applyPrintConfigAndPreview);
        });

        confirmPrintBtn.addEventListener('click', () => {
            applyPrintConfigAndPreview();
            setTimeout(() => {
                window.print();
            }, 80);
        });

        window.addEventListener('beforeprint', () => {
            applyPrintConfigAndPreview();
        });
    }

    // بارگذاری داده‌های اولیه ذخیره‌شده چارت از دیتابیس
    function init() {
        const initData = boot.initialData || {};
        if (Array.isArray(initData.nodes)) {
            state.nodes = initData.nodes.map((n) => ({
                id: String(n.id || uid('node')),
                text: String(n.text || 'عنوان'),
                x: Number(n.x) || 100,
                y: Number(n.y) || 100,
                width: Math.max(110, Number(n.width) || MIN_NODE_WIDTH),
                height: Math.max(46, Number(n.height) || DEFAULT_NODE_HEIGHT),
                customWidth: n.customWidth != null ? Number(n.customWidth) : null
            }));
        }

        if (Array.isArray(initData.edges)) {
            state.edges = initData.edges.map((e) => ({
                id: String(e.id || uid('edge')),
                from: String(e.from),
                to: String(e.to),
                type: e.type === 'peer' ? 'peer' : 'subordinate'
            }));
        }

        if (initData.viewport && typeof initData.viewport === 'object') {
            state.viewport.zoom = Math.max(0.3, Math.min(2.0, Number(initData.viewport.zoom) || 1));
            state.viewport.panX = Number(initData.viewport.panX) || 0;
            state.viewport.panY = Number(initData.viewport.panY) || 0;
        }

        for (const node of state.nodes) {
            mountNodeDom(node);
        }

        updateViewportTransform();
        updateEmptyHint();
        renderEdges();
        updateInspector();
        setupCanvasInteractions();
        setupToolbarAndMenuEvents();

        if (boot.autoOpenPrint) {
            setTimeout(openPrintModal, 200);
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
