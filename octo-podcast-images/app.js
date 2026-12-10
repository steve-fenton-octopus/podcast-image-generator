document.addEventListener('DOMContentLoaded', () => {
    const FONT_LOAD_DELAY_MS = 200;
    const COVER_CANVAS_SIZE = 1440;
    const PORTRAIT_CANVAS_WIDTH = 1440;
    const PORTRAIT_CANVAS_HEIGHT = 2560;

    // Palette
    const PALETTES = {
        dark: {
            canvas: '#272d3a',
            dotShift: -18, // dots are slightly darker than the canvas
            chevron: '#141820',
            photoBg: '#b3b9c6',
            text: '#ffffff',
            pillBg: '#ffffff',
            pillText: '#0d1117',
            panelShadow: 'rgba(0, 0, 0, 0.45)',
            pillShadow: 'rgba(0, 0, 0, 0.35)',
            logo: 'defaults/logo-dark.png'
        },
        light: {
            canvas: '#f3f4f6',
            dotShift: -16, // dots are slightly darker than the canvas
            chevron: '#ffffff',
            photoBg: '#b3b9c6',
            text: '#000000',
            pillBg: '#000000',
            pillText: '#ffffff',
            panelShadow: 'rgba(0, 0, 0, 0.18)',
            pillShadow: 'rgba(0, 0, 0, 0.25)',
            logo: 'defaults/logo-light.png'
        }
    };
    let P = PALETTES.dark; // palette in use for the current render

    // Fonts
    const SANS_FONT = '"Inter", "Helvetica Neue", Arial, sans-serif';
    const MONO_FONT = '"Courier Prime", "Courier New", monospace';

    // Layout (based on a 2560x1440 canvas)
    const LOGO_Y = 92;
    const LOGO_HEIGHT = 72; // height of the visible logo (icon) once trimmed

    const SERIES_TITLE_Y = 225;
    const SERIES_TITLE_SIZE = 84;
    const COVER_SERIES_TITLE_Y = 300;

    const EPISODE_TITLE_SIZE = 116;
    const EPISODE_TITLE_Y = 1290;
    const COVER_EPISODE_TITLE_SIZE = 130;
    const PORTRAIT_EPISODE_TITLE_SIZE = 130;
    /** Episode title never shrinks below this size in portrait; it wraps onto more lines instead. */
    const PORTRAIT_MIN_TITLE_SIZE = 90;
    const PORTRAIT_MAX_TITLE_LINES = 4;
    const PORTRAIT_BADGE_SCALE = 0.65;

    const CHEVRON_PEAK_Y = 385;
    const CHEVRON_SIDE_Y = 1255;
    const CHEVRON_LINE_WIDTH = 6;

    const DIAMOND_SPACING = 44;
    // Diamond half-diagonal grows from top to bottom of the canvas
    const DIAMOND_SIZE_TOP = 4;
    const DIAMOND_SIZE_BOTTOM = 15;

    const PANEL_Y = 448;
    const PANEL_WIDTH = 490;
    const PANEL_HEIGHT = 638;
    const PANEL_GAP = 210;
    const PANEL_BORDER = 5;
    const PANEL_RADIUS = 10;

    const NAME_PILL_HEIGHT = 78;
    const NAME_PILL_INSET = 34;
    const NAME_PILL_OFFSET = -6; // pill centre relative to the panel bottom edge
    const NAME_TEXT_SIZE = 42;

    const BADGE_X = 2305;
    const BADGE_Y = 242;
    const BADGE_POINTS = 8;
    const BADGE_OUTER_RADIUS = 232;
    const BADGE_INNER_RADIUS = 150;
    const BADGE_ROTATION = -0.12;
    const BADGE_TEXT_SIZE = 130;

    const STATE = {
        participants: [] // stores { id, name, imgObj, imgSrc }
    };

    const canvas = document.getElementById('thumbnail-canvas');
    const ctx = canvas.getContext('2d');

    // One logo per mode; each is trimmed to its visible (non-transparent) area once loaded
    const logos = {};
    Object.entries(PALETTES).forEach(([mode, palette]) => {
        const img = new Image();
        const logo = { img, loaded: false, crop: null };
        img.onload = () => {
            logo.crop = findOpaqueBounds(img);
            logo.loaded = true;
            refreshPreview();
        };
        img.src = palette.logo;
        logos[mode] = logo;
    });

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
    const borderColorInput = document.getElementById('borderColor');
    const colorModeInputs = document.querySelectorAll('input[name="colorMode"]');
    const chevronColorInput = document.getElementById('chevronColor');
    const chevronBorderColorInput = document.getElementById('chevronBorderColor');
    const canvasColorInput = document.getElementById('canvasColor');

    // Reset the chevron and canvas pickers to the defaults for the chosen mode
    function applyModeDefaults() {
        const palette = PALETTES[getColorMode()];
        chevronColorInput.value = palette.chevron;
        canvasColorInput.value = palette.canvas;
    }

    function getColorMode() {
        const checked = document.querySelector('input[name="colorMode"]:checked');
        return checked && PALETTES[checked.value] ? checked.value : 'dark';
    }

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
    borderColorInput.addEventListener('input', refreshPreview);
    colorModeInputs.forEach(input => input.addEventListener('change', () => {
        applyModeDefaults();
        refreshPreview();
    }));
    chevronColorInput.addEventListener('input', refreshPreview);
    chevronBorderColorInput.addEventListener('input', refreshPreview);
    canvasColorInput.addEventListener('input', refreshPreview);
    applyModeDefaults();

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
    let currentLogo = null;

    function renderCanvas(renderCtx, isCover = false) {
        const width = renderCtx.canvas.width;
        const height = renderCtx.canvas.height;
        const borderColor = borderColorInput.value;
        const mode = getColorMode();
        P = PALETTES[mode];
        currentLogo = logos[mode];

        drawBackground(renderCtx, width, height, isCover);
        drawLogo(renderCtx, width / 2, LOGO_Y);

        if (isCover) {
            drawSeriesTitle(renderCtx, seriesTitleInput.value, width / 2, COVER_SERIES_TITLE_Y);
            drawEpisodeTitle(renderCtx, balanceText(episodeTitleInput.value), width / 2, height * 0.68, COVER_EPISODE_TITLE_SIZE);
            return;
        }

        drawSeriesTitle(renderCtx, seriesTitleInput.value, width / 2, SERIES_TITLE_Y);
        drawParticipants(renderCtx, width, borderColor);
        drawEpisodeBadge(renderCtx, episodeNumberInput.value, width);
        drawEpisodeTitle(renderCtx, [episodeTitleInput.value], width / 2, EPISODE_TITLE_Y, EPISODE_TITLE_SIZE, width - 160);
    }

    /**
     * Portrait (1440x2560) layout: logo, series title and wrapped episode title at the top,
     * chevron peaking just below them, participant panels in a grid on the chevron,
     * and a smaller episode badge on the grid's top-right corner.
     */
    function renderPortraitCanvas(renderCtx) {
        const width = renderCtx.canvas.width;
        const height = renderCtx.canvas.height;
        const borderColor = borderColorInput.value;
        const mode = getColorMode();
        P = PALETTES[mode];
        currentLogo = logos[mode];

        const textMaxWidth = width - 2 * 110;
        const centerX = width / 2;

        // Measure the text first so the participant zone can take whatever is left.
        const seriesSize = fitFontSize(renderCtx, seriesTitleInput.value, textMaxWidth, SERIES_TITLE_SIZE, 50,
            (size) => `700 ${size}px ${MONO_FONT}`);
        const title = fitWrappedTitle(renderCtx, episodeTitleInput.value, textMaxWidth);
        const titleLineHeight = title.size * 1.15;
        const titleBlockH = title.lines.length * titleLineHeight;

        const logoY = 130;
        const seriesY = 270;
        const titleTop = seriesY + seriesSize / 2 + 80;
        const titleCenterY = titleTop + titleBlockH / 2;
        const textBottom = titleTop + titleBlockH;

        const peakY = textBottom + 80;
        const zoneTop = peakY + 120;
        const zone = { x: 90, y: zoneTop, w: width - 180, h: height - zoneTop - 130 };

        drawBackground(renderCtx, width, height, false, { peakY, sideY: peakY + width * 0.3 });
        drawLogo(renderCtx, centerX, logoY);
        drawSeriesTitle(renderCtx, seriesTitleInput.value, centerX, seriesY, seriesSize);
        drawEpisodeTitle(renderCtx, title.lines, centerX, titleCenterY, title.size, textMaxWidth);

        const grid = drawParticipantsInZone(renderCtx, zone, borderColor);
        // Name pills sit on the panels' bottom edges, so the top-right corner is free for the badge.
        const corner = grid || { right: zone.x + zone.w, top: zone.y };
        const badgeReach = BADGE_OUTER_RADIUS * PORTRAIT_BADGE_SCALE;
        drawEpisodeBadge(renderCtx, episodeNumberInput.value, width,
            { x: Math.min(corner.right - 10, width - badgeReach - 20), y: corner.top + 10 }, PORTRAIT_BADGE_SCALE);
    }

    /** Largest size (down to minSize) at which a single line fits maxWidth. */
    function fitFontSize(ctx, text, maxWidth, maxSize, minSize, fontFor) {
        if (!text) return maxSize;
        ctx.save();
        let size = maxSize;
        for (; size > minSize; size -= 4) {
            ctx.font = fontFor(size);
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
        let size = PORTRAIT_EPISODE_TITLE_SIZE;
        let lines = [text || ''];
        for (; size >= PORTRAIT_MIN_TITLE_SIZE; size -= 8) {
            ctx.font = `400 ${size}px ${SANS_FONT}`;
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
     * each with its name pill on the bottom edge. Returns the top row's top-right corner.
     */
    function drawParticipantsInZone(ctx, zone, borderColor) {
        const active = STATE.participants.filter(p => p.imgObj);
        if (active.length === 0) return null;

        const n = active.length;
        const cols = n === 1 ? 1 : 2;
        const rows = Math.ceil(n / cols);
        const gapX = 90;
        const gapY = 110; // clears the name pill that hangs below each panel
        const pillReserve = NAME_PILL_HEIGHT / 2 + NAME_PILL_OFFSET;
        const maxAspect = PANEL_HEIGHT / PANEL_WIDTH;

        const maxPanelW = n === 1 ? zone.w * 0.72 : (zone.w - (cols - 1) * gapX) / cols;
        const maxPanelH = (zone.h - rows * pillReserve - (rows - 1) * gapY) / rows;
        const panelH = Math.max(140, Math.min(maxPanelH, maxPanelW * maxAspect));
        // Keep the landscape's panel proportions when height is the constraint.
        const panelW = Math.min(maxPanelW, panelH / maxAspect);

        const gridH = rows * (panelH + pillReserve) + (rows - 1) * gapY;
        const startY = zone.y + (zone.h - gridH) / 2;
        let right = 0;

        active.forEach((p, idx) => {
            const row = Math.floor(idx / cols);
            const col = idx % cols;
            const inRow = Math.min(cols, n - row * cols);
            const rowW = inRow * panelW + (inRow - 1) * gapX;
            const x = zone.x + (zone.w - rowW) / 2 + col * (panelW + gapX);
            const y = startY + row * (panelH + pillReserve + gapY);
            if (row === 0) right = Math.max(right, x + panelW);
            drawParticipantPanel(ctx, p, x, y, panelW, panelH, borderColor);
            drawNamePill(ctx, p.name, x, y + panelH, panelW);
        });

        return { right, top: startY };
    }

    function drawBackground(ctx, width, height, isCover, geometry = null) {
        ctx.save();

        ctx.fillStyle = canvasColorInput.value;
        ctx.fillRect(0, 0, width, height);
        drawDiamondPattern(ctx, width, height);

        // The cover is square, so scale the chevron geometry to keep a similar look
        const peakY = geometry ? geometry.peakY : (isCover ? height * 0.42 : CHEVRON_PEAK_Y);
        const sideY = geometry ? geometry.sideY : (isCover ? height * 0.9 : CHEVRON_SIDE_Y);

        ctx.beginPath();
        ctx.moveTo(0, sideY);
        ctx.lineTo(width / 2, peakY);
        ctx.lineTo(width, sideY);
        ctx.lineTo(width, height);
        ctx.lineTo(0, height);
        ctx.closePath();
        ctx.fillStyle = chevronColorInput.value;
        ctx.fill();

        const slope = (sideY - peakY) / (width / 2);
        const overreach = 20;
        ctx.beginPath();
        ctx.moveTo(-overreach, sideY + slope * overreach);
        ctx.lineTo(width / 2, peakY);
        ctx.lineTo(width + overreach, sideY + slope * overreach);
        ctx.lineWidth = CHEVRON_LINE_WIDTH;
        ctx.strokeStyle = chevronBorderColorInput.value;
        ctx.lineJoin = 'miter';
        ctx.miterLimit = 20;
        ctx.stroke();

        ctx.restore();
    }

    function drawDiamondPattern(ctx, width, height) {
        ctx.save();
        ctx.fillStyle = shiftColor(canvasColorInput.value, P.dotShift);
        const half = DIAMOND_SPACING / 2;
        let row = 0;
        for (let y = half; y < height + DIAMOND_SPACING; y += half, row++) {
            const shiftX = row % 2 === 0 ? half : 0;
            const t = Math.min(Math.max(y / height, 0), 1);
            const size = DIAMOND_SIZE_TOP + (DIAMOND_SIZE_BOTTOM - DIAMOND_SIZE_TOP) * t;
            for (let x = shiftX; x < width + DIAMOND_SPACING; x += DIAMOND_SPACING) {
                ctx.beginPath();
                ctx.moveTo(x, y - size);
                ctx.lineTo(x + size, y);
                ctx.lineTo(x, y + size);
                ctx.lineTo(x - size, y);
                ctx.closePath();
                ctx.fill();
            }
        }
        ctx.restore();
    }

    function drawLogo(ctx, centerX, centerY) {
        if (!currentLogo || !currentLogo.loaded) return;
        const logoImg = currentLogo.img;
        const crop = currentLogo.crop || { x: 0, y: 0, w: logoImg.width, h: logoImg.height };
        const drawH = LOGO_HEIGHT;
        const drawW = drawH * (crop.w / crop.h);
        ctx.drawImage(
            logoImg,
            crop.x, crop.y, crop.w, crop.h,
            centerX - drawW / 2, centerY - drawH / 2, drawW, drawH
        );
    }

    // Trim transparent padding so the logo can be sized and centred by its visible content.
    // Falls back to the full image if pixels can't be read (e.g. opened via file://).
    function findOpaqueBounds(img) {
        try {
            const c = document.createElement('canvas');
            c.width = img.width;
            c.height = img.height;
            const cctx = c.getContext('2d');
            cctx.drawImage(img, 0, 0);
            const data = cctx.getImageData(0, 0, c.width, c.height).data;
            let minX = c.width, minY = c.height, maxX = -1, maxY = -1;
            for (let y = 0; y < c.height; y++) {
                for (let x = 0; x < c.width; x++) {
                    if (data[(y * c.width + x) * 4 + 3] > 8) {
                        if (x < minX) minX = x;
                        if (x > maxX) maxX = x;
                        if (y < minY) minY = y;
                        if (y > maxY) maxY = y;
                    }
                }
            }
            if (maxX < 0) return null;
            return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
        } catch (e) {
            return null;
        }
    }

    function drawSeriesTitle(ctx, text, x, y, fontSize = SERIES_TITLE_SIZE) {
        if (!text) return;
        ctx.save();
        ctx.font = `700 ${fontSize}px ${MONO_FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = P.text;
        ctx.fillText(text, x, y);
        ctx.restore();
    }

    function drawEpisodeTitle(ctx, lines, x, y, fontSize, maxWidth) {
        const content = lines.filter(Boolean);
        if (content.length === 0) return;

        ctx.save();
        ctx.font = `400 ${fontSize}px ${SANS_FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = P.text;

        const lineHeight = fontSize * 1.15;
        const startY = y - ((content.length - 1) * lineHeight) / 2;
        content.forEach((line, i) => {
            ctx.fillText(line, x, startY + i * lineHeight, maxWidth);
        });
        ctx.restore();
    }

    function drawParticipants(ctx, width, borderColor) {
        const activeParticipants = STATE.participants.filter(p => p.imgObj);
        if (activeParticipants.length === 0) return;

        const n = activeParticipants.length;
        const sideMargin = 120;
        let panelWidth = PANEL_WIDTH;
        let gap = PANEL_GAP;
        const naturalWidth = n * panelWidth + (n - 1) * gap;
        if (naturalWidth > width - sideMargin * 2) {
            const scale = (width - sideMargin * 2) / naturalWidth;
            panelWidth *= scale;
            gap *= scale;
        }
        const groupWidth = n * panelWidth + (n - 1) * gap;
        const startX = (width - groupWidth) / 2;

        activeParticipants.forEach((p, idx) => {
            const x = startX + idx * (panelWidth + gap);
            drawParticipantPanel(ctx, p, x, PANEL_Y, panelWidth, PANEL_HEIGHT, borderColor);
            drawNamePill(ctx, p.name, x, PANEL_Y + PANEL_HEIGHT, panelWidth);
        });
    }

    function drawParticipantPanel(ctx, p, x, y, w, h, borderColor) {
        ctx.save();

        // Soft shadow
        ctx.shadowColor = P.panelShadow;
        ctx.shadowBlur = 30;
        ctx.shadowOffsetY = 10;
        roundedRect(ctx, x, y, w, h, PANEL_RADIUS);
        ctx.fillStyle = borderColor;
        ctx.fill();
        ctx.shadowColor = 'transparent';

        // Photo area
        const ix = x + PANEL_BORDER;
        const iy = y + PANEL_BORDER;
        const iw = w - PANEL_BORDER * 2;
        const ih = h - PANEL_BORDER * 2;

        ctx.save();
        roundedRect(ctx, ix, iy, iw, ih, Math.max(PANEL_RADIUS - PANEL_BORDER, 2));
        ctx.clip();
        ctx.fillStyle = P.photoBg;
        ctx.fillRect(ix, iy, iw, ih);

        // Cover-fit, anchored to the bottom so heads and shoulders sit naturally
        const img = p.imgObj;
        const scale = Math.max(iw / img.width, ih / img.height);
        const dw = img.width * scale;
        const dh = img.height * scale;
        const dx = ix + (iw - dw) / 2;
        const dy = iy + (ih - dh);
        ctx.drawImage(img, dx, dy, dw, dh);
        ctx.restore();

        ctx.restore();
    }

    function drawNamePill(ctx, name, panelX, panelBottom, panelWidth) {
        if (!name || !name.trim()) return;

        ctx.save();
        const pillX = panelX + NAME_PILL_INSET;
        const pillW = panelWidth - NAME_PILL_INSET * 2;
        const centerY = panelBottom + NAME_PILL_OFFSET;
        const pillY = centerY - NAME_PILL_HEIGHT / 2;

        ctx.shadowColor = P.pillShadow;
        ctx.shadowBlur = 16;
        ctx.shadowOffsetY = 4;
        roundedRect(ctx, pillX, pillY, pillW, NAME_PILL_HEIGHT, NAME_PILL_HEIGHT / 2);
        ctx.fillStyle = P.pillBg;
        ctx.fill();
        ctx.shadowColor = 'transparent';

        ctx.font = `500 ${NAME_TEXT_SIZE}px ${SANS_FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = P.pillText;
        ctx.fillText(name, pillX + pillW / 2, centerY + 2, pillW - 40);
        ctx.restore();
    }

    function drawEpisodeBadge(ctx, text, width, position = null, scale = 1) {
        if (!text) return;

        ctx.save();
        const scaleX = width / 2560;
        if (position) {
            ctx.translate(position.x, position.y);
        } else {
            ctx.translate(BADGE_X * scaleX, BADGE_Y);
        }
        ctx.scale(scale, scale);
        ctx.rotate(BADGE_ROTATION);

        ctx.beginPath();
        for (let i = 0; i < BADGE_POINTS * 2; i++) {
            const r = i % 2 === 0 ? BADGE_OUTER_RADIUS : BADGE_INNER_RADIUS;
            const angle = (i * Math.PI) / BADGE_POINTS - Math.PI / 2;
            const px = Math.cos(angle) * r;
            const py = Math.sin(angle) * r;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = P.pillBg; // matches the name pills
        ctx.fill();

        ctx.rotate(-BADGE_ROTATION);
        ctx.font = `700 ${BADGE_TEXT_SIZE}px ${SANS_FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = P.pillText;
        ctx.fillText(text, 0, 6, BADGE_INNER_RADIUS * 2);

        ctx.restore();
    }

    // Add `amount` (may be negative) to each RGB channel of a #rrggbb colour
    function shiftColor(hex, amount) {
        const num = parseInt(hex.replace('#', ''), 16);
        const clamp = v => Math.max(0, Math.min(255, v));
        const r = clamp(((num >> 16) & 0xff) + amount);
        const g = clamp(((num >> 8) & 0xff) + amount);
        const b = clamp((num & 0xff) + amount);
        return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
    }

    function roundedRect(ctx, x, y, w, h, r) {
        const radius = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + radius, y);
        ctx.arcTo(x + w, y, x + w, y + h, radius);
        ctx.arcTo(x + w, y + h, x, y + h, radius);
        ctx.arcTo(x, y + h, x, y, radius);
        ctx.arcTo(x, y, x + w, y, radius);
        ctx.closePath();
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
});
