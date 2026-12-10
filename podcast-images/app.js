document.addEventListener('DOMContentLoaded', () => {
    const FONT_LOAD_DELAY_MS = 200;
    const COVER_CANVAS_SIZE = 1440;
    const PORTRAIT_CANVAS_WIDTH = 1440;
    const PORTRAIT_CANVAS_HEIGHT = 2560;
    /** Episode title never shrinks below this size in portrait; it wraps onto more lines instead. */
    const PORTRAIT_MIN_TITLE_SIZE = 120;
    const PORTRAIT_MAX_TITLE_LINES = 4;

    const SERIES_TITLE_Y = 200;
    const SERIES_TITLE_SIZE = 190;
    const EPISODE_TITLE_SIZE = 200;
    const COVER_EPISODE_TITLE_Y_OFFSET = 100;
    const EPISODE_TITLE_BOTTOM_MIN_GAP = 150;
    const EPISODE_TITLE_BOTTOM_EXTRA = 30;

    const SUNBURST_RAY_COUNT = 24;
    const SUNBURST_RADIUS_PADDING = 100;
    const CHEVRON_HEIGHT_RATIO = 0.55;
    const DIVIDER_LINE_WIDTH = 14;

    const STATE = {
        participants: [] // stores { id, name, imgObj, imgSrc }
    };

    const canvas = document.getElementById('thumbnail-canvas');
    const ctx = canvas.getContext('2d');

    let previewFrameScheduled = false;
    function refreshPreview() {
        if (previewFrameScheduled) return;
        previewFrameScheduled = true;
        requestAnimationFrame(() => {
            previewFrameScheduled = false;
            renderCanvas(ctx);
        });
    }

    document.fonts.ready.then(() => {
        setTimeout(refreshPreview, FONT_LOAD_DELAY_MS);
    });

    // Inputs
    const seriesTitleInput = document.getElementById('seriesTitle');
    const episodeTitleInput = document.getElementById('episodeTitle');
    const episodeNumberInput = document.getElementById('episodeNumber');
    const themeColorInput = document.getElementById('themeColor');
    const backgroundPatternSelect = document.getElementById('backgroundPattern');

    // Buttons
    const generateBtn = document.getElementById('generate-btn');
    const downloadBtn = document.getElementById('download-btn');
    const downloadCoverBtn = document.getElementById('download-cover-btn');
    const downloadPortraitBtn = document.getElementById('download-portrait-btn');
    const addParticipantBtn = document.getElementById('add-participant');

    // Form elements
    const participantsList = document.getElementById('participants-list');
    const participantTemplate = document.getElementById('participant-template');

    function slugifyEpisodeFilename(title) {
        return title.replace(/[^a-z0-9]+/gi, '-').toLowerCase();
    }

    function createParticipantRow(initialName = '', initialImageUrl = null) {
        const id = Date.now().toString() + Math.random().toString();
        const clone = participantTemplate.content.cloneNode(true);
        const row = clone.querySelector('.participant-item');
        row.dataset.id = id;

        const nameInput = clone.querySelector('.participant-name');
        const fileInput = clone.querySelector('.participant-image-input');
        const fileNameDisplay = clone.querySelector('.file-name');
        const removeBtn = clone.querySelector('.btn-remove-participant');

        const participantObj = { id, name: initialName || 'Guest', imgObj: null, imgSrc: '' };
        STATE.participants.push(participantObj);

        if (initialName) {
            nameInput.value = initialName;
        }

        if (initialImageUrl) {
            const fileName = initialImageUrl.split('/').pop();
            fileNameDisplay.textContent = fileName;
            const img = new Image();
            img.onload = function () {
                participantObj.imgObj = img;
                participantObj.imgSrc = initialImageUrl;
                refreshPreview();
            };
            img.src = initialImageUrl;
        }

        nameInput.addEventListener('input', (e) => {
            participantObj.name = e.target.value;
            refreshPreview();
        });

        fileInput.addEventListener('change', (e) => {
            if (e.target.files && e.target.files[0]) {
                const file = e.target.files[0];
                fileNameDisplay.textContent = file.name;

                const reader = new FileReader();
                reader.onload = function (event) {
                    const img = new Image();
                    img.onload = function () {
                        participantObj.imgObj = img;
                        participantObj.imgSrc = event.target.result;
                        refreshPreview();
                    };
                    img.src = event.target.result;
                };
                reader.readAsDataURL(file);
            }
        });

        removeBtn.addEventListener('click', () => {
            STATE.participants = STATE.participants.filter(p => p.id !== id);
            row.remove();
            refreshPreview();
        });

        participantsList.appendChild(clone);
    }

    // Add initial participant rows from defaults
    const defaultParticipants = [
        'Tony-Kelly.png',
        'Bob-Walker.jpeg',
        'Steve-Fenton.png'
    ];

    defaultParticipants.forEach(filename => {
        // Extract name and remove extension, replace hyphens with spaces
        const name = filename.replace(/\.[^/.]+$/, "").replace(/-/g, " ");
        createParticipantRow(name, `defaults/Participants/${filename}`);
    });

    addParticipantBtn.addEventListener('click', () => {
        createParticipantRow();
        refreshPreview();
    });

    seriesTitleInput.addEventListener('input', refreshPreview);
    episodeTitleInput.addEventListener('input', refreshPreview);
    episodeNumberInput.addEventListener('input', refreshPreview);
    themeColorInput.addEventListener('input', refreshPreview);
    if (backgroundPatternSelect) {
        backgroundPatternSelect.addEventListener('change', refreshPreview);
    }

    // Render Canvas
    generateBtn.addEventListener('click', () => {
        refreshPreview();
        downloadBtn.disabled = false;
        downloadCoverBtn.disabled = false;
        downloadPortraitBtn.disabled = false;
    });

    downloadBtn.addEventListener('click', () => {
        const link = document.createElement('a');
        const episodeFileName = slugifyEpisodeFilename(episodeTitleInput.value);
        link.download = `${episodeFileName}.png`;
        link.href = canvas.toDataURL('image/png');
        link.click();
    });

    function downloadOffscreen(width, height, render, suffix) {
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = width;
        tempCanvas.height = height;
        render(tempCanvas.getContext('2d'));

        const link = document.createElement('a');
        const episodeFileName = slugifyEpisodeFilename(episodeTitleInput.value);
        link.download = `${episodeFileName}-${suffix}.png`;
        link.href = tempCanvas.toDataURL('image/png');
        link.click();
    }

    downloadCoverBtn.addEventListener('click', () => {
        downloadOffscreen(COVER_CANVAS_SIZE, COVER_CANVAS_SIZE, (c) => renderCanvas(c, true), 'cover');
    });

    downloadPortraitBtn.addEventListener('click', () => {
        downloadOffscreen(PORTRAIT_CANVAS_WIDTH, PORTRAIT_CANVAS_HEIGHT, renderPortraitCanvas, 'portrait');
    });

    // ----------------------------------------------------
    // Canvas drawing
    // ----------------------------------------------------
    function renderCanvas(renderCtx, isCover = false) {
        const width = renderCtx.canvas.width;
        const height = renderCtx.canvas.height;
        const themeColor = themeColorInput.value;
        const pattern = backgroundPatternSelect ? backgroundPatternSelect.value : 'chevron';

        renderCtx.fillStyle = '#111';
        renderCtx.fillRect(0, 0, width, height);

        if (pattern === 'sunburst') {
            drawSunburst(renderCtx, width, height, themeColor);
        } else {
            drawChevron(renderCtx, width, height, themeColor);
        }
        drawHalftone(renderCtx, width, height);

        if (!isCover) {
            drawParticipants(renderCtx, width, height);
            drawEpisodeNumber(renderCtx, width, height, episodeNumberInput.value, themeColor);
        }

        drawText(renderCtx, seriesTitleInput.value, width / 2, SERIES_TITLE_Y, SERIES_TITLE_SIZE, '#ffffff', true, -0.05);

        const balancedTitle = balanceText(episodeTitleInput.value);
        if (isCover) {
            drawText(renderCtx, balancedTitle, width / 2, height / 2 + COVER_EPISODE_TITLE_Y_OFFSET, EPISODE_TITLE_SIZE, '#ffea00', false, 0, true);
        } else {
            drawText(
                renderCtx,
                balancedTitle,
                width / 2,
                height - Math.max(EPISODE_TITLE_BOTTOM_MIN_GAP, height / 8) - EPISODE_TITLE_BOTTOM_EXTRA,
                EPISODE_TITLE_SIZE,
                '#ffea00',
                false,
                0,
                true
            );
        }
    }

    /**
     * Portrait (1440x2560) layout: series and episode title stacked at the top,
     * participant panels in a grid below, episode number stuck on the grid's top-right corner.
     */
    function renderPortraitCanvas(renderCtx) {
        const width = renderCtx.canvas.width;
        const height = renderCtx.canvas.height;
        const themeColor = themeColorInput.value;
        const pattern = backgroundPatternSelect ? backgroundPatternSelect.value : 'chevron';

        const padX = 110;
        const textMaxWidth = width - 2 * padX;
        const centerX = width / 2;

        // Measure the text first so the participant zone can take whatever is left.
        const seriesSize = fitFontSize(renderCtx, seriesTitleInput.value, textMaxWidth, SERIES_TITLE_SIZE, 80);
        const title = fitWrappedTitle(renderCtx, episodeTitleInput.value, textMaxWidth);
        const titleBlockH = title.lines.length * title.size * 1.1;

        const seriesY = 120 + seriesSize / 2;
        const titleTop = seriesY + seriesSize / 2 + 80;
        const titleCenterY = titleTop + titleBlockH / 2;
        const textBottom = titleTop + titleBlockH + title.size * 0.1; // allow for 3D extrusion

        const zoneTop = textBottom + 170;
        const zone = { x: 90, y: zoneTop, w: width - 180, h: height - zoneTop - 120 };

        renderCtx.fillStyle = '#111';
        renderCtx.fillRect(0, 0, width, height);

        if (pattern === 'sunburst') {
            drawSunburst(renderCtx, width, height, themeColor, { x: width / 2, y: zone.y + zone.h / 2 });
        } else {
            // Peak just under the text so the titles sit on the lighter half and the panels on the solid half.
            const peakY = textBottom + 60;
            drawChevron(renderCtx, width, height, themeColor, { peakY, sideY: peakY + width * 0.32 });
        }
        drawHalftone(renderCtx, width, height);

        const grid = drawParticipantsInZone(renderCtx, zone);

        // Stick the episode number on the bottom-right corner of the last photo (name tags sit top-left).
        const corner = grid || { right: zone.x + zone.w, bottom: zone.y + zone.h };
        drawEpisodeNumber(renderCtx, width, height, episodeNumberInput.value, themeColor,
            { x: Math.min(corner.right, width - 175), y: Math.min(corner.bottom, height - 170) }, 0.8);

        drawText(renderCtx, seriesTitleInput.value, centerX, seriesY, seriesSize, '#ffffff', true, -0.05);
        // Shift left by half the extrusion depth so the 3D title looks optically centred.
        drawText(renderCtx, title.lines, centerX - title.size * 0.05, titleCenterY, title.size, '#ffea00', false, 0, true);
    }

    /** Largest size (down to minSize) at which a single line fits maxWidth. */
    function fitFontSize(ctx, text, maxWidth, maxSize, minSize) {
        if (!text) return maxSize;
        ctx.save();
        let size = maxSize;
        for (; size > minSize; size -= 5) {
            ctx.font = `${size}px "Bangers", impact, sans-serif`;
            if (ctx.measureText(text).width <= maxWidth) break;
        }
        ctx.restore();
        return size;
    }

    /**
     * Wraps the episode title to fit maxWidth, shrinking the font only when the title
     * would otherwise need more than PORTRAIT_MAX_TITLE_LINES lines. Lines are balanced.
     */
    function fitWrappedTitle(ctx, text, maxWidth) {
        ctx.save();
        let size = EPISODE_TITLE_SIZE;
        let lines = [text || ''];
        for (; size >= PORTRAIT_MIN_TITLE_SIZE; size -= 10) {
            ctx.font = `${size}px "Bangers", impact, sans-serif`;
            lines = balancedWrap(ctx, text || '', maxWidth);
            if (lines.length <= PORTRAIT_MAX_TITLE_LINES) break;
        }
        ctx.restore();
        return { size: Math.max(size, PORTRAIT_MIN_TITLE_SIZE), lines };
    }

    function greedyWrap(ctx, words, maxWidth) {
        const lines = [];
        let current = '';
        words.forEach((word) => {
            const candidate = current ? `${current} ${word}` : word;
            if (current && ctx.measureText(candidate).width > maxWidth) {
                lines.push(current);
                current = word;
            } else {
                current = candidate;
            }
        });
        if (current) lines.push(current);
        return lines;
    }

    /** Greedy wrap, then narrow the width as far as possible without adding a line, to even out lengths. */
    function balancedWrap(ctx, text, maxWidth) {
        const words = text.split(/\s+/).filter(Boolean);
        if (words.length === 0) return [''];
        let best = greedyWrap(ctx, words, maxWidth);
        for (let w = maxWidth - 20; w > 0; w -= 20) {
            const attempt = greedyWrap(ctx, words, w);
            if (attempt.length !== best.length) break;
            best = attempt;
        }
        return best;
    }

    /**
     * Lays participant panels out in a centred grid (1 column for one person, otherwise 2),
     * with each name tag over the panel's top-left. Returns the last panel's bottom-right corner.
     */
    function drawParticipantsInZone(ctx, zone) {
        const active = STATE.participants.filter(p => p.imgObj);
        if (active.length === 0) return null;

        const n = active.length;
        const cols = n === 1 ? 1 : 2;
        const rows = Math.ceil(n / cols);
        const gapX = 90;
        const gapY = 150; // room for the next row's name tag, which pokes above its panel
        const shadowOffset = 25;
        const maxAspect = n === 1 ? 1.35 : 1.6; // panel height / width

        const maxPanelW = n === 1 ? zone.w * 0.78 : (zone.w - (cols - 1) * gapX) / cols;
        const maxPanelH = (zone.h - (rows - 1) * gapY) / rows;
        const panelH = Math.max(140, Math.min(maxPanelH, maxPanelW * maxAspect));
        // When height is the constraint, narrow the panel so it doesn't become a wide letterbox.
        const panelW = Math.min(maxPanelW, panelH / 0.9);

        const gridH = rows * panelH + (rows - 1) * gapY;
        const startY = zone.y + (zone.h - gridH) / 2;

        ctx.save();
        const rects = active.map((p, idx) => {
            const row = Math.floor(idx / cols);
            const col = idx % cols;
            const inRow = Math.min(cols, n - row * cols);
            const rowW = inRow * panelW + (inRow - 1) * gapX;
            const rowX = zone.x + (zone.w - rowW - shadowOffset) / 2;
            const x = rowX + col * (panelW + gapX);
            const y = startY + row * (panelH + gapY);
            drawParticipantPanel(ctx, p, idx, x, y, panelW, panelH);
            return { p, idx, x, y };
        });
        // Name tags last so a tilted neighbour panel never covers one.
        rects.forEach(({ p, idx, x, y }) => {
            const jauntyAngle = -0.18 + (idx % 2 === 0 ? 0 : 0.06);
            drawParticipantName(ctx, p.name, x + Math.min(220, panelW * 0.4), y + 20, jauntyAngle);
        });
        ctx.restore();

        const last = rects[rects.length - 1];
        return { right: last.x + panelW, bottom: last.y + panelH };
    }

    function drawChevron(ctx, width, height, baseColor, geometry = null) {
        ctx.save();

        const chevronHeight = height * CHEVRON_HEIGHT_RATIO;
        const midY = height / 2;
        const peakY = geometry ? geometry.peakY : midY - chevronHeight / 2;
        const sideY = geometry ? geometry.sideY : midY + chevronHeight / 2;

        // Upper half (lighter color)
        ctx.fillStyle = lightenColor(baseColor, 40);
        ctx.fillRect(0, 0, width, height);

        // Lower half (solid block color)
        ctx.beginPath();
        ctx.moveTo(0, sideY);
        ctx.lineTo(width / 2, peakY);
        ctx.lineTo(width, sideY);
        ctx.lineTo(width, height);
        ctx.lineTo(0, height);
        ctx.closePath();

        ctx.fillStyle = baseColor;
        ctx.fill();

        // Dividing bold black line (chevron pointing up across full canvas width)
        const slope = (sideY - peakY) / (width / 2);
        const overreach = 20;
        ctx.beginPath();
        ctx.moveTo(-overreach, sideY + slope * overreach);
        ctx.lineTo(width / 2, peakY);
        ctx.lineTo(width + overreach, sideY + slope * overreach);

        ctx.lineWidth = DIVIDER_LINE_WIDTH;
        ctx.strokeStyle = '#000000';
        ctx.lineJoin = 'miter';
        ctx.miterLimit = 10;
        ctx.stroke();

        ctx.restore();
    }

    function drawSunburst(ctx, width, height, baseColor, origin = null) {
        ctx.save();
        ctx.translate(origin ? origin.x : width / 2, origin ? origin.y : height / 2);

        const rays = SUNBURST_RAY_COUNT;
        const radius = Math.sqrt(width * width + height * height) + SUNBURST_RADIUS_PADDING;

        for (let i = 0; i < rays; i++) {
            const angle = (i * Math.PI * 2) / rays;
            const nextAngle = ((i + 1) * Math.PI * 2) / rays;

            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
            ctx.lineTo(Math.cos(nextAngle) * radius, Math.sin(nextAngle) * radius);
            ctx.closePath();

            ctx.fillStyle = (i % 2 === 0) ? baseColor : lightenColor(baseColor, 40);
            ctx.fill();

            ctx.lineWidth = 12;
            ctx.strokeStyle = '#000000';
            ctx.stroke();
        }
        ctx.restore();
    }

    function drawHalftone(ctx, width, height) {
        ctx.save();
        ctx.globalCompositeOperation = 'overlay';
        ctx.globalAlpha = 0.2;
        ctx.fillStyle = '#000000';

        const spacing = 18;
        const dotRadius = 6;
        for (let y = 0; y < height; y += spacing) {
            for (let x = 0; x < width; x += spacing) {
                const shiftX = (y / spacing) % 2 === 0 ? 0 : spacing / 2;
                ctx.beginPath();
                ctx.arc(x + shiftX, y, dotRadius, 0, Math.PI * 2);
                ctx.fill();
            }
        }
        ctx.restore();
    }

    function drawParticipants(ctx, width, height) {
        const activeParticipants = STATE.participants.filter(p => p.imgObj);
        if (activeParticipants.length === 0) return;

        ctx.save();

        const padding = 120;
        const defaultParticipantCount = 3;
        const n = activeParticipants.length;
        const defaultPanelWidth =
            (width - padding * (defaultParticipantCount + 1)) / defaultParticipantCount;
        const panelWidth =
            n <= defaultParticipantCount
                ? defaultPanelWidth
                : (width - padding * (n + 1)) / n;
        const groupWidth = n * panelWidth + (n - 1) * padding;
        const startX = (width - groupWidth) / 2;
        const panelY = height / 2 - 280;
        const panelHeight = 800;

        activeParticipants.forEach((p, idx) => {
            const x = startX + idx * (panelWidth + padding);
            drawParticipantPanel(ctx, p, idx, x, panelY, panelWidth, panelHeight);
            const jauntyAngle = -0.18 + (idx % 2 === 0 ? 0 : 0.06);
            drawParticipantName(ctx, p.name, x + 220, panelY + 20, jauntyAngle);
        });

        ctx.restore();
    }

    /** Draws one comic panel (photo + halftone) with its top-left at (x, panelY). Name tag is drawn separately. */
    function drawParticipantPanel(ctx, p, idx, x, panelY, panelWidth, panelHeight) {
        ctx.save();
        ctx.translate(x + panelWidth / 2, panelY + panelHeight / 2);
        const rotate = (idx % 2 === 0) ? -0.04 : 0.04;
        ctx.rotate(rotate);
        ctx.translate(-(x + panelWidth / 2), -(panelY + panelHeight / 2));

        ctx.fillStyle = '#000000';
        ctx.fillRect(x + 25, panelY + 25, panelWidth, panelHeight);

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x, panelY, panelWidth, panelHeight);
        ctx.lineWidth = 15;
        ctx.strokeStyle = '#000000';
        ctx.strokeRect(x, panelY, panelWidth, panelHeight);

        ctx.save();
        const innerMargin = 15;
        const irX = x + innerMargin;
        const irY = panelY + innerMargin;
        const irW = panelWidth - innerMargin * 2;
        const irH = panelHeight - innerMargin * 2;

        ctx.beginPath();
        ctx.rect(irX, irY, irW, irH);
        ctx.clip();

        const imgRatio = p.imgObj.width / p.imgObj.height;
        const boxRatio = irW / irH;

        let drawW = irW;
        let drawH = irH;
        if (imgRatio > boxRatio) {
            drawW = irH * imgRatio;
            drawH = irH;
        } else {
            drawW = irW;
            drawH = irW / imgRatio;
        }
        const dx = irX + (irW - drawW) / 2;
        const dy = irY + (irH - drawH) / 2;

        ctx.filter = 'contrast(120%) saturate(120%) brightness(110%)';
        ctx.drawImage(p.imgObj, dx, dy, drawW, drawH);
        ctx.filter = 'none';

        const hSpacing = 12;
        const hRadius = 4;
        ctx.save();
        ctx.globalCompositeOperation = 'overlay';
        ctx.globalAlpha = 0.6;
        ctx.fillStyle = '#000';
        for (let hy = Math.floor(irY / hSpacing) * hSpacing; hy < irY + irH + hSpacing; hy += hSpacing) {
            for (let hx = Math.floor(irX / hSpacing) * hSpacing; hx < irX + irW + hSpacing; hx += hSpacing) {
                const shiftX = Math.floor(hy / hSpacing) % 2 === 0 ? 0 : hSpacing / 2;
                ctx.beginPath();
                ctx.arc(hx + shiftX, hy, hRadius, 0, Math.PI * 2);
                ctx.fill();
            }
        }
        ctx.restore();

        ctx.restore();
        ctx.restore();
    }

    function drawParticipantName(ctx, name, x, y, rotation) {
        if (!name.trim()) return;

        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rotation);

        ctx.font = '80px "Bangers", impact, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        const metrics = ctx.measureText(name);
        const textWidth = metrics.width;
        const boxPaddingW = 50;

        ctx.fillStyle = '#000';
        ctx.fillRect(-textWidth / 2 - boxPaddingW + 10, -50 + 10, textWidth + boxPaddingW * 2, 100);

        ctx.fillStyle = '#ffea00';
        ctx.fillRect(-textWidth / 2 - boxPaddingW, -50, textWidth + boxPaddingW * 2, 100);
        ctx.lineWidth = 8;
        ctx.strokeStyle = '#000';
        ctx.strokeRect(-textWidth / 2 - boxPaddingW, -50, textWidth + boxPaddingW * 2, 100);

        ctx.fillStyle = '#000000';
        ctx.fillText(name, 0, 5);

        ctx.restore();
    }

    function drawEpisodeNumber(ctx, width, height, text, themeColor, position = null, scale = 1) {
        if (!text) return;

        ctx.save();

        const x = position ? position.x : width - 300;
        const y = position ? position.y : 220;

        ctx.translate(x, y);
        ctx.scale(scale, scale);

        const points = 16;
        const outerRadius = 190;
        const innerRadius = 110;

        ctx.beginPath();
        for (let i = 0; i < points * 2; i++) {
            const r = i % 2 === 0 ? outerRadius : innerRadius;
            const angle = (i * Math.PI) / points;
            const px = Math.cos(angle) * r + 20;
            const py = Math.sin(angle) * r + 20;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = '#000000';
        ctx.fill();

        ctx.beginPath();
        for (let i = 0; i < points * 2; i++) {
            const rOffset = Math.random() * 20 - 10;
            const r = (i % 2 === 0 ? outerRadius : innerRadius) + rOffset;
            const angle = (i * Math.PI) / points;
            const px = Math.cos(angle) * r;
            const py = Math.sin(angle) * r;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.closePath();

        ctx.fillStyle = '#ffea00';
        ctx.fill();
        ctx.lineWidth = 15;
        ctx.strokeStyle = '#000000';
        ctx.stroke();

        ctx.font = '90px "Bangers", impact, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        ctx.lineWidth = 16;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#000000';
        ctx.strokeText(text, 0, 10);

        ctx.fillStyle = '#ff2a2a';
        ctx.fillText(text, 0, 10);

        ctx.restore();
    }

    function drawText(ctx, textParam, x, y, fontSize, fillStyle, isRotated = false, rotationAngle = 0, is3D = false) {
        if (!textParam) return;

        const lines = Array.isArray(textParam) ? textParam : [textParam];

        ctx.save();
        ctx.translate(x, y);
        if (isRotated) {
            ctx.rotate(rotationAngle);
        }

        ctx.font = `${fontSize}px "Bangers", impact, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        ctx.lineJoin = 'round';

        const lineHeight = fontSize * 1.1;
        const startY = -((lines.length - 1) * lineHeight) / 2;

        lines.forEach((line, index) => {
            const lineY = startY + index * lineHeight;

            if (is3D) {
                const extrudeDist = Math.round(fontSize * 0.1);
                ctx.fillStyle = '#000000';
                for (let i = extrudeDist; i > 0; i--) {
                    ctx.fillText(line, i, i + lineY);
                }
            } else {
                ctx.lineWidth = fontSize * 0.15;
                ctx.strokeStyle = '#000000';
                ctx.strokeText(line, 15, 15 + lineY);
            }

            ctx.lineWidth = fontSize * 0.12;
            ctx.strokeStyle = '#000000';
            ctx.strokeText(line, 0, lineY);

            ctx.fillStyle = fillStyle;
            ctx.fillText(line, 0, lineY);
        });

        ctx.restore();
    }

    function balanceText(text) {
        if (!text) return [""];
        const words = text.split(' ');
        if (words.length <= 1) return [text];

        let bestDiff = Infinity;
        let bestSplit = 1;

        for (let i = 1; i < words.length; i++) {
            const line1 = words.slice(0, i).join(' ');
            const line2 = words.slice(i).join(' ');
            const diff = Math.abs(line1.length - line2.length);
            if (diff < bestDiff) {
                bestDiff = diff;
                bestSplit = i;
            }
        }

        return [
            words.slice(0, bestSplit).join(' '),
            words.slice(bestSplit).join(' ')
        ];
    }

    function clampByte(value) {
        if (value < 1) return 0;
        if (value > 255) return 255;
        return value;
    }

    function lightenColor(color, percent) {
        const num = parseInt(color.replace("#", ""), 16);
        const amt = Math.round(2.55 * percent);
        const R = clampByte(((num >> 16) & 0xff) + amt);
        const G = clampByte(((num >> 8) & 0xff) + amt);
        const B = clampByte((num & 0xff) + amt);
        return "#" + (0x1000000 + R * 0x10000 + G * 0x100 + B).toString(16).slice(1);
    }
});
