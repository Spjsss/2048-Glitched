/* * Copyright (c) 2026 [Sui Bian Fang]. 
 * This project is proprietary. No commercial or non-commercial 
 * use is permitted without a specific license agreement.
 */
const container = document.getElementById('game-container');
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 1000);

function getGridIdleCameraPosition() {
    return new THREE.Vector3().setFromSphericalCoords(GRID_IDLE_RADIUS, GRID_IDLE_PHI, GRID_IDLE_THETA);
}

function snapToGridIdleView(enableControls = true) {
    const idle = getGridIdleCameraPosition();
    camera.position.copy(idle);
    camera.up.set(0, 1, 0);
    camera.lookAt(0, 0, 0);
    controls.target.set(0, 0, 0);
    controls.enabled = enableControls;
    controls.update();
}

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(window.innerWidth, window.innerHeight);
container.appendChild(renderer.domElement);

const controls = new THREE.OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.enablePan = false; controls.rotateSpeed = 0.85;
snapToGridIdleView(false);

const gridMaterialsMap = {};
const rubikMaterialsMap = {};
const invisibleMat = new THREE.MeshBasicMaterial({ visible: false }); 

const BOUNDING_SIZE = (4 - 1) * GRID_SPACING + CUBE_SIZE + 0.15;
const boundingBoxGeo = new THREE.BoxGeometry(BOUNDING_SIZE, BOUNDING_SIZE, BOUNDING_SIZE);
const boundingBoxMat = new THREE.LineBasicMaterial({ color: 0x8aa0bf, transparent: true, opacity: 0.3 });
const boundingBox = new THREE.LineSegments(new THREE.EdgesGeometry(boundingBoxGeo), boundingBoxMat);
scene.add(boundingBox);

const rubikWireframeMat = new THREE.LineBasicMaterial({ color: 0xFFF5D4, transparent: true, opacity: 0.0 });

function roundedRectPath(ctx, x, y, w, h, r) {
    const radius = Math.max(0, Math.min(r, Math.min(w, h) / 2));
    ctx.beginPath();
    if (ctx.roundRect) {
        ctx.roundRect(x, y, w, h, radius);
    } else {
        ctx.moveTo(x + radius, y);
        ctx.arcTo(x + w, y, x + w, y + h, radius);
        ctx.arcTo(x + w, y + h, x, y + h, radius);
        ctx.arcTo(x, y + h, x, y, radius);
        ctx.arcTo(x, y, x + w, y, radius);
        ctx.closePath();
    }
}

