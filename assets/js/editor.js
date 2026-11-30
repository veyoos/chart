/**
 * موتور تعاملی طراحی چارت سازمانی (نسخه پیشرفته)
 * قابلیت‌ها:
 * - ساخت عنوان (کادر مستطیلی با لبه‌های گرد) و تطبیق خودکار طول کادر با متن و سایز فونت
 * - انتخاب فونت (BYekan, BNazanin, BZar, BTitr, BMitra, BLotus, BRoya, BHoma, BTraffic, Tahoma) و سایز فونت
 * - تنظیم دستی طول و ارتفاع کادر با دستگیره‌ها و فیلدهای عددی
 * - کلیک راست روی کادرها با گزینه‌های «ساخت عنوان هم‌رده» و «ساخت عنوان پایین‌رده»
 * - ویرایش کامل خطوط اتصال: جابجایی خط به چپ و راست، کوتاه و بلند کردن خط، تغییر نقطه شروع/پایان و نوع خط
 * - جابجایی آزادانه کادرها در تمام جهات بدون قطع شدن خطوط اتصال
 * - ذخیره در دیتابیس MySQL (phpMyAdmin) و چاپ کامل تک‌صفحه‌ای در دو سایز A4 و A3
 */

(function () {
    'use strict';

    const boot = window.CHART_BOOT || {};
    const CHART_ID = boot.chartId || 0;
    const CSRF_TOKEN = boot.csrfToken || '';

    const MIN_NODE_WIDTH = 140;
    const MIN_NODE_HEIGHT = 54;
    const DEFAULT_NODE_HEIGHT = 62;
    const TEXT_HORIZONTAL_PADDING = 50;

    const FONT_STACKS = {
        BYekan: "'BYekan', 'B Yekan', Tahoma, sans-serif",
        BNazanin: "'BNazanin', 'B Nazanin', 'BYekan', Tahoma, sans-serif",
        BZar: "'BZar', 'B Zar', 'BYekan', Tahoma, sans-serif",
        BTitr: "'BTitr', 'B Titr', 'BYekan', Tahoma, sans-serif",
        BMitra: "'BMitra', 'B Mitra', 'BYekan', Tahoma, sans-serif",
        BLotus: "'BLotus', 'B Lotus', 'BYekan', Tahoma, sans-serif",
        BRoya: "'BRoya', 'B Roya', 'BYekan', Tahoma, sans-serif",
        BHoma: "'BHoma', 'B Homa', 'BYekan', Tahoma, sans-serif",
        BTraffic: "'BTraffic', 'B Traffic', 'BYekan', Tahoma, sans-serif",
        Tahoma: "Tahoma, 'BYekan', sans-serif"
    };

    const FONT_SIZE_STEPS = [12, 14, 16, 18, 20, 22, 24, 28, 32, 36];

    const state = {
        nodes: [],
        edges: [],
        defaults: {
            fontFamily: 'BYekan',
            fontSize: 16
        },
        viewport: {
            zoom: 1,
            panX: 0,
            panY: 0
        },
        selectedNodeId: null,
        selectedEdgeId: null,
        editingNodeId: null,
        contextNodeId: null,
        linkingFromNodeId: null,
        pendingLinkTargetId: null,
        dirty: false,
        saving: false
    };

    // المان‌های کلیدی DOM
    const canvasViewport = document.getElementById('canvasViewport');
    const canvasStage = document.getElementById('canvasStage');
    const nodesLayer = document.getElementById('nodesLayer');
    const edgesGroup = document.getElementById('edgesGroup');
    const edgeHandlesGroup = document.getElementById('edgeHandlesGroup');
    const emptyHint = document.getElementById('canvasEmptyHint');
    const textMeasureSpan = document.getElementById('textMeasureSpan');
    const chartTitleInput = document.getElementById('chartTitleInput');
    const createRootNodeBtn = document.getElementById('createRootNodeBtn');
    const saveChartBtn = document.getElementById('saveChartBtn');
    const saveStatusBadge = document.getElementById('saveStatusBadge');
    const toastEl = document.getElementById('editorToast');

    // ابزارهای فونت و سایز فونت
    const fontFamilySelect = document.getElementById('fontFamilySelect');
    const fontSizeSelect = document.getElementById('fontSizeSelect');
    const fontSizeUpBtn = document.getElementById('fontSizeUpBtn');
    const fontSizeDownBtn = document.getElementById('fontSizeDownBtn');
    const applyFontAllBtn = document.getElementById('applyFontAllBtn');

    // ابزارهای بازرس کادر
    const inspectorHint = document.getElementById('inspectorHint');
    const dimensionFields = document.getElementById('dimensionFields');
    const nodeWidthInput = document.getElementById('nodeWidthInput');
    const nodeHeightInput = document.getElementById('nodeHeightInput');
    const autoFitWidthBtn = document.getElementById('autoFitWidthBtn');
    const deleteSelectedBtn = document.getElementById('deleteSelectedBtn');

    // ابزارهای بازرس خط اتصال
    const edgeInspectorFields = document.getElementById('edgeInspectorFields');
    const edgeMoveRightBtn = document.getElementById('edgeMoveRightBtn');
    const edgeMoveLeftBtn = document.getElementById('edgeMoveLeftBtn');
    const edgeShorterBtn = document.getElementById('edgeShorterBtn');
    const edgeLongerBtn = document.getElementById('edgeLongerBtn');
    const edgeLengthInput = document.getElementById('edgeLengthInput');
    const edgeStyleSelect = document.getElementById('edgeStyleSelect');
    const edgeResetBtn = document.getElementById('edgeResetBtn');
    const edgeDeleteBtn = document.getElementById('edgeDeleteBtn');

    // بزرگنمایی
    const zoomInBtn = document.getElementById('zoomInBtn');
    const zoomOutBtn = document.getElementById('zoomOutBtn');
    const zoomResetBtn = document.getElementById('zoomResetBtn');
    const zoomPercentLabel = document.getElementById('zoomPercentLabel');

    // منوی کلیک راست و رسم خط بین دو عنوان
    const contextMenu = document.getElementById('nodeContextMenu');
    const ctxCreatePeer = document.getElementById('ctxCreatePeer');
    const ctxCreateSubordinate = document.getElementById('ctxCreateSubordinate');
    const ctxDrawLine = document.getElementById('ctxDrawLine');
    const ctxEditTitle = document.getElementById('ctxEditTitle');
    const ctxDeleteNode = document.getElementById('ctxDeleteNode');

    const tempLinkingPath = document.getElementById('tempLinkingPath');
    const linkingModeBanner = document.getElementById('linkingModeBanner');
    const linkingBannerText = document.getElementById('linkingBannerText');
    const cancelLinkingBtn = document.getElementById('cancelLinkingBtn');
    const relationTypeModal = document.getElementById('relationTypeModal');
    const relationModalDesc = document.getElementById('relationModalDesc');
    const chooseRelationPeerBtn = document.getElementById('chooseRelationPeerBtn');
    const chooseRelationSubordinateBtn = document.getElementById('chooseRelationSubordinateBtn');
    const closeRelationModalBtn = document.getElementById('closeRelationModalBtn');
    const cancelRelationModalBtn = document.getElementById('cancelRelationModalBtn');

    // چاپ A4 و A3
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

    function clamp(val, min, max) {
        return Math.max(min, Math.min(max, val));
    }

    function getFontStack(fontKey) {
        return FONT_STACKS[fontKey] || FONT_STACKS.BYekan;
    }

    function toPersianDigits(val) {
        const fa = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
        return String(val).replace(/\d/g, (d) => fa[Number(d)]);
    }

    function uid(prefix) {
        return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
    }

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

    // اندازه‌گیری طول متن بر اساس فونت و سایز فونت انتخاب‌شده
    function measureTitleWidth(text, fontFamily, fontSize) {
        const sample = (text && text.trim() !== '') ? text : 'عنوان جدید';
        const fStack = getFontStack(fontFamily || state.defaults.fontFamily);
        const fSize = Number(fontSize) || state.defaults.fontSize;

        textMeasureSpan.style.fontFamily = fStack;
        textMeasureSpan.style.fontSize = `${fSize}px`;

        const lines = sample.split('\n');
        let maxPx = 0;
        for (const line of lines) {
            textMeasureSpan.textContent = line || ' ';
            const w = textMeasureSpan.getBoundingClientRect().width;
            if (w > maxPx) maxPx = w;
        }
        return Math.max(MIN_NODE_WIDTH, Math.ceil(maxPx + TEXT_HORIZONTAL_PADDING));
    }

    function measureTitleMinHeight(text, fontSize) {
        const fSize = Number(fontSize) || state.defaults.fontSize;
        const lines = (text || ' ').split('\n').length;
        const lineHeightPx = Math.ceil(fSize * 1.65);
        return Math.max(MIN_NODE_HEIGHT, 28 + lines * lineHeightPx);
    }

    function getNodeById(id) {
        return state.nodes.find((n) => n.id === id) || null;
    }

    function getEdgeById(id) {
        return state.edges.find((e) => e.id === id) || null;
    }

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
                candidate.x -= (width + 44);
            } else if (direction === 'horizontal-ltr') {
                candidate.x += (width + 44);
            } else {
                const step = (safety % 2 === 0 ? -1 : 1) * Math.ceil((safety + 1) / 2) * (width + 44);
                candidate.x = Math.round(initialX + step);
            }
            safety++;
        }
        return { x: candidate.x, y: candidate.y };
    }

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

    function syncFontToolbarControls() {
        const node = getNodeById(state.selectedNodeId);
        const activeFont = node ? node.fontFamily : state.defaults.fontFamily;
        const activeSize = node ? node.fontSize : state.defaults.fontSize;

        if (fontFamilySelect) {
            fontFamilySelect.value = FONT_STACKS[activeFont] ? activeFont : 'BYekan';
        }
        if (fontSizeSelect) {
            const sizeStr = String(activeSize);
            if (!Array.from(fontSizeSelect.options).some((o) => o.value === sizeStr)) {
                const opt = document.createElement('option');
                opt.value = sizeStr;
                opt.textContent = toPersianDigits(sizeStr);
                fontSizeSelect.appendChild(opt);
            }
            fontSizeSelect.value = sizeStr;
        }
    }

    // به‌روزرسانی نوار ابزار بر اساس انتخاب کادر یا انتخاب خط اتصال
    function updateInspector() {
        syncFontToolbarControls();

        const selectedNode = getNodeById(state.selectedNodeId);
        const selectedEdge = getEdgeById(state.selectedEdgeId);

        if (selectedNode) {
            inspectorHint.style.display = 'none';
            edgeInspectorFields.style.display = 'none';
            dimensionFields.style.display = 'inline-flex';
            if (document.activeElement !== nodeWidthInput) {
                nodeWidthInput.value = Math.round(selectedNode.width);
            }
            if (document.activeElement !== nodeHeightInput) {
                nodeHeightInput.value = Math.round(selectedNode.height);
            }
            return;
        }

        if (selectedEdge) {
            inspectorHint.style.display = 'none';
            dimensionFields.style.display = 'none';
            edgeInspectorFields.style.display = 'inline-flex';

            const fromNode = getNodeById(selectedEdge.from);
            const toNode = getNodeById(selectedEdge.to);
            if (fromNode && toNode) {
                const geom = computeEdgeGeometry(fromNode, toNode, selectedEdge);
                if (document.activeElement !== edgeLengthInput) {
                    edgeLengthInput.value = Math.max(16, Math.round(geom.spanLength));
                }
            }
            edgeStyleSelect.value = selectedEdge.lineStyle || 'auto';
            return;
        }

        inspectorHint.style.display = 'inline';
        dimensionFields.style.display = 'none';
        edgeInspectorFields.style.display = 'none';
    }

    function selectNode(nodeId) {
        state.selectedNodeId = nodeId;
        if (nodeId) {
            state.selectedEdgeId = null;
        }
        for (const [id, dom] of nodeDomMap.entries()) {
            dom.el.classList.toggle('selected', id === nodeId);
        }
        renderEdges();
        updateInspector();
    }

    function selectEdge(edgeId) {
        if (state.editingNodeId) {
            finishEditingNode(state.editingNodeId);
        }
        state.selectedEdgeId = edgeId;
        if (edgeId) {
            state.selectedNodeId = null;
            for (const dom of nodeDomMap.values()) {
                dom.el.classList.remove('selected');
            }
        }
        renderEdges();
        updateInspector();
    }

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

    function syncNodeAutoDimensions(node) {
        const neededW = measureTitleWidth(node.text, node.fontFamily, node.fontSize);
        const neededH = measureTitleMinHeight(node.text, node.fontSize);

        if (node.customWidth == null) {
            const centerX = node.x + node.width / 2;
            node.width = neededW;
            node.x = Math.round(centerX - node.width / 2);
        } else if (neededW > node.width) {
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
        const fStack = getFontStack(node.fontFamily);
        const fSize = `${node.fontSize || 16}px`;

        dom.el.style.transform = `translate(${node.x}px, ${node.y}px)`;
        dom.el.style.width = `${node.width}px`;
        dom.el.style.height = `${node.height}px`;

        dom.label.textContent = node.text;
        dom.label.style.fontFamily = fStack;
        dom.label.style.fontSize = fSize;

        dom.editor.style.fontFamily = fStack;
        dom.editor.style.fontSize = fSize;
    }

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

        const quickMenuBtn = document.createElement('button');
        quickMenuBtn.type = 'button';
        quickMenuBtn.className = 'node-quick-menu-btn';
        quickMenuBtn.title = 'منوی ساخت عنوان هم‌رده / پایین‌رده (کلیک راست)';
        quickMenuBtn.textContent = '⋮';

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

        el.addEventListener('dblclick', (e) => {
            if (e.target.dataset && e.target.dataset.resize) return;
            e.preventDefault();
            e.stopPropagation();
            hideContextMenu();
            startEditingNode(node.id, false);
        });

        el.addEventListener('pointerdown', (e) => {
            if (e.button !== 0) return;
            hideContextMenu();

            // اگر در حالت «رسم خط» هستیم، کلیک روی کادر بعدی مقصد خط را انتخاب می‌کند
            if (state.linkingFromNodeId) {
                e.preventDefault();
                e.stopPropagation();
                if (node.id === state.linkingFromNodeId) {
                    showToast('لطفاً روی عنوان دیگری به عنوان مقصد خط کلیک کنید.', true);
                    return;
                }
                openRelationTypeModal(state.linkingFromNodeId, node.id);
                return;
            }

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
                const minH = measureTitleMinHeight(node.text, node.fontSize);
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

    // تبدیل مجموعه نقاط شکست شکسته (Polyline) به مسیر SVG با گوشه‌های گرد نرم
    function buildRoundedPolylinePath(points, radius = 10) {
        if (!points || points.length < 2) return '';
        if (points.length === 2) {
            return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}`;
        }

        // حذف نقاط تکراری پشت‌سرهم
        const clean = [points[0]];
        for (let i = 1; i < points.length; i++) {
            const prev = clean[clean.length - 1];
            if (Math.hypot(points[i].x - prev.x, points[i].y - prev.y) > 0.5) {
                clean.push(points[i]);
            }
        }
        if (clean.length < 2) {
            return `M ${points[0].x} ${points[0].y} L ${points[points.length - 1].x} ${points[points.length - 1].y}`;
        }
        if (clean.length === 2) {
            return `M ${clean[0].x} ${clean[0].y} L ${clean[1].x} ${clean[1].y}`;
        }

        const cmds = [`M ${clean[0].x} ${clean[0].y}`];
        for (let i = 1; i < clean.length - 1; i++) {
            const p0 = clean[i - 1];
            const p1 = clean[i];
            const p2 = clean[i + 1];

            const v1x = p1.x - p0.x;
            const v1y = p1.y - p0.y;
            const len1 = Math.hypot(v1x, v1y);

            const v2x = p2.x - p1.x;
            const v2y = p2.y - p1.y;
            const len2 = Math.hypot(v2x, v2y);

            const r = Math.min(radius, len1 / 2, len2 / 2);
            if (r < 1.5) {
                cmds.push(`L ${p1.x} ${p1.y}`);
                continue;
            }

            const inX = p1.x - (v1x / len1) * r;
            const inY = p1.y - (v1y / len1) * r;
            const outX = p1.x + (v2x / len2) * r;
            const outY = p1.y + (v2y / len2) * r;

            cmds.push(`L ${Number(inX.toFixed(1))} ${Number(inY.toFixed(1))}`);
            cmds.push(`Q ${p1.x} ${p1.y} ${Number(outX.toFixed(1))} ${Number(outY.toFixed(1))}`);
        }
        const last = clean[clean.length - 1];
        cmds.push(`L ${last.x} ${last.y}`);
        return cmds.join(' ');
    }

    /**
     * محاسبه هندسه کامل خط اتصال با پشتیبانی از:
     * - startOffset: جابجایی نقطه شروع روی لبه کادر اول (چپ/راست یا بالا/پایین)
     * - endOffset: جابجایی نقطه پایان روی لبه کادر دوم
     * - shiftOffset: جابجایی کل مسیر خط به چپ و راست (حتی خارج از عرض کادر به صورت مسیر کنارگذر!)
     * - midOffset: جابجایی زانویی میانی خط (کوتاه و بلند کردن بخش اول و دوم خط)
     */
    function computeEdgeGeometry(fromNode, toNode, edge) {
        const type = edge.type || 'subordinate';
        const startOff = Number(edge.startOffset) || 0;
        const endOff = Number(edge.endOffset) || 0;
        const shiftOff = Number(edge.shiftOffset) || 0;
        const midOff = Number(edge.midOffset) || 0;

        const fcx = fromNode.x + fromNode.width / 2;
        const fcy = fromNode.y + fromNode.height / 2;
        const tcx = toNode.x + toNode.width / 2;
        const tcy = toNode.y + toNode.height / 2;

        // تشخیص جهت پایه (عمودی یا افقی)
        let mode = 'vertical';
        if (type === 'peer') {
            if (toNode.x >= fromNode.x + fromNode.width - 8 || fromNode.x >= toNode.x + toNode.width - 8) {
                mode = 'horizontal';
            } else {
                mode = 'vertical';
            }
        } else {
            if (toNode.y >= fromNode.y + fromNode.height - 8 || fromNode.y >= toNode.y + toNode.height - 8) {
                mode = 'vertical';
            } else {
                mode = 'horizontal';
            }
        }

        if (mode === 'vertical') {
            const goingDown = tcy >= fcy;
            const y1 = goingDown ? fromNode.y + fromNode.height : fromNode.y;
            const y2 = goingDown ? toNode.y : toNode.y + toNode.height;
            const dirSign = goingDown ? 1 : -1;

            const rawX1 = fcx + startOff + shiftOff;
            const rawX2 = tcx + endOff + shiftOff;
            const x1 = Math.round(clamp(rawX1, fromNode.x + 12, fromNode.x + fromNode.width - 12));
            const x2 = Math.round(clamp(rawX2, toNode.x + 12, toNode.x + toNode.width - 12));

            // بررسی اینکه آیا کاربر خط را آن‌قدر به چپ یا راست کشیده که از عرض کادر فراتر رفته است؟
            const detouredX = Math.abs(rawX1 - x1) > 8 && Math.abs(rawX2 - x2) > 8;

            let points;
            let midHandleX;
            let midHandleY;

            if (detouredX) {
                const trackX = Math.round((fcx + tcx) / 2 + shiftOff);
                const stub1 = y1 + dirSign * Math.min(18, Math.max(8, Math.abs(y2 - y1) * 0.22));
                const stub2 = y2 - dirSign * Math.min(18, Math.max(8, Math.abs(y2 - y1) * 0.22));
                points = [
                    { x: x1, y: y1 },
                    { x: x1, y: stub1 },
                    { x: trackX, y: stub1 },
                    { x: trackX, y: stub2 },
                    { x: x2, y: stub2 },
                    { x: x2, y: y2 }
                ];
                midHandleX = trackX;
                midHandleY = Math.round((stub1 + stub2) / 2);
            } else {
                const minY = Math.min(y1, y2);
                const maxY = Math.max(y1, y2);
                const baseMidY = (y1 + y2) / 2;
                const midY = (maxY - minY > 24)
                    ? Math.round(clamp(baseMidY + midOff, minY + 10, maxY - 10))
                    : Math.round(baseMidY);

                points = [
                    { x: x1, y: y1 },
                    { x: x1, y: midY },
                    { x: x2, y: midY },
                    { x: x2, y: y2 }
                ];
                midHandleX = Math.round((x1 + x2) / 2);
                midHandleY = midY;
            }

            let pMinX = Infinity, pMaxX = -Infinity, pMinY = Infinity, pMaxY = -Infinity;
            for (const p of points) {
                if (p.x < pMinX) pMinX = p.x;
                if (p.x > pMaxX) pMaxX = p.x;
                if (p.y < pMinY) pMinY = p.y;
                if (p.y > pMaxY) pMaxY = p.y;
            }

            return {
                mode: 'vertical',
                dirSign,
                x1,
                y1,
                x2,
                y2,
                midHandleX,
                midHandleY,
                spanLength: Math.max(16, Math.abs(y2 - y1)),
                minX: pMinX,
                maxX: pMaxX,
                minY: pMinY,
                maxY: pMaxY,
                d: buildRoundedPolylinePath(points, 11)
            };
        } else {
            // حالت افقی (هم‌رده یا قرارگیری افقی کادرها)
            const goingRight = tcx >= fcx;
            const x1 = goingRight ? fromNode.x + fromNode.width : fromNode.x;
            const x2 = goingRight ? toNode.x : toNode.x + toNode.width;
            const dirSign = goingRight ? 1 : -1;

            const rawY1 = fcy + startOff + shiftOff;
            const rawY2 = tcy + endOff + shiftOff;
            const y1 = Math.round(clamp(rawY1, fromNode.y + 10, fromNode.y + fromNode.height - 10));
            const y2 = Math.round(clamp(rawY2, toNode.y + 10, toNode.y + toNode.height - 10));

            const detouredY = Math.abs(rawY1 - y1) > 8 && Math.abs(rawY2 - y2) > 8;

            let points;
            let midHandleX;
            let midHandleY;

            if (detouredY) {
                const trackY = Math.round((fcy + tcy) / 2 + shiftOff);
                const stub1 = x1 + dirSign * Math.min(18, Math.max(8, Math.abs(x2 - x1) * 0.22));
                const stub2 = x2 - dirSign * Math.min(18, Math.max(8, Math.abs(x2 - x1) * 0.22));
                points = [
                    { x: x1, y: y1 },
                    { x: stub1, y: y1 },
                    { x: stub1, y: trackY },
                    { x: stub2, y: trackY },
                    { x: stub2, y: y2 },
                    { x: x2, y: y2 }
                ];
                midHandleX = Math.round((stub1 + stub2) / 2);
                midHandleY = trackY;
            } else {
                const minX = Math.min(x1, x2);
                const maxX = Math.max(x1, x2);
                const baseMidX = (x1 + x2) / 2;
                const midX = (maxX - minX > 24)
                    ? Math.round(clamp(baseMidX + midOff, minX + 10, maxX - 10))
                    : Math.round(baseMidX);

                points = [
                    { x: x1, y: y1 },
                    { x: midX, y: y1 },
                    { x: midX, y: y2 },
                    { x: x2, y: y2 }
                ];
                midHandleX = midX;
                midHandleY = Math.round((y1 + y2) / 2);
            }

            let pMinX = Infinity, pMaxX = -Infinity, pMinY = Infinity, pMaxY = -Infinity;
            for (const p of points) {
                if (p.x < pMinX) pMinX = p.x;
                if (p.x > pMaxX) pMaxX = p.x;
                if (p.y < pMinY) pMinY = p.y;
                if (p.y > pMaxY) pMaxY = p.y;
            }

            return {
                mode: 'horizontal',
                dirSign,
                x1,
                y1,
                x2,
                y2,
                midHandleX,
                midHandleY,
                spanLength: Math.max(16, Math.abs(x2 - x1)),
                minX: pMinX,
                maxX: pMaxX,
                minY: pMinY,
                maxY: pMaxY,
                d: buildRoundedPolylinePath(points, 11)
            };
        }
    }

    // تغییر طول خط اتصال (کوتاه و بلند کردن خط با حفظ اتصال کامل)
    function setEdgeSpanLength(edge, desiredSpanPx) {
        const fromNode = getNodeById(edge.from);
        const toNode = getNodeById(edge.to);
        if (!fromNode || !toNode) return;

        const targetLen = clamp(Math.round(desiredSpanPx), 16, 1500);
        const geom = computeEdgeGeometry(fromNode, toNode, edge);

        if (geom.mode === 'vertical') {
            if (geom.dirSign >= 0) {
                toNode.y = Math.round(fromNode.y + fromNode.height + targetLen);
            } else {
                toNode.y = Math.round(fromNode.y - toNode.height - targetLen);
            }
        } else {
            if (geom.dirSign >= 0) {
                toNode.x = Math.round(fromNode.x + fromNode.width + targetLen);
            } else {
                toNode.x = Math.round(fromNode.x - toNode.width - targetLen);
            }
        }

        syncNodeDomPositionAndSize(toNode);
        renderEdges();
        updateInspector();
        markDirty();
    }

    // ترسیم خطوط اتصال و دستگیره‌های تعاملی ویرایش خط
    function renderEdges() {
        while (edgesGroup.firstChild) {
            edgesGroup.removeChild(edgesGroup.firstChild);
        }
        while (edgeHandlesGroup.firstChild) {
            edgeHandlesGroup.removeChild(edgeHandlesGroup.firstChild);
        }

        const svgNS = 'http://www.w3.org/2000/svg';

        for (const edge of state.edges) {
            const fromNode = getNodeById(edge.from);
            const toNode = getNodeById(edge.to);
            if (!fromNode || !toNode) continue;

            const geom = computeEdgeGeometry(fromNode, toNode, edge);
            const isPeer = edge.type === 'peer';
            const isSelected = state.selectedEdgeId === edge.id;

            const isDashed = edge.lineStyle === 'dashed' || (edge.lineStyle !== 'solid' && isPeer);
            const color = isSelected ? '#e67700' : (isPeer ? '#0ca678' : '#4361ee');

            // مسیر نامرئی پهن برای کلیک راحت روی خط
            const hitPath = document.createElementNS(svgNS, 'path');
            hitPath.setAttribute('d', geom.d);
            hitPath.setAttribute('fill', 'none');
            hitPath.setAttribute('stroke', 'transparent');
            hitPath.setAttribute('stroke-width', '18');
            hitPath.setAttribute('class', 'edge-hit-path');
            hitPath.addEventListener('pointerdown', (ev) => {
                if (ev.button !== 0) return;
                ev.preventDefault();
                ev.stopPropagation();
                hideContextMenu();
                selectEdge(edge.id);
                // امکان کشیدن مستقیم خود خط به چپ و راست / بالا و پایین
                beginEdgeDragMid(ev, edge, geom);
            });

            const path = document.createElementNS(svgNS, 'path');
            path.setAttribute('d', geom.d);
            path.setAttribute('fill', 'none');
            path.setAttribute('stroke', color);
            path.setAttribute('stroke-width', isSelected ? '3.3' : '2.6');
            path.setAttribute('stroke-linecap', 'round');
            path.setAttribute('stroke-linejoin', 'round');
            path.setAttribute('class', isSelected ? 'edge-visible-path selected' : 'edge-visible-path');

            if (isDashed) {
                path.setAttribute('stroke-dasharray', '7 5');
            }
            if (!isPeer) {
                path.setAttribute(
                    'marker-end',
                    isSelected ? 'url(#arrowSubordinateSelected)' : 'url(#arrowSubordinate)'
                );
            }

            const startDot = document.createElementNS(svgNS, 'circle');
            startDot.setAttribute('cx', String(geom.x1));
            startDot.setAttribute('cy', String(geom.y1));
            startDot.setAttribute('r', '4');
            startDot.setAttribute('fill', color);

            edgesGroup.appendChild(hitPath);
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

            // اگر خط انتخاب شده است، ۳ دستگیره ویرایش خط روی آن نمایش داده شود
            if (isSelected) {
                renderSelectedEdgeHandles(edge, geom);
            }
        }
    }

    function renderSelectedEdgeHandles(edge, geom) {
        const svgNS = 'http://www.w3.org/2000/svg';

        // ۱. دستگیره نقطه شروع خط (جابجایی محل اتصال روی کادر اول به چپ/راست یا بالا/پایین)
        const startHandle = document.createElementNS(svgNS, 'circle');
        startHandle.setAttribute('cx', String(geom.x1));
        startHandle.setAttribute('cy', String(geom.y1));
        startHandle.setAttribute('r', '7');
        startHandle.setAttribute('fill', '#4361ee');
        startHandle.setAttribute('stroke', '#ffffff');
        startHandle.setAttribute('stroke-width', '2.2');
        startHandle.setAttribute('class', 'edge-handle edge-handle-start');
        const t1 = document.createElementNS(svgNS, 'title');
        t1.textContent = 'کشیدن نقطه شروع خط به چپ و راست';
        startHandle.appendChild(t1);
        startHandle.addEventListener('pointerdown', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            beginEdgeDragAnchor(ev, edge, geom, 'start');
        });

        // ۲. دستگیره میانی (کشیدن کل خط به چپ و راست و جابجایی زانویی وسط خط)
        const midHandle = document.createElementNS(svgNS, 'rect');
        const mSize = 13;
        midHandle.setAttribute('x', String(geom.midHandleX - mSize / 2));
        midHandle.setAttribute('y', String(geom.midHandleY - mSize / 2));
        midHandle.setAttribute('width', String(mSize));
        midHandle.setAttribute('height', String(mSize));
        midHandle.setAttribute('rx', '3');
        midHandle.setAttribute('transform', `rotate(45 ${geom.midHandleX} ${geom.midHandleY})`);
        midHandle.setAttribute('fill', '#f59f00');
        midHandle.setAttribute('stroke', '#ffffff');
        midHandle.setAttribute('stroke-width', '2');
        midHandle.setAttribute('class', 'edge-handle edge-handle-mid');
        const t2 = document.createElementNS(svgNS, 'title');
        t2.textContent = 'جابجایی مسیر خط به چپ و راست / بالا و پایین';
        midHandle.appendChild(t2);
        midHandle.addEventListener('pointerdown', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            beginEdgeDragMid(ev, edge, geom);
        });

        // ۳. دستگیره انتهایی (کوتاه و بلند کردن خط + جابجایی نقطه پایان به چپ و راست)
        const endHandle = document.createElementNS(svgNS, 'circle');
        endHandle.setAttribute('cx', String(geom.x2));
        endHandle.setAttribute('cy', String(geom.y2));
        endHandle.setAttribute('r', '7.5');
        endHandle.setAttribute('fill', '#0ca678');
        endHandle.setAttribute('stroke', '#ffffff');
        endHandle.setAttribute('stroke-width', '2.2');
        endHandle.setAttribute('class', 'edge-handle edge-handle-end');
        const t3 = document.createElementNS(svgNS, 'title');
        t3.textContent = 'کشیدن برای کوتاه و بلند کردن خط یا جابجایی نقطه پایان';
        endHandle.appendChild(t3);
        endHandle.addEventListener('pointerdown', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            beginEdgeDragEndLengthAndAnchor(ev, edge, geom);
        });

        edgeHandlesGroup.appendChild(startHandle);
        edgeHandlesGroup.appendChild(midHandle);
        edgeHandlesGroup.appendChild(endHandle);
    }

    // کشیدن دستگیره نقطه شروع خط روی کادر اول
    function beginEdgeDragAnchor(startEv, edge, geom, which) {
        const startClientX = startEv.clientX;
        const startClientY = startEv.clientY;
        const origOffset = Number(which === 'start' ? edge.startOffset : edge.endOffset) || 0;

        function onMove(ev) {
            const dx = (ev.clientX - startClientX) / state.viewport.zoom;
            const dy = (ev.clientY - startClientY) / state.viewport.zoom;
            const delta = geom.mode === 'vertical' ? dx : dy;
            if (which === 'start') {
                edge.startOffset = Math.round(origOffset + delta);
            } else {
                edge.endOffset = Math.round(origOffset + delta);
            }
            renderEdges();
            updateInspector();
            markDirty();
        }

        function onUp() {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
        }

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
    }

    // کشیدن دستگیره میانی (یا خود خط) به چپ و راست و بالا و پایین
    function beginEdgeDragMid(startEv, edge, geom) {
        const startClientX = startEv.clientX;
        const startClientY = startEv.clientY;
        const origShift = Number(edge.shiftOffset) || 0;
        const origMid = Number(edge.midOffset) || 0;
        let moved = false;

        function onMove(ev) {
            const dxScreen = ev.clientX - startClientX;
            const dyScreen = ev.clientY - startClientY;
            if (!moved && Math.hypot(dxScreen, dyScreen) < 3) return;
            moved = true;

            const dx = dxScreen / state.viewport.zoom;
            const dy = dyScreen / state.viewport.zoom;

            if (geom.mode === 'vertical') {
                edge.shiftOffset = Math.round(origShift + dx);
                edge.midOffset = Math.round(origMid + dy);
            } else {
                edge.midOffset = Math.round(origMid + dx);
                edge.shiftOffset = Math.round(origShift + dy);
            }

            renderEdges();
            updateInspector();
            markDirty();
        }

        function onUp() {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
        }

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
    }

    // کشیدن دستگیره انتهایی برای کوتاه و بلند کردن طول خط + جابجایی چپ/راست انتهای خط
    function beginEdgeDragEndLengthAndAnchor(startEv, edge, geom) {
        const toNode = getNodeById(edge.to);
        if (!toNode) return;

        const startClientX = startEv.clientX;
        const startClientY = startEv.clientY;
        const origEndOffset = Number(edge.endOffset) || 0;
        const origSpan = geom.spanLength;

        function onMove(ev) {
            const dx = (ev.clientX - startClientX) / state.viewport.zoom;
            const dy = (ev.clientY - startClientY) / state.viewport.zoom;

            if (geom.mode === 'vertical') {
                edge.endOffset = Math.round(origEndOffset + dx);
                const newSpan = Math.max(16, Math.round(origSpan + dy * geom.dirSign));
                setEdgeSpanLength(edge, newSpan);
            } else {
                edge.endOffset = Math.round(origEndOffset + dy);
                const newSpan = Math.max(16, Math.round(origSpan + dx * geom.dirSign));
                setEdgeSpanLength(edge, newSpan);
            }
        }

        function onUp() {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
        }

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
    }

    // ساخت عنوان مستقل جدید
    function createStandaloneNode() {
        hideContextMenu();
        if (state.editingNodeId) {
            finishEditingNode(state.editingNodeId);
        }

        const rect = canvasViewport.getBoundingClientRect();
        const defaultText = 'عنوان جدید';
        const fontFamily = state.defaults.fontFamily;
        const fontSize = state.defaults.fontSize;
        const width = measureTitleWidth(defaultText, fontFamily, fontSize);
        const height = Math.max(DEFAULT_NODE_HEIGHT, measureTitleMinHeight(defaultText, fontSize));

        const centerStageX = (rect.width / 2 - state.viewport.panX) / state.viewport.zoom - width / 2;
        const topStageY = ((state.nodes.length === 0 ? rect.height * 0.22 : rect.height * 0.42) - state.viewport.panY) / state.viewport.zoom;

        const pos = findNonOverlappingSpot(centerStageX, topStageY, width, height, 'children');

        const newNode = {
            id: uid('node'),
            text: defaultText,
            x: pos.x,
            y: pos.y,
            width,
            height,
            customWidth: null,
            fontFamily,
            fontSize
        };

        state.nodes.push(newNode);
        mountNodeDom(newNode);
        updateEmptyHint();
        renderEdges();
        markDirty();
        startEditingNode(newNode.id, true);
    }

    // ساخت عنوان مرتبط از طریق کلیک راست (هم‌رده یا پایین‌رده)
    function createConnectedNode(sourceNodeId, relationType) {
        hideContextMenu();
        const source = getNodeById(sourceNodeId);
        if (!source) return;

        if (state.editingNodeId) {
            finishEditingNode(state.editingNodeId);
        }

        const defaultText = relationType === 'peer' ? 'عنوان هم‌رده' : 'عنوان پایین‌رده';
        const fontFamily = source.fontFamily || state.defaults.fontFamily;
        const fontSize = source.fontSize || state.defaults.fontSize;
        const width = measureTitleWidth(defaultText, fontFamily, fontSize);
        const height = Math.max(DEFAULT_NODE_HEIGHT, measureTitleMinHeight(defaultText, fontSize));

        let targetX, targetY, dirMode;
        if (relationType === 'peer') {
            targetX = source.x - width - 74;
            targetY = source.y + Math.round((source.height - height) / 2);
            dirMode = 'horizontal-rtl';
        } else {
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
            width,
            height,
            customWidth: null,
            fontFamily,
            fontSize
        };

        const newEdge = {
            id: uid('edge'),
            from: source.id,
            to: newNode.id,
            type: relationType,
            startOffset: 0,
            endOffset: 0,
            shiftOffset: 0,
            midOffset: 0,
            lineStyle: 'auto'
        };

        state.nodes.push(newNode);
        state.edges.push(newEdge);

        mountNodeDom(newNode);
        updateEmptyHint();
        renderEdges();
        markDirty();
        startEditingNode(newNode.id, true);
    }

    function deleteNodeById(nodeId) {
        hideContextMenu();
        if (!nodeId) return;
        if (state.linkingFromNodeId === nodeId || state.pendingLinkTargetId === nodeId) {
            cancelLinkingMode();
        }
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

    function deleteEdgeById(edgeId) {
        if (!edgeId) return;
        const idx = state.edges.findIndex((e) => e.id === edgeId);
        if (idx === -1) return;
        state.edges.splice(idx, 1);
        if (state.selectedEdgeId === edgeId) {
            state.selectedEdgeId = null;
        }
        renderEdges();
        updateInspector();
        markDirty();
    }

    // اعمال فونت یا سایز فونت به کادر انتخاب‌شده یا کل چارت
    function applyTypographyChange(newFontFamily, newFontSize, forceAll = false) {
        const fontFamily = FONT_STACKS[newFontFamily] ? newFontFamily : state.defaults.fontFamily;
        const fontSize = clamp(Number(newFontSize) || state.defaults.fontSize, 10, 48);

        state.defaults.fontFamily = fontFamily;
        state.defaults.fontSize = fontSize;

        const selectedNode = getNodeById(state.selectedNodeId);
        const targets = (!forceAll && selectedNode) ? [selectedNode] : state.nodes;

        for (const n of targets) {
            n.fontFamily = fontFamily;
            n.fontSize = fontSize;
            syncNodeAutoDimensions(n);
            syncNodeDomPositionAndSize(n);
        }

        renderEdges();
        updateInspector();
        if (targets.length > 0) {
            markDirty();
        }
    }

    function openContextMenu(nodeId, clientX, clientY) {
        state.contextNodeId = nodeId;
        contextMenu.classList.add('open');
        contextMenu.setAttribute('aria-hidden', 'false');

        const menuW = 225;
        const menuH = 235;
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

    // فعال‌سازی حالت «رسم خط» از عنوان اول به عنوان بعدی
    function startLinkingMode(sourceNodeId) {
        hideContextMenu();
        const source = getNodeById(sourceNodeId);
        if (!source) return;

        if (state.editingNodeId) {
            finishEditingNode(state.editingNodeId);
        }

        cancelLinkingMode();
        state.linkingFromNodeId = sourceNodeId;
        selectNode(sourceNodeId);

        const dom = nodeDomMap.get(sourceNodeId);
        if (dom) dom.el.classList.add('linking-source');
        canvasViewport.classList.add('linking-active');

        if (linkingBannerText) {
            linkingBannerText.textContent = `رسم خط از «${source.text}»: اکنون روی عنوان بعدی کلیک کنید...`;
        }
        if (linkingModeBanner) {
            linkingModeBanner.style.display = 'inline-flex';
        }
    }

    function cancelLinkingMode() {
        state.linkingFromNodeId = null;
        state.pendingLinkTargetId = null;
        canvasViewport.classList.remove('linking-active');
        for (const dom of nodeDomMap.values()) {
            dom.el.classList.remove('linking-source');
        }
        if (tempLinkingPath) {
            tempLinkingPath.style.display = 'none';
            tempLinkingPath.setAttribute('d', '');
        }
        if (linkingModeBanner) {
            linkingModeBanner.style.display = 'none';
        }
    }

    function openRelationTypeModal(fromNodeId, toNodeId) {
        const fromNode = getNodeById(fromNodeId);
        const toNode = getNodeById(toNodeId);
        if (!fromNode || !toNode) {
            cancelLinkingMode();
            return;
        }

        state.pendingLinkTargetId = toNodeId;
        if (tempLinkingPath) {
            tempLinkingPath.style.display = 'none';
        }
        if (relationModalDesc) {
            relationModalDesc.textContent = `خط اتصال بین «${fromNode.text}» و «${toNode.text}» از کدام نوع رسم شود؟`;
        }
        relationTypeModal.classList.add('open');
        relationTypeModal.setAttribute('aria-hidden', 'false');
    }

    function closeRelationTypeModal(cancelAll = true) {
        relationTypeModal.classList.remove('open');
        relationTypeModal.setAttribute('aria-hidden', 'true');
        if (cancelAll) {
            cancelLinkingMode();
        }
    }

    function confirmManualLineDraw(relationType) {
        const fromId = state.linkingFromNodeId;
        const toId = state.pendingLinkTargetId;
        closeRelationTypeModal(true);

        if (!fromId || !toId || fromId === toId) return;
        const fromNode = getNodeById(fromId);
        const toNode = getNodeById(toId);
        if (!fromNode || !toNode) return;

        // اگر قبلاً بین این دو عنوان خطی وجود داشته، نوع و جهت آن به‌روزرسانی شود
        let edge = state.edges.find(
            (e) => (e.from === fromId && e.to === toId) || (e.from === toId && e.to === fromId)
        );

        if (edge) {
            edge.from = fromId;
            edge.to = toId;
            edge.type = relationType;
            edge.startOffset = 0;
            edge.endOffset = 0;
            edge.shiftOffset = 0;
            edge.midOffset = 0;
            edge.lineStyle = 'auto';
        } else {
            edge = {
                id: uid('edge'),
                from: fromId,
                to: toId,
                type: relationType,
                startOffset: 0,
                endOffset: 0,
                shiftOffset: 0,
                midOffset: 0,
                lineStyle: 'auto'
            };
            state.edges.push(edge);
        }

        selectEdge(edge.id);
        markDirty();
        showToast(relationType === 'peer' ? 'خط هم‌رده رسم شد.' : 'خط پایین‌رده رسم شد.');
    }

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
                        defaults: state.defaults,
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

        // لحاظ کردن مسیرهای ویرایش‌شده خطوط اتصال در کادر چاپ
        for (const e of state.edges) {
            const fn = getNodeById(e.from);
            const tn = getNodeById(e.to);
            if (!fn || !tn) continue;
            const g = computeEdgeGeometry(fn, tn, e);
            if (g.minX < minX) minX = g.minX;
            if (g.maxX > maxX) maxX = g.maxX;
            if (g.minY < minY) minY = g.minY;
            if (g.maxY > maxY) maxY = g.maxY;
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

        for (const edge of state.edges) {
            const fromNode = getNodeById(edge.from);
            const toNode = getNodeById(edge.to);
            if (!fromNode || !toNode) continue;

            const geom = computeEdgeGeometry(fromNode, toNode, edge);
            const isPeer = edge.type === 'peer';
            const isDashed = edge.lineStyle === 'dashed' || (edge.lineStyle !== 'solid' && isPeer);
            const stroke = isPeer ? '#0a8754' : '#2b4acb';
            const dashAttr = isDashed ? `stroke-dasharray="7 5"` : '';
            const markerAttr = !isPeer ? `marker-end="url(#printArrowSub)"` : '';

            parts.push(
                `<path d="${geom.d}" fill="none" stroke="${stroke}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" ${dashAttr} ${markerAttr} />`
            );
            parts.push(`<circle cx="${geom.x1}" cy="${geom.y1}" r="4" fill="${stroke}" />`);
            if (isPeer) {
                parts.push(`<circle cx="${geom.x2}" cy="${geom.y2}" r="4" fill="${stroke}" />`);
            }
        }

        for (const node of state.nodes) {
            const fStack = escapeXml(getFontStack(node.fontFamily));
            const fSize = Number(node.fontSize) || 16;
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
                        <div xmlns="http://www.w3.org/1999/xhtml" class="print-fo-label" style="font-family:${fStack};font-size:${fSize}px;">${escapeXml(node.text)}</div>
                    </foreignObject>
                </g>
            `);
        }

        parts.push(`</svg>`);
        return parts.join('');
    }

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

    function setupCanvasInteractions() {
        canvasViewport.addEventListener('pointerdown', (e) => {
            if (
                e.target !== canvasViewport &&
                e.target !== canvasStage &&
                e.target.id !== 'connectionsSvg' &&
                e.target.id !== 'edgeHandlesSvg'
            ) {
                return;
            }
            hideContextMenu();
            if (state.editingNodeId) {
                finishEditingNode(state.editingNodeId);
            }
            selectNode(null);
            selectEdge(null);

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

        canvasViewport.addEventListener('pointermove', (e) => {
            if (!state.linkingFromNodeId || state.pendingLinkTargetId) return;
            const source = getNodeById(state.linkingFromNodeId);
            if (!source || !tempLinkingPath) return;

            const rect = canvasViewport.getBoundingClientRect();
            const targetX = Math.round((e.clientX - rect.left - state.viewport.panX) / state.viewport.zoom);
            const targetY = Math.round((e.clientY - rect.top - state.viewport.panY) / state.viewport.zoom);
            const startX = Math.round(source.x + source.width / 2);
            const startY = Math.round(source.y + source.height / 2);

            tempLinkingPath.style.display = 'block';
            tempLinkingPath.setAttribute('d', `M ${startX} ${startY} L ${targetX} ${targetY}`);
        });

        canvasViewport.addEventListener('wheel', (e) => {
            e.preventDefault();
            const delta = e.deltaY < 0 ? 0.08 : -0.08;
            setZoom(state.viewport.zoom + delta);
        }, { passive: false });

        document.addEventListener('pointerdown', (e) => {
            if (!contextMenu.contains(e.target)) {
                hideContextMenu();
            }
        });

        document.addEventListener('keydown', (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                e.preventDefault();
                saveChart();
                return;
            }
            if (e.key === 'Escape') {
                hideContextMenu();
                if (relationTypeModal && relationTypeModal.classList.contains('open')) {
                    closeRelationTypeModal(true);
                    return;
                }
                if (state.linkingFromNodeId) {
                    cancelLinkingMode();
                    return;
                }
                if (printModal.classList.contains('open')) {
                    closePrintModal();
                }
            }
            if ((e.key === 'Delete' || e.key === 'Backspace') && !state.editingNodeId) {
                const activeTag = document.activeElement ? document.activeElement.tagName : '';
                if (activeTag !== 'INPUT' && activeTag !== 'TEXTAREA' && activeTag !== 'SELECT') {
                    if (state.selectedNodeId) {
                        e.preventDefault();
                        deleteNodeById(state.selectedNodeId);
                    } else if (state.selectedEdgeId) {
                        e.preventDefault();
                        deleteEdgeById(state.selectedEdgeId);
                    }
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

        // کنترل‌های فونت و سایز فونت
        fontFamilySelect.addEventListener('change', () => {
            applyTypographyChange(fontFamilySelect.value, Number(fontSizeSelect.value), false);
        });

        fontSizeSelect.addEventListener('change', () => {
            applyTypographyChange(fontFamilySelect.value, Number(fontSizeSelect.value), false);
        });

        fontSizeUpBtn.addEventListener('click', () => {
            const cur = Number(fontSizeSelect.value) || 16;
            const next = FONT_SIZE_STEPS.find((s) => s > cur) || Math.min(48, cur + 2);
            applyTypographyChange(fontFamilySelect.value, next, false);
        });

        fontSizeDownBtn.addEventListener('click', () => {
            const cur = Number(fontSizeSelect.value) || 16;
            const prev = [...FONT_SIZE_STEPS].reverse().find((s) => s < cur) || Math.max(10, cur - 2);
            applyTypographyChange(fontFamilySelect.value, prev, false);
        });

        applyFontAllBtn.addEventListener('click', () => {
            applyTypographyChange(fontFamilySelect.value, Number(fontSizeSelect.value), true);
            showToast('فونت و سایز انتخابی به تمام عناوین چارت اعمال شد.');
        });

        // رویدادهای منوی کلیک راست روی کادر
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

        ctxDrawLine.addEventListener('click', () => {
            if (state.contextNodeId) {
                startLinkingMode(state.contextNodeId);
            }
        });

        if (cancelLinkingBtn) {
            cancelLinkingBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                cancelLinkingMode();
            });
        }

        if (chooseRelationPeerBtn) {
            chooseRelationPeerBtn.addEventListener('click', () => confirmManualLineDraw('peer'));
        }
        if (chooseRelationSubordinateBtn) {
            chooseRelationSubordinateBtn.addEventListener('click', () => confirmManualLineDraw('subordinate'));
        }
        if (closeRelationModalBtn) {
            closeRelationModalBtn.addEventListener('click', () => closeRelationTypeModal(true));
        }
        if (cancelRelationModalBtn) {
            cancelRelationModalBtn.addEventListener('click', () => closeRelationTypeModal(true));
        }
        if (relationTypeModal) {
            relationTypeModal.addEventListener('click', (e) => {
                if (e.target === relationTypeModal) {
                    closeRelationTypeModal(true);
                }
            });
        }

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

        // کنترل‌های عددی طول و ارتفاع کادر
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

        // کنترل‌های ویرایش خط اتصال (چپ / راست / کوتاه‌تر / بلندتر / طول دقیق / بازنشانی)
        function shiftSelectedEdgeHorizontal(deltaX) {
            const edge = getEdgeById(state.selectedEdgeId);
            if (!edge) return;
            const fn = getNodeById(edge.from);
            const tn = getNodeById(edge.to);
            if (!fn || !tn) return;
            const geom = computeEdgeGeometry(fn, tn, edge);
            if (geom.mode === 'vertical') {
                edge.shiftOffset = (Number(edge.shiftOffset) || 0) + deltaX;
            } else {
                edge.midOffset = (Number(edge.midOffset) || 0) + deltaX;
            }
            renderEdges();
            updateInspector();
            markDirty();
        }

        edgeMoveRightBtn.addEventListener('click', () => shiftSelectedEdgeHorizontal(14));
        edgeMoveLeftBtn.addEventListener('click', () => shiftSelectedEdgeHorizontal(-14));

        edgeShorterBtn.addEventListener('click', () => {
            const edge = getEdgeById(state.selectedEdgeId);
            if (!edge) return;
            const fn = getNodeById(edge.from);
            const tn = getNodeById(edge.to);
            if (!fn || !tn) return;
            const geom = computeEdgeGeometry(fn, tn, edge);
            setEdgeSpanLength(edge, geom.spanLength - 18);
        });

        edgeLongerBtn.addEventListener('click', () => {
            const edge = getEdgeById(state.selectedEdgeId);
            if (!edge) return;
            const fn = getNodeById(edge.from);
            const tn = getNodeById(edge.to);
            if (!fn || !tn) return;
            const geom = computeEdgeGeometry(fn, tn, edge);
            setEdgeSpanLength(edge, geom.spanLength + 18);
        });

        edgeLengthInput.addEventListener('input', () => {
            const edge = getEdgeById(state.selectedEdgeId);
            if (!edge) return;
            const val = parseInt(edgeLengthInput.value, 10);
            if (!Number.isNaN(val) && val >= 16 && val <= 1500) {
                setEdgeSpanLength(edge, val);
            }
        });

        edgeStyleSelect.addEventListener('change', () => {
            const edge = getEdgeById(state.selectedEdgeId);
            if (!edge) return;
            edge.lineStyle = edgeStyleSelect.value;
            renderEdges();
            markDirty();
        });

        edgeResetBtn.addEventListener('click', () => {
            const edge = getEdgeById(state.selectedEdgeId);
            if (!edge) return;
            edge.startOffset = 0;
            edge.endOffset = 0;
            edge.shiftOffset = 0;
            edge.midOffset = 0;
            edge.lineStyle = 'auto';
            renderEdges();
            updateInspector();
            markDirty();
        });

        edgeDeleteBtn.addEventListener('click', () => {
            if (state.selectedEdgeId) {
                deleteEdgeById(state.selectedEdgeId);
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

    function init() {
        const initData = boot.initialData || {};

        if (initData.defaults && typeof initData.defaults === 'object') {
            if (initData.defaults.fontFamily && FONT_STACKS[initData.defaults.fontFamily]) {
                state.defaults.fontFamily = initData.defaults.fontFamily;
            }
            if (initData.defaults.fontSize) {
                state.defaults.fontSize = clamp(Number(initData.defaults.fontSize) || 16, 10, 48);
            }
        }

        if (Array.isArray(initData.nodes)) {
            state.nodes = initData.nodes.map((n) => ({
                id: String(n.id || uid('node')),
                text: String(n.text || 'عنوان'),
                x: Number(n.x) || 100,
                y: Number(n.y) || 100,
                width: Math.max(110, Number(n.width) || MIN_NODE_WIDTH),
                height: Math.max(46, Number(n.height) || DEFAULT_NODE_HEIGHT),
                customWidth: n.customWidth != null ? Number(n.customWidth) : null,
                fontFamily: FONT_STACKS[n.fontFamily] ? n.fontFamily : state.defaults.fontFamily,
                fontSize: clamp(Number(n.fontSize) || state.defaults.fontSize, 10, 48)
            }));
        }

        if (Array.isArray(initData.edges)) {
            state.edges = initData.edges.map((e) => ({
                id: String(e.id || uid('edge')),
                from: String(e.from),
                to: String(e.to),
                type: e.type === 'peer' ? 'peer' : 'subordinate',
                startOffset: Number(e.startOffset) || 0,
                endOffset: Number(e.endOffset) || 0,
                shiftOffset: Number(e.shiftOffset) || 0,
                midOffset: Number(e.midOffset) || 0,
                lineStyle: e.lineStyle || 'auto'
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