function drawFrozenAura(ctx, size, baseX, baseY, baseW, radius) {
    const edge = Math.max(10, Math.round(size * 0.048));
    const innerPad = Math.max(18, Math.round(size * 0.095));
    const cx = baseX + baseW * 0.5;
    const cy = baseY + baseW * 0.46;

    ctx.save();
    roundedRectPath(ctx, baseX, baseY, baseW, baseW, radius);
    ctx.clip();

    const coldWash = ctx.createLinearGradient(baseX, baseY, baseX + baseW, baseY + baseW);
    coldWash.addColorStop(0, 'rgba(238, 249, 255, 0.34)');
    coldWash.addColorStop(0.42, 'rgba(195, 227, 245, 0.18)');
    coldWash.addColorStop(1, 'rgba(108, 162, 201, 0.26)');
    ctx.fillStyle = coldWash;
    ctx.fillRect(baseX, baseY, baseW, baseW);

    const edgeGlow = ctx.createRadialGradient(cx, cy, baseW * 0.12, cx, cy, baseW * 0.78);
    edgeGlow.addColorStop(0, 'rgba(255,255,255,0.00)');
    edgeGlow.addColorStop(0.62, 'rgba(255,255,255,0.00)');
    edgeGlow.addColorStop(0.82, 'rgba(223, 244, 255, 0.22)');
    edgeGlow.addColorStop(1, 'rgba(173, 220, 247, 0.48)');
    ctx.fillStyle = edgeGlow;
    ctx.fillRect(baseX, baseY, baseW, baseW);

    const frostBands = [
        { x: baseX, y: baseY, w: baseW, h: edge, alpha: 0.88 },
        { x: baseX, y: baseY + baseW - edge, w: baseW, h: edge, alpha: 0.72 },
        { x: baseX, y: baseY, w: edge, h: baseW, alpha: 0.74 },
        { x: baseX + baseW - edge, y: baseY, w: edge, h: baseW, alpha: 0.82 },
    ];
    frostBands.forEach(band => {
        const grad = ctx.createLinearGradient(band.x, band.y, band.x + band.w, band.y + band.h);
        grad.addColorStop(0, `rgba(248,253,255,${band.alpha})`);
        grad.addColorStop(0.38, `rgba(221,242,252,${band.alpha * 0.72})`);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(band.x, band.y, band.w, band.h);
    });

    const blooms = [
        [0.13, 0.17, 0.18, 0.48],
        [0.83, 0.16, 0.16, 0.40],
        [0.18, 0.82, 0.15, 0.34],
        [0.84, 0.79, 0.17, 0.42],
        [0.52, 0.08, 0.15, 0.24],
    ];
    blooms.forEach(([px, py, pr, alpha]) => {
        const bloom = ctx.createRadialGradient(
            baseX + baseW * px,
            baseY + baseW * py,
            0,
            baseX + baseW * px,
            baseY + baseW * py,
            baseW * pr
        );
        bloom.addColorStop(0, `rgba(250,254,255,${alpha})`);
        bloom.addColorStop(0.55, `rgba(215,240,252,${alpha * 0.48})`);
        bloom.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = bloom;
        ctx.fillRect(baseX, baseY, baseW, baseW);
    });

    ctx.restore();

    ctx.save();
    roundedRectPath(ctx, baseX + innerPad * 0.45, baseY + innerPad * 0.45, baseW - innerPad * 0.9, baseW - innerPad * 0.9, Math.max(12, radius - innerPad * 0.45));
    const mist = ctx.createRadialGradient(cx, cy, baseW * 0.06, cx, cy, baseW * 0.52);
    mist.addColorStop(0, 'rgba(255,255,255,0.22)');
    mist.addColorStop(0.55, 'rgba(232,246,255,0.10)');
    mist.addColorStop(1, 'rgba(255,255,255,0.00)');
    ctx.fillStyle = mist;
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = 'rgba(245, 252, 255, 0.78)';
    ctx.shadowColor = 'rgba(206, 233, 248, 0.66)';
    ctx.shadowBlur = Math.round(size * 0.035);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const crystalLines = [
        { pts: [[0.16,0.22],[0.24,0.18],[0.30,0.11],[0.39,0.08]], lw: 0.010 },
        { pts: [[0.83,0.23],[0.75,0.18],[0.70,0.11],[0.61,0.07]], lw: 0.010 },
        { pts: [[0.20,0.73],[0.26,0.79],[0.31,0.87],[0.38,0.92]], lw: 0.010 },
        { pts: [[0.82,0.70],[0.75,0.76],[0.70,0.85],[0.62,0.91]], lw: 0.010 },
        { pts: [[0.11,0.52],[0.19,0.50],[0.26,0.49]], lw: 0.009 },
        { pts: [[0.89,0.49],[0.80,0.50],[0.72,0.51]], lw: 0.009 },
        { pts: [[0.49,0.12],[0.50,0.22],[0.50,0.30]], lw: 0.009 },
        { pts: [[0.51,0.88],[0.50,0.78],[0.50,0.69]], lw: 0.009 },
        { pts: [[0.32,0.30],[0.39,0.39],[0.46,0.46]], lw: 0.008 },
        { pts: [[0.68,0.31],[0.61,0.39],[0.54,0.46]], lw: 0.008 },
    ];
    crystalLines.forEach(line => {
        ctx.beginPath();
        line.pts.forEach((pt, idx) => {
            const px = baseX + pt[0] * baseW;
            const py = baseY + pt[1] * baseW;
            if (idx === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        });
        ctx.lineWidth = Math.max(2, Math.round(size * line.lw));
        ctx.stroke();
    });
    ctx.restore();

    ctx.save();
    const highlightStroke = ctx.createLinearGradient(baseX, baseY, baseX, baseY + baseW);
    highlightStroke.addColorStop(0, 'rgba(252,255,255,0.96)');
    highlightStroke.addColorStop(0.35, 'rgba(226,245,255,0.78)');
    highlightStroke.addColorStop(1, 'rgba(155,206,236,0.55)');
    ctx.lineWidth = Math.max(4, Math.round(size * 0.018));
    ctx.strokeStyle = highlightStroke;
    ctx.shadowColor = 'rgba(205, 232, 247, 0.55)';
    ctx.shadowBlur = Math.round(size * 0.032);
    roundedRectPath(ctx, baseX + edge * 0.18, baseY + edge * 0.18, baseW - edge * 0.36, baseW - edge * 0.36, Math.max(10, radius - edge * 0.18));
    ctx.stroke();
    ctx.restore();
}

function drawBombIcon(ctx, size, cx, cy, scale = 1) {
    const r = size * 0.14 * scale;
    ctx.save();
    const bombGrad = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.3, r * 0.18, cx, cy, r * 1.15);
    bombGrad.addColorStop(0, '#8E7A73');
    bombGrad.addColorStop(0.42, '#3F332F');
    bombGrad.addColorStop(1, '#1F1816');
    ctx.fillStyle = bombGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineWidth = Math.max(2, Math.round(size * 0.009));
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.stroke();

    ctx.beginPath();
    ctx.strokeStyle = '#F8DCA2';
    ctx.lineWidth = Math.max(3, Math.round(size * 0.010));
    ctx.lineCap = 'round';
    ctx.moveTo(cx + r * 0.26, cy - r * 0.72);
    ctx.quadraticCurveTo(cx + r * 0.42, cy - r * 1.16, cx + r * 0.84, cy - r * 1.18);
    ctx.stroke();

    const sparkX = cx + r * 1.02;
    const sparkY = cy - r * 1.18;
    for (let i = 0; i < 8; i++) {
        const a = (Math.PI * 2 * i) / 8;
        ctx.beginPath();
        ctx.moveTo(sparkX, sparkY);
        ctx.lineTo(sparkX + Math.cos(a) * r * 0.38, sparkY + Math.sin(a) * r * 0.38);
        ctx.strokeStyle = i % 2 === 0 ? '#FFE791' : '#FFB86C';
        ctx.lineWidth = Math.max(2, Math.round(size * 0.008));
        ctx.stroke();
    }

    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.arc(cx - r * 0.28, cy - r * 0.26, r * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function drawSpecialBadge(ctx, size, special, baseX, baseY, baseW) {
    const normalized = normalizeSpecial(special);
    if (!normalized) return;
    const badge = POWER_UP_BADGE_STYLES[normalized] || POWER_UP_BADGE_STYLES.x2;
    const label = getSpecialBadgeText(normalized);
    if (normalized === 'frozen' || normalized === 'bomb' || !label) return;
    const badgeW = Math.round(baseW * 0.26);
    const badgeH = Math.round(size * 0.14);
    const badgeX = baseX + Math.round(size * 0.045);
    const badgeY = baseY + Math.round(size * 0.05);

    roundedRectPath(ctx, badgeX, badgeY, badgeW, badgeH, Math.round(badgeH * 0.45));
    const fill = ctx.createLinearGradient(badgeX, badgeY, badgeX, badgeY + badgeH);
    if (normalized === 'frozen') {
        fill.addColorStop(0, '#DFF5FF');
        fill.addColorStop(1, '#73A9CB');
    } else {
        fill.addColorStop(0, badge.bg);
        fill.addColorStop(1, badge.bg);
    }
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = Math.max(2, Math.round(size * 0.009));
    ctx.strokeStyle = badge.ring;
    ctx.stroke();

    ctx.font = `900 ${Math.round(size * 0.072)}px ${DIGITAL_FONT_STACK}`;
    ctx.fillStyle = badge.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, badgeX + badgeW / 2, badgeY + badgeH / 2 + 1);
}

function drawDigitalTileTexture(ctx, value, size, options = {}) {
    const special = normalizeSpecial(options.special);
    const isPowerOnly = value <= 0 && isPowerOnlySpecial(special);
    const c = isPowerOnly
        ? getSpecialTileTheme(special)
        : (gameColors[value] || gameColors.super || { bg: '#243B4C', text: '#ffffff' });
    const inset = options.inset ?? Math.round(size * 0.055);
    const radius = options.radius ?? Math.round(size * 0.19);
    const x = inset;
    const y = inset;
    const w = size - inset * 2;
    const h = size - inset * 2;

    ctx.clearRect(0, 0, size, size);

    roundedRectPath(ctx, x, y, w, h, radius);
    ctx.fillStyle = c.bg;
    ctx.fill();

    if (special === 'frozen') {
        drawFrozenAura(ctx, size, x, y, w, radius);
    }

    const outerInset = Math.max(6, Math.round(size * 0.04));
    roundedRectPath(ctx, x + outerInset, y + outerInset, w - outerInset * 2, h - outerInset * 2, Math.max(12, radius - outerInset));
    ctx.lineWidth = Math.max(2, Math.round(size * 0.010));
    ctx.strokeStyle = TILE_OUTLINE_LIGHT;
    ctx.stroke();

    const innerInset = Math.max(12, Math.round(size * 0.075));
    roundedRectPath(ctx, x + innerInset, y + innerInset, w - innerInset * 2, h - innerInset * 2, Math.max(10, radius - innerInset));
    ctx.lineWidth = Math.max(2, Math.round(size * 0.012));
    ctx.strokeStyle = TILE_OUTLINE_MID;
    ctx.stroke();

    if (isPowerOnly) {
        if (special === 'bomb') {
            drawBombIcon(ctx, size, size / 2, size / 2 + 10, 1.25);
        } else {
            const label = getSpecialBadgeText(special);
            ctx.font = `900 ${Math.round(size * 0.30)}px ${DIGITAL_FONT_STACK}`;
            ctx.fillStyle = c.text;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, size / 2, size / 2 + 6);
        }
        return;
    }

    drawSpecialBadge(ctx, size, special, x, y, w);

    let fontSize = 82;
    if (value >= 100) fontSize = 68;
    if (value >= 1000) fontSize = 54;
    if (special === 'frozen') fontSize = Math.round(fontSize * 0.94);

    ctx.font = `900 ${fontSize}px ${DIGITAL_FONT_STACK}`;
    ctx.fillStyle = c.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(value), size / 2, size / 2 + 8);
}

function getMaterialForValue(value, mode, special = null) {
    if (!cellHasContent(value, special)) return invisibleMat;
    const map = mode === 'grid' ? gridMaterialsMap : rubikMaterialsMap;
    const key = `${value}|${normalizeSpecial(special) || 'plain'}`;
    if (map[key]) return map[key];

    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 256;
    const ctx = canvas.getContext('2d');
    drawDigitalTileTexture(ctx, value, 256, { inset: 10, radius: 46, special });

    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    if (THREE.SRGBColorSpace) texture.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: 1.0 });
    map[key] = mat; return mat;
}

function setGlobalMaterialOpacity(mode, opacity) {
    const map = mode === 'grid' ? gridMaterialsMap : rubikMaterialsMap;
    Object.values(map).forEach(m => m.opacity = opacity);
}


function getFlatMaterialForValue(value, special = null) {
    if (!cellHasContent(value, special)) return invisibleMat;
    const key = `${value}|${normalizeSpecial(special) || 'plain'}`;
    if (flatMaterialsMap[key]) return flatMaterialsMap[key];

    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 256;
    const ctx = canvas.getContext('2d');
    drawDigitalTileTexture(ctx, value, 256, { inset: 9, radius: 52, special });

    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    if (THREE.SRGBColorSpace) texture.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: texture, transparent: true });
    flatMaterialsMap[key] = mat;
    return mat;
}

function createRoundedRectTexture(size, fillColor, radius) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, size, size);
    const inset = Math.max(1, Math.round(size * 0.01));
    const rectSize = size - inset * 2;
    roundedRectPath(ctx, inset, inset, rectSize, rectSize, radius);
    ctx.fillStyle = fillColor;
    ctx.fill();
    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    if (THREE.SRGBColorSpace) texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}

const cells = [];
const boxGeo = new THREE.BoxGeometry(1.022, 1.022, 1.022); 
const fillGeo = new THREE.BoxGeometry(1.02, 1.02, 1.02);   
const edgesGeo = new THREE.EdgesGeometry(boxGeo);

for (let x = 0; x < 4; x++) {
    for (let y = 0; y < 4; y++) {
        for (let z = 0; z < 4; z++) {
            const group = new THREE.Group();
            
            const fillMat = new THREE.MeshBasicMaterial({ color: CORE_COLOR, transparent: true, opacity: 0.0 });
            const fill = new THREE.Mesh(fillGeo, fillMat);
            
            const wireframe = new THREE.LineSegments(edgesGeo, rubikWireframeMat);
            const gridFaces = new THREE.Mesh(boxGeo, Array(6).fill(invisibleMat));
            const rubikFaces = new THREE.Mesh(boxGeo, Array(6).fill(invisibleMat));
            
            group.add(fill); group.add(wireframe); group.add(gridFaces); group.add(rubikFaces);
            scene.add(group);
            
            cells.push({ group, fill, fillMat, wireframe, gridFaces, rubikFaces, logical: { x, y, z } });
        }
    }
}

function getCell(x, y, z) { return cells.find(c => c.logical.x === x && c.logical.y === y && c.logical.z === z); }

function updateCellPositions() {
    cells.forEach(c => {
        const cx = c.logical.x - 1.5; const cy = c.logical.y - 1.5; const cz = c.logical.z - 1.5;
        c.group.position.set(cx * currentSpacing, cy * currentSpacing, cz * currentSpacing);
    });
}


const flatBoardGroup = new THREE.Group();
scene.add(flatBoardGroup);

const flatBoardSize = FLAT_GRID_SIZE * FLAT_CELL_SIZE + (FLAT_GRID_SIZE - 1) * FLAT_GAP + 2 * FLAT_OUTER_PADDING;
const flatBoardTexture = createRoundedRectTexture(1024, '#c7bcb0', 32);
const flatBoardMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(flatBoardSize, flatBoardSize),
    new THREE.MeshBasicMaterial({ map: flatBoardTexture, transparent: true, opacity: 1 })
);
flatBoardMesh.position.z = -0.06;
flatBoardGroup.add(flatBoardMesh);

const flatSlotMeshes = [];
function getFlatCellPosition(row, col) {
    return new THREE.Vector3(
    -FLAT_HALF + FLAT_OUTER_PADDING + FLAT_CELL_SIZE / 2 + col * (FLAT_CELL_SIZE + FLAT_GAP),
    FLAT_HALF - FLAT_OUTER_PADDING - FLAT_CELL_SIZE / 2 - row * (FLAT_CELL_SIZE + FLAT_GAP),
    0
    );
}

const flatSlotTexture = createRoundedRectTexture(256, '#d7cbbf', 46);
for (let r = 0; r < FLAT_GRID_SIZE; r++) {
    flatSlotMeshes[r] = [];
    for (let c = 0; c < FLAT_GRID_SIZE; c++) {
    const slot = new THREE.Mesh(
        new THREE.PlaneGeometry(FLAT_CELL_SIZE, FLAT_CELL_SIZE),
        new THREE.MeshBasicMaterial({ map: flatSlotTexture, transparent: true })
    );
    slot.position.copy(getFlatCellPosition(r, c)).setZ(-0.02);
    flatBoardGroup.add(slot);
    flatSlotMeshes[r][c] = slot;
    }
}

const flatTileLayer = new THREE.Group();
scene.add(flatTileLayer);

function createFlatTile(value, special = null) {
    const group = new THREE.Group();
    const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.10, 1.10, 1.0),
    Array(6).fill(getFlatMaterialForValue(value, special))
    );
    mesh.scale.set(1, 1, Math.max(FLAT_TILE_DEPTH, 0.04));
    group.add(mesh);
    group.userData = { value, special: normalizeSpecial(special), mesh, pulseStart: 0, pulseDuration: 0, pulsePeak: 1.16, pulseToken: 0 };
    return group;
}

function clearFlatTiles() {
    for (let r = 0; r < FLAT_GRID_SIZE; r++) {
    for (let c = 0; c < FLAT_GRID_SIZE; c++) {
        const tile = flatTiles[r][c];
        if (tile) flatTileLayer.remove(tile);
    }
    }
    flatTiles = Array.from({ length: FLAT_GRID_SIZE }, () => Array(FLAT_GRID_SIZE).fill(null));
}

function rebuildFlatTiles() {
    clearFlatTiles();
    for (let r = 0; r < FLAT_GRID_SIZE; r++) {
    for (let c = 0; c < FLAT_GRID_SIZE; c++) {
        const value = flatGrid[r][c];
        if (!cellHasContent(value, flatSpecials[r][c])) continue;
        const tile = createFlatTile(value, flatSpecials[r][c]);
        tile.position.copy(getFlatCellPosition(r, c));
        flatTileLayer.add(tile);
        flatTiles[r][c] = tile;
    }
    }
}

function setFlatTileLayerOpacity(opacity) {
    flatTileLayer.children.forEach((tileGroup) => {
    tileGroup.children.forEach((child) => {
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach((mat) => {
        if (!mat) return;
        mat.transparent = true;
        mat.opacity = opacity;
        mat.needsUpdate = true;
        });
    });
    });
}

function pulseFlatTile(tile, token, peak = 1.16, duration = 110) {
    if (!tile) return;
    tile.userData.pulseStart = performance.now();
    tile.userData.pulseDuration = duration;
    tile.userData.pulsePeak = peak;
    tile.userData.pulseToken = token;
}

function randomEmptyFlatCell() {
    const empty = [];
    for (let r = 0; r < FLAT_GRID_SIZE; r++) {
    for (let c = 0; c < FLAT_GRID_SIZE; c++) {
        if (!cellHasContent(flatGrid[r][c], flatSpecials[r][c])) empty.push({ r, c });
    }
    }
    if (empty.length === 0) return null;
    return empty[Math.floor(Math.random() * empty.length)];
}

function spawnFlatRandom(token = performance.now()) {
    const cell = randomEmptyFlatCell();
    if (!cell) return false;
    const value = Math.random() < 0.8 ? 2 : 4;
    flatGrid[cell.r][cell.c] = value;
    flatSpecials[cell.r][cell.c] = null;
    const tile = createFlatTile(value, null);
    tile.position.copy(getFlatCellPosition(cell.r, cell.c));
    tile.scale.set(0.12, 0.12, 1);
    flatTileLayer.add(tile);
    flatTiles[cell.r][cell.c] = tile;

    const start = performance.now();
    function frame(now) {
    if (token !== animationToken) return;
    const t = Math.min((now - start) / 120, 1);
    const s = 0.12 + (1 - Math.pow(1 - t, 3)) * 0.88;
    tile.scale.set(s, s, 1);
    if (t < 1) requestAnimationFrame(frame);
    else tile.scale.set(1, 1, 1);
    }
    requestAnimationFrame(frame);
    return true;
}

function initFlatMode() {
    animationToken += 1;
    flatGrid = makeEmptyFlatGrid();
    flatSpecials = makeEmptyFlatSpecials();
    clearFlatTiles();
    spawnFlatRandom(animationToken);
    spawnFlatRandom(animationToken);
    resetAutoFormProgress();
}

function getFaceIndex(normal) {
    const nx = Math.round(normal.x), ny = Math.round(normal.y), nz = Math.round(normal.z);
    if (nx === 1) return 0; if (nx === -1) return 1;
    if (ny === 1) return 2; if (ny === -1) return 3;
    if (nz === 1) return 4; if (nz === -1) return 5;
    return -1;
}

function syncVisuals() {
    const isFlat = window.activeGameMode === 'flat2d';
    flatBoardGroup.visible = isFlat;
    flatTileLayer.visible = isFlat;

    cells.forEach(c => {
        c.group.visible = !isFlat;
        if (window.activeGameMode === 'grid') {
            const val = GridLogic.grid[c.logical.x][c.logical.y][c.logical.z];
            c.group.userData.gridValue = val;

            const special = gridSpecials[c.logical.x][c.logical.y][c.logical.z];
            if (cellHasContent(val, special)) {
                c.gridFaces.material = Array(6).fill(getMaterialForValue(val, 'grid', special));
                c.fillMat.color.setHex(val > 0 ? hex(gameColors[val].bg) : hex(getSpecialTileTheme(special).bg));
                c.fillMat.opacity = 1.0;
            } else {
                c.gridFaces.material = Array(6).fill(invisibleMat);
                c.fillMat.opacity = 0.0;
            }
            c.rubikFaces.material = Array(6).fill(invisibleMat);
        } else if (window.activeGameMode === 'rubiks') {
            c.gridFaces.material = Array(6).fill(invisibleMat);
            const rMats = Array(6).fill(invisibleMat);

            for (const face of Object.keys(RubikLogic.boards)) {
                for (let r = 0; r < 4; r++) {
                    for (let cL = 0; cL < 4; cL++) {
                        const val = RubikLogic.boards[face][r][cL];
                        const special = rubikSpecials[face][r][cL];
                        if (cellHasContent(val, special)) {
                            const sticker = RubikLogic.cellToSticker(face, r, cL);
                            const lx = Math.round((sticker.pos.x + 3) / 2);
                            const ly = Math.round((-sticker.pos.y + 3) / 2);
                            const lz = Math.round((sticker.pos.z + 3) / 2);

                            if (c.logical.x === lx && c.logical.y === ly && c.logical.z === lz) {
                                const threeNormal = new THREE.Vector3(sticker.n.x, -sticker.n.y, sticker.n.z);
                                rMats[getFaceIndex(threeNormal)] = getMaterialForValue(val, 'rubiks', special);
                            }
                        }
                    }
                }
            }
            c.rubikFaces.material = rMats;
            c.fillMat.color.setHex(CORE_COLOR);
            c.fillMat.opacity = 1.0;
        } else {
            c.gridFaces.material = Array(6).fill(invisibleMat);
            c.rubikFaces.material = Array(6).fill(invisibleMat);
            c.fillMat.opacity = 0.0;
        }
    });

    if (!window.isTransitioning) {
        boundingBox.visible = window.activeGameMode === 'grid';
        boundingBoxMat.opacity = window.activeGameMode === 'grid' ? 0.3 : 0.0;
        boundingBox.scale.set(1, 1, 1);
        rubikWireframeMat.opacity = window.activeGameMode === 'rubiks' ? 1.0 : 0.0;
        setGlobalMaterialOpacity('grid', window.activeGameMode === 'grid' ? 1.0 : 0.0);
        setGlobalMaterialOpacity('rubiks', window.activeGameMode === 'rubiks' ? 1.0 : 0.0);
    }
}

let pageLayoutTargetY = 0;
let skipNextCenteredLayout = false;
let preserveNextGridPose = false;
let suspendOrbitUpdates = false;

function lockFlatCamera() {
    controls.enabled = false;
    controls.target.set(0, pageLayoutTargetY, 0);
    camera.position.set(0, pageLayoutTargetY, FLAT_CAMERA_Z);
    camera.up.set(0, 1, 0);
    camera.lookAt(0, pageLayoutTargetY, 0);
}


function updateModeUI() {
    const hint2d = document.getElementById('hint-2d');
    const hintGrid = document.getElementById('hint-grid');
    const hintRubik = document.getElementById('hint-rubik');
    const rotateControls = document.querySelector('.rotate-controls');
    const cameraRow = document.getElementById('camera-row');
    const cameraHint = document.getElementById('hint-camera');
    const modeBadge = document.getElementById('mode-badge');
    const viewCard = document.querySelector('.ui-view-card');
    const sideModeControls = document.querySelector('.mode-side-controls');

   

    function hideBtn(btn) {
        if (!btn) return;
        btn.hidden = true;
        btn.style.display = 'none';
        btn.disabled = false;
        btn.style.pointerEvents = '';
        btn.style.opacity = '';
        btn.style.filter = '';
    }

    function showBtn(btn, label, order, disabled = false) {
        if (!btn) return;
        btn.hidden = false;
        btn.style.display = '';
        btn.textContent = label;
        btn.style.order = String(order);
        btn.disabled = disabled;
        btn.style.pointerEvents = disabled ? 'none' : '';
        btn.style.opacity = disabled ? '0.88' : '';
        btn.style.filter = disabled ? 'saturate(0.9)' : '';
    }

    hint2d.style.display = window.activeGameMode === 'flat2d' ? 'inline' : 'none';
    hintGrid.style.display = window.activeGameMode === 'grid' ? 'inline' : 'none';
    hintRubik.style.display = window.activeGameMode === 'rubiks' ? 'inline' : 'none';
    if (cameraHint) cameraHint.style.display = window.activeGameMode === 'flat2d' ? 'none' : 'inline';
    rotateControls.style.display = window.activeGameMode === 'flat2d' ? 'none' : 'grid';
    if (viewCard) viewCard.style.display = window.activeGameMode === 'flat2d' ? 'none' : '';
    cameraRow.style.display = window.activeGameMode === 'flat2d' ? 'none' : 'grid';
    if (sideModeControls) sideModeControls.style.display = 'none';

    hideBtn(toggleBtnEl);
    hideBtn(toGridBtnEl);
    hideBtn(toFlatBtnEl);
    hideBtn(sideToGridBtnEl);
    hideBtn(sideToFlatBtnEl);
    if (restartBtnEl) restartBtnEl.style.order = '99';

    if (window.activeGameMode === 'flat2d') {
        showBtn(toggleBtnEl, '3D', 1, false);
        if (restartBtnEl) restartBtnEl.style.order = '2';
        if (modeBadge) modeBadge.textContent = 'Classic board';
        lockFlatCamera();
    } else if (window.activeGameMode === 'grid') {
        showBtn(toFlatBtnEl, '2D', 1, false);
        showBtn(toGridBtnEl, 'Magic Cube', 2, false);
        if (restartBtnEl) restartBtnEl.style.order = '3';
        if (modeBadge) modeBadge.textContent = '3D grid mode';

        if (preserveNextGridPose) {
            preserveNextGridPose = false;
            controls.enabled = true;
            controls.update();
            skipNextCenteredLayout = true;
        } else {
            snapToGridIdleView(true);
        }
    } else {
        showBtn(toGridBtnEl, '3D', 1, false);
        if (restartBtnEl) restartBtnEl.style.order = '2';
        if (modeBadge) modeBadge.textContent = 'Rubik cube mode';
        controls.enabled = true;

        // Preserve the exact end pose from the 3D -> Magic Cube transition.
        // Resetting the target to (0,0,0) here causes the cube to jump upward
        // after the animation even though the last frame was already correct.
        pageLayoutTargetY = controls.target.y;
        controls.update();
        skipNextCenteredLayout = true;
    }

    requestAnimationFrame(() => {
        if (skipNextCenteredLayout) {
            skipNextCenteredLayout = false;
            positionHeaderForCurrentBoard();
            return;
        }
        applyCenteredPageLayout();
    });
}
