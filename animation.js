/* * Copyright (c) 2026 [Sui Bian Fang]. 
 * This project is proprietary. No commercial or non-commercial 
 * use is permitted without a specific license agreement.
 */
function updateGlobalScore() {
    document.getElementById('score').innerText = window.globalScore;
}

function showGameOverOverlay() {
    const overlay = document.getElementById('gameover-overlay');
    if (overlay) {
        overlay.classList.remove('hidden');
        playGameOverAudio();
    }
}

function hideGameOverOverlay() {
    const overlay = document.getElementById('gameover-overlay');
    if (overlay) overlay.classList.add('hidden');
}

function checkGameOverFlatAndShow() {
    if (window.activeGameMode !== 'flat2d') return;
    if (!flatCanMove()) {
        window.isGameOverFlat = true;
        showGameOverOverlay();
    } else {
        window.isGameOverFlat = false;
    }
}

const MODE_SEQUENCE = ['flat2d', 'grid', 'rubiks'];
let highestTileEverReached = 0;
let autoModeTransitionRaf = 0;
let cameraDifficultyActiveUntil = 0;
let cameraDifficultyStartedAt = 0;
let cameraDifficultyUnlocked = false;
let cameraDifficultyNextOpportunityAt = 0;

function isCameraDifficultyActive(now = performance.now()) {
    return now < cameraDifficultyActiveUntil;
}

function randomRange(min, max) {
    return min + Math.random() * (max - min);
}

function scheduleNextCameraDifficultyOpportunity(baseNow = performance.now(), immediateWindow = false) {
    if (!cameraDifficultyUnlocked) {
        cameraDifficultyNextOpportunityAt = 0;
        return 0;
    }

    const delay = immediateWindow
        ? randomRange(18000, 36000)
        : randomRange(45000, 95000);

    cameraDifficultyNextOpportunityAt = baseNow + delay;
    return cameraDifficultyNextOpportunityAt;
}

function unlockRandomCameraDifficulty(currentHighest = getCurrentHighestTile(), now = performance.now()) {
    if (currentHighest < 32) return false;
    if (cameraDifficultyUnlocked) return false;
    cameraDifficultyUnlocked = true;
    scheduleNextCameraDifficultyOpportunity(now, true);
    return true;
}

function startCameraDifficulty(durationMs = 10000) {
    const now = performance.now();
    cameraDifficultyStartedAt = now;
    cameraDifficultyActiveUntil = now + durationMs;
    
    playLaughAudio();

    if (cameraDifficultyUnlocked) {
        scheduleNextCameraDifficultyOpportunity(cameraDifficultyActiveUntil, false);
    }
}

function updateRandomCameraDifficulty(now = performance.now()) {
    const currentHighest = getCurrentHighestTile();

    if (currentHighest < 32) {
        cameraDifficultyUnlocked = false;
        cameraDifficultyNextOpportunityAt = 0;
        return false;
    }

    unlockRandomCameraDifficulty(currentHighest, now);

    if (isCameraDifficultyActive(now)) return false;

    if (!cameraDifficultyNextOpportunityAt) {
        scheduleNextCameraDifficultyOpportunity(now, true);
        return false;
    }

    if (now < cameraDifficultyNextOpportunityAt) return false;

    const shouldStart = Math.random() < 0.48;
    if (shouldStart) {
        startCameraDifficulty(10000);
        return true;
    }

    scheduleNextCameraDifficultyOpportunity(now, false);
    return false;
}

function getCameraDifficultyWeight(now = performance.now()) {
    if (!isCameraDifficultyActive(now) || !cameraDifficultyStartedAt) return 0;
    const duration = Math.max(1, cameraDifficultyActiveUntil - cameraDifficultyStartedAt);
    const elapsed = now - cameraDifficultyStartedAt;
    const progress = THREE.MathUtils.clamp(elapsed / duration, 0, 1);
    const fadeIn = THREE.MathUtils.clamp(progress / 0.14, 0, 1);
    const fadeOut = THREE.MathUtils.clamp((1 - progress) / 0.12, 0, 1);
    return Math.min(fadeIn, fadeOut);
}

function applyCameraDifficulty(now = performance.now()) {
    const weight = getCameraDifficultyWeight(now);
    if (weight <= 0) return;

    const t = now * 0.001;

    if (window.activeGameMode === 'flat2d') {
        const baseTarget = new THREE.Vector3(0, pageLayoutTargetY, 0);
        const spherical = new THREE.Spherical(FLAT_CAMERA_Z, Math.PI / 2, 0);
        spherical.theta += (Math.sin(t * 0.21) * 0.092 + Math.sin(t * 0.39 + 0.8) * 0.020) * weight;
        spherical.phi = THREE.MathUtils.clamp(
            spherical.phi + (Math.cos(t * 0.19 + 0.5) * 0.044 + Math.sin(t * 0.33) * 0.011) * weight,
            Math.PI / 2 - 0.16,
            Math.PI / 2 + 0.16
        );
        const rotatedOffset = new THREE.Vector3().setFromSpherical(spherical);
        camera.position.copy(baseTarget).add(rotatedOffset);
        camera.up.set(Math.sin(t * 0.16) * 0.020 * weight, 1, Math.cos(t * 0.14) * 0.020 * weight).normalize();
        camera.lookAt(baseTarget);
        return;
    }

    const baseTarget = controls.target.clone();
    const offset = camera.position.clone().sub(baseTarget);
    const spherical = new THREE.Spherical().setFromVector3(offset);
    const fixedRadius = spherical.radius;
    spherical.theta += (Math.sin(t * 0.055 + 0.2) * 0.047 + Math.sin(t * 0.110) * 0.010) * weight;
    spherical.phi = THREE.MathUtils.clamp(
        spherical.phi + (Math.sin(t * 0.060 + 1.7) * 0.033 + Math.cos(t * 0.115) * 0.007) * weight,
        0.50,
        Math.PI - 0.50
    );
    spherical.radius = fixedRadius;

    const rotatedOffset = new THREE.Vector3().setFromSpherical(spherical);
    camera.position.copy(baseTarget).add(rotatedOffset);
    camera.up.set(Math.sin(t * 0.060) * 0.014 * weight, 1, Math.cos(t * 0.055 + 0.8) * 0.014 * weight).normalize();
    camera.lookAt(baseTarget);
}

function clearAutoModeTransitionRaf() {
    if (autoModeTransitionRaf) {
        cancelAnimationFrame(autoModeTransitionRaf);
        autoModeTransitionRaf = 0;
    }
}

function getMaxTileInFlatState(sourceFlat = flatGrid) {
    let max = 0;
    for (let r = 0; r < FLAT_GRID_SIZE; r++) {
        for (let c = 0; c < FLAT_GRID_SIZE; c++) {
            if (sourceFlat[r][c] > max) max = sourceFlat[r][c];
        }
    }
    return max;
}

function getMaxTileInGridState(sourceGrid = GridLogic.grid) {
    let max = 0;
    for (let x = 0; x < 4; x++) {
        for (let y = 0; y < 4; y++) {
            for (let z = 0; z < 4; z++) {
                if (sourceGrid[x][y][z] > max) max = sourceGrid[x][y][z];
            }
        }
    }
    return max;
}

function getMaxTileInRubikState(sourceBoards = RubikLogic.boards) {
    let max = 0;
    for (const face of Object.keys(sourceBoards)) {
        for (let row = 0; row < 4; row++) {
            for (let col = 0; col < 4; col++) {
                if (sourceBoards[face][row][col] > max) max = sourceBoards[face][row][col];
            }
        }
    }
    return max;
}

function getCurrentHighestTile() {
    if (window.activeGameMode === 'grid') return getMaxTileInGridState();
    if (window.activeGameMode === 'rubiks') return getMaxTileInRubikState();
    return getMaxTileInFlatState();
}

function resetAutoFormProgress() {
    clearAutoModeTransitionRaf();
    highestTileEverReached = getMaxTileInFlatState(flatGrid);

    document.body.classList.remove('bg-phase-2', 'bg-phase-3');
    
    resetAudioMilestones();
    checkAndPlayMilestoneAudio(highestTileEverReached);

    powerUpsUnlocked = highestTileEverReached >= 32;
    cameraDifficultyActiveUntil = 0;
    cameraDifficultyStartedAt = 0;
    cameraDifficultyUnlocked = highestTileEverReached >= 32;
    cameraDifficultyNextOpportunityAt = 0;
    if (cameraDifficultyUnlocked) scheduleNextCameraDifficultyOpportunity(performance.now(), true);
}

function pickRandomModeAfter32(currentMode = window.activeGameMode) {
    const currentIndex = MODE_SEQUENCE.indexOf(currentMode);
    if (currentIndex < 0) return currentMode;

    const previousMode = MODE_SEQUENCE[(currentIndex - 1 + MODE_SEQUENCE.length) % MODE_SEQUENCE.length];
    const nextMode = MODE_SEQUENCE[(currentIndex + 1) % MODE_SEQUENCE.length];
    const options = [
        { mode: previousMode, weight: 0.44 },
        { mode: currentMode, weight: 0.12 },
        { mode: nextMode, weight: 0.44 }
    ];

    const totalWeight = options.reduce((sum, option) => sum + option.weight, 0);
    let roll = Math.random() * totalWeight;
    for (const option of options) {
        roll -= option.weight;
        if (roll <= 0) return option.mode;
    }
    return options[options.length - 1].mode;
}

function scheduleAutoModeTransition(targetMode) {
    if (!targetMode || targetMode === window.activeGameMode) return;
    clearAutoModeTransitionRaf();
    autoModeTransitionRaf = requestAnimationFrame(() => {
        autoModeTransitionRaf = 0;
        if (window.isTransitioning || window.isAnimatingMove) {
            scheduleAutoModeTransition(targetMode);
            return;
        }

        if (targetMode === window.activeGameMode) return;

        if (window.activeGameMode === 'flat2d' && targetMode === 'grid') {
            convertFlatToGrid();
        } else if (window.activeGameMode === 'grid' && targetMode === 'flat2d') {
            convertCurrent3DToFlatByHighestZ(true);
        } else if (window.activeGameMode === 'grid' && targetMode === 'rubiks') {
            toggleGridRubikMode();
        } else if (window.activeGameMode === 'rubiks' && targetMode === 'grid') {
            toggleGridRubikMode();
        }
    });
}

function maybeTriggerAutoModeProgress() {
    const currentHighest = getCurrentHighestTile();
    if (typeof checkAndPlayMilestoneAudio === 'function') checkAndPlayMilestoneAudio(currentHighest);

    const previousHighest = highestTileEverReached;
    if (currentHighest <= previousHighest) return;

    highestTileEverReached = currentHighest;

    // --- FETCH OVERRIDE TARGETS DYNAMICALLY ---
    const p2Select = document.getElementById('cheat-p2');
    const p3Select = document.getElementById('cheat-p3');
    const phase2Target = p2Select ? parseInt(p2Select.value) : 8;
    const phase3Target = p3Select ? parseInt(p3Select.value) : 16;
    
    // Randomization now dynamically triggers on the tile AFTER Phase 3
    const randomizeTarget = phase3Target * 2; 

    // --- BACKGROUND COLOR LOGIC ---
    if (highestTileEverReached >= phase3Target) {
        document.body.classList.remove('bg-phase-2');
        document.body.classList.add('bg-phase-3');
    } else if (highestTileEverReached >= phase2Target && !document.body.classList.contains('bg-phase-3')) {
        document.body.classList.add('bg-phase-2');
    }

    if (previousHighest < randomizeTarget && currentHighest >= randomizeTarget) {
        if (typeof unlockRandomCameraDifficulty === 'function') unlockRandomCameraDifficulty(currentHighest);
    }

    let targetMode = null;

    // Dynamic phase transitions
    if (currentHighest >= randomizeTarget) {
        if (typeof pickRandomModeAfter32 === 'function') targetMode = pickRandomModeAfter32(window.activeGameMode);
    } else if (previousHighest < phase2Target && currentHighest >= phase2Target && window.activeGameMode === 'flat2d') {
        targetMode = 'grid';
        if (typeof triggerPhase2Music === 'function') triggerPhase2Music();
    } else if (previousHighest < phase3Target && currentHighest >= phase3Target && window.activeGameMode === 'grid') {
        targetMode = 'rubiks';
        if (typeof triggerPhase3Music === 'function') triggerPhase3Music();
    }

    if (typeof scheduleAutoModeTransition === 'function') scheduleAutoModeTransition(targetMode);
}

function updatePowerUpUnlockState(currentHighest = getCurrentHighestTile()) {
    const justUnlocked = !powerUpsUnlocked && currentHighest >= 32;
    if (justUnlocked) powerUpsUnlocked = true;
    return justUnlocked;
}

function pickRandomSpecialType() {
    return POWER_UP_TYPES[Math.floor(Math.random() * POWER_UP_TYPES.length)];
}

function shuffledPowerUpTypes() {
    return [...POWER_UP_TYPES].sort(() => Math.random() - 0.5);
}

function countFrozenInFlat(sourceGrid = flatGrid, sourceSpecials = flatSpecials) {
    let count = 0;
    for (let r = 0; r < FLAT_GRID_SIZE; r++) {
        for (let c = 0; c < FLAT_GRID_SIZE; c++) {
            if (sourceGrid[r][c] > 0 && isFrozenSpecial(sourceSpecials[r][c])) count++;
        }
    }
    return count;
}

function countFrozenInGrid(sourceGrid = GridLogic.grid, sourceSpecials = gridSpecials) {
    let count = 0;
    for (let x = 0; x < 4; x++) {
        for (let y = 0; y < 4; y++) {
            for (let z = 0; z < 4; z++) {
                if (sourceGrid[x][y][z] > 0 && isFrozenSpecial(sourceSpecials[x][y][z])) count++;
            }
        }
    }
    return count;
}

function countFrozenInRubiks(sourceBoards = RubikLogic.boards, sourceSpecials = rubikSpecials) {
    const seen = new Set();
    for (const face of Object.keys(sourceBoards)) {
        for (let r = 0; r < 4; r++) {
            for (let c = 0; c < 4; c++) {   // fixed here
                const val = sourceBoards[face][r][c];
                const special = sourceSpecials[face][r][c];
                if (val <= 0 || !isFrozenSpecial(special)) continue;
                const sticker = RubikLogic.cellToSticker(face, r, c);
                const x = Math.round((sticker.pos.x + 3) / 2);
                const y = Math.round((-sticker.pos.y + 3) / 2);
                const z = Math.round((sticker.pos.z + 3) / 2);
                seen.add(`${x},${y},${z}`);
            }
        }
    }
    return seen.size;
}

function maybeSpawnPowerUpForFlat(force = false, options = {}) {
    if (!powerUpsUnlocked) return false;
    if (!force && Math.random() > 0.28) return false;

    for (const type of shuffledPowerUpTypes()) {
        if (type === 'frozen') {
            const choices = [];
            for (let r = 0; r < FLAT_GRID_SIZE; r++) {
                for (let c = 0; c < FLAT_GRID_SIZE; c++) {
                    if (flatGrid[r][c] > 0 && !flatSpecials[r][c]) choices.push({ r, c });
                }
            }
            if (!choices.length) continue;
            const cell = choices[Math.floor(Math.random() * choices.length)];
            flatSpecials[cell.r][cell.c] = 'frozen';
            rebuildFlatTiles();
            return true;
        }

        const choices = [];
        for (let r = 0; r < FLAT_GRID_SIZE; r++) {
            for (let c = 0; c < FLAT_GRID_SIZE; c++) {
                if (!cellHasContent(flatGrid[r][c], flatSpecials[r][c])) choices.push({ r, c });
            }
        }
        if (!choices.length) continue;
        const cell = choices[Math.floor(Math.random() * choices.length)];
        flatGrid[cell.r][cell.c] = 0;
        flatSpecials[cell.r][cell.c] = type;
        rebuildFlatTiles();
        return true;
    }
    return false;
}

function maybeSpawnPowerUpForGrid(force = false, options = {}) {
    if (!powerUpsUnlocked) return false;
    if (!force && Math.random() > 0.28) return false;

    const allowFrozen = options.allowFrozen !== false;
    const frozenCount = countFrozenInGrid();
    const types = shuffledPowerUpTypes().filter(type => allowFrozen || type !== 'frozen').filter(type => type !== 'frozen' || frozenCount < 1);

    for (const type of types) {
        if (type === 'frozen') {
            const choices = [];
            for (let x = 0; x < 4; x++) {
                for (let y = 0; y < 4; y++) {
                    for (let z = 0; z < 4; z++) {
                        if (GridLogic.grid[x][y][z] > 0 && !gridSpecials[x][y][z]) choices.push({ x, y, z });
                    }
                }
            }
            if (!choices.length) continue;
            const cell = choices[Math.floor(Math.random() * choices.length)];
            gridSpecials[cell.x][cell.y][cell.z] = 'frozen';
            syncVisuals();
            return true;
        }

        const choices = [];
        for (let x = 0; x < 4; x++) {
            for (let y = 0; y < 4; y++) {
                for (let z = 0; z < 4; z++) {
                    if (!cellHasContent(GridLogic.grid[x][y][z], gridSpecials[x][y][z])) choices.push({ x, y, z });
                }
            }
        }
        if (!choices.length) continue;
        const cell = choices[Math.floor(Math.random() * choices.length)];
        GridLogic.grid[cell.x][cell.y][cell.z] = 0;
        gridSpecials[cell.x][cell.y][cell.z] = type;
        syncVisuals();
        return true;
    }
    return false;
}

function maybeSpawnPowerUpForRubiks(force = false, options = {}) {
    if (!powerUpsUnlocked) return false;
    if (!force && Math.random() > 0.28) return false;

    const allowFrozen = options.allowFrozen !== false;
    const frozenCount = countFrozenInRubiks();
    const types = shuffledPowerUpTypes().filter(type => allowFrozen || type !== 'frozen').filter(type => type !== 'frozen' || frozenCount < 1);

    for (const type of types) {
        if (type === 'frozen') {
            const choices = [];
            for (const face of Object.keys(RubikLogic.boards)) {
                for (let r = 0; r < 4; r++) {
                    for (let c = 0; c < 4; c++) {
                        if (RubikLogic.boards[face][r][c] > 0 && !rubikSpecials[face][r][c]) choices.push({ face, r, c });
                    }
                }
            }
            if (!choices.length) continue;
            const cell = choices[Math.floor(Math.random() * choices.length)];
            rubikSpecials[cell.face][cell.r][cell.c] = 'frozen';
            syncVisuals();
            return true;
        }

        const choices = [];
        for (const face of Object.keys(RubikLogic.boards)) {
            for (let r = 0; r < 4; r++) {
                for (let c = 0; c < 4; c++) {
                    if (!cellHasContent(RubikLogic.boards[face][r][c], rubikSpecials[face][r][c])) choices.push({ face, r, c });
                }
            }
        }
        if (!choices.length) continue;
        const cell = choices[Math.floor(Math.random() * choices.length)];
        RubikLogic.boards[cell.face][cell.r][cell.c] = 0;
        rubikSpecials[cell.face][cell.r][cell.c] = type;
        syncVisuals();
        return true;
    }
    return false;
}

function maybeSpawnPowerUpInCurrentMode(force = false, options = {}) {
    if (window.activeGameMode === 'grid') return maybeSpawnPowerUpForGrid(force, options);
    if (window.activeGameMode === 'rubiks') return maybeSpawnPowerUpForRubiks(force, options);
    return maybeSpawnPowerUpForFlat(force, options);
}

function refreshPowerUpsAfterMove(currentHighest = getCurrentHighestTile()) {
    const justUnlocked = updatePowerUpUnlockState(currentHighest);
    maybeSpawnPowerUpInCurrentMode(justUnlocked, { allowFrozen: !justUnlocked });
    return justUnlocked;
}


function cloneGridState(sourceGrid = GridLogic.grid) {
    return sourceGrid.map(plane => plane.map(row => row.slice()));
}

function buildGridFromFlatState(sourceFlat = flatGrid) {
    const nextGrid = Array(4).fill().map(() => Array(4).fill().map(() => Array(4).fill(0)));
    for (let r = 0; r < FLAT_GRID_SIZE; r++) {
        for (let c = 0; c < FLAT_GRID_SIZE; c++) {
            const value = sourceFlat[r][c];
            if (value > 0) nextGrid[c][3 - r][FLAT_FRONT_Z] = value;
        }
    }
    return nextGrid;
}

function buildGridSpecialsFromFlatState(sourceFlatSpecials = flatSpecials, sourceFlat = flatGrid) {
    const nextSpecials = makeEmptyGridSpecials();
    for (let r = 0; r < FLAT_GRID_SIZE; r++) {
        for (let c = 0; c < FLAT_GRID_SIZE; c++) {
            if (sourceFlat[r][c] > 0) nextSpecials[c][3 - r][FLAT_FRONT_Z] = normalizeSpecial(sourceFlatSpecials[r][c]);
        }
    }
    return nextSpecials;
}

function buildRubikBoardsFromGridState(sourceGrid = GridLogic.grid) {
    const nextBoards = {};
    for (const face of Object.keys(RubikLogic.boards)) {
        nextBoards[face] = Array.from({ length: 4 }, () => Array(4).fill(0));
        for (let row = 0; row < 4; row++) {
            for (let col = 0; col < 4; col++) {
                const sticker = RubikLogic.cellToSticker(face, row, col);
                const x = Math.round((sticker.pos.x + 3) / 2);
                const y = Math.round((-sticker.pos.y + 3) / 2);
                const z = Math.round((sticker.pos.z + 3) / 2);
                nextBoards[face][row][col] = (sourceGrid[x] && sourceGrid[x][y] && sourceGrid[x][y][z]) || 0;
            }
        }
    }
    return nextBoards;
}

function buildRubikSpecialsFromGridState(sourceGridSpecials = gridSpecials, sourceGrid = GridLogic.grid) {
    const nextSpecials = makeEmptyRubikSpecials();
    for (const face of Object.keys(nextSpecials)) {
        for (let row = 0; row < 4; row++) {
            for (let col = 0; col < 4; col++) {
                const sticker = RubikLogic.cellToSticker(face, row, col);
                const x = Math.round((sticker.pos.x + 3) / 2);
                const y = Math.round((-sticker.pos.y + 3) / 2);
                const z = Math.round((sticker.pos.z + 3) / 2);
                const value = (sourceGrid[x] && sourceGrid[x][y] && sourceGrid[x][y][z]) || 0;
                const special = sourceGridSpecials[x][y][z];
                nextSpecials[face][row][col] = cellHasContent(value, special)
                    ? normalizeSpecial(special)
                    : null;
            }
        }
    }
    return nextSpecials;
}

function computeGridFromRubiksByHighest(sourceBoards = RubikLogic.boards, sourceSpecials = rubikSpecials, baseGrid = GridLogic.grid) {
    const preservedInterior = Array(4).fill().map((_, x) =>
        Array(4).fill().map((_, y) =>
            Array(4).fill().map((_, z) => {
                const isSurface = (x === 0 || x === 3 || y === 0 || y === 3 || z === 0 || z === 3);
                return isSurface ? 0 : ((baseGrid[x] && baseGrid[x][y] && baseGrid[x][y][z]) || 0);
            })
        )
    );

    const highestByCube = new Map();
    function registerCubeValue(x, y, z, value) {
        if (value <= 0) return;
        const key = `${x},${y},${z}`;
        const prev = highestByCube.get(key) || 0;
        if (value > prev) highestByCube.set(key, value);
    }

    for (const face of Object.keys(sourceBoards)) {
        for (let row = 0; row < 4; row++) {
            for (let col = 0; col < 4; col++) {
                const val = sourceBoards[face][row][col];
                const special = sourceSpecials[face][row][col];
                if (!cellHasContent(val, special)) continue;
                const sticker = RubikLogic.cellToSticker(face, row, col);
                const x = Math.round((sticker.pos.x + 3) / 2);
                const y = Math.round((-sticker.pos.y + 3) / 2);
                const z = Math.round((sticker.pos.z + 3) / 2);
                registerCubeValue(x, y, z, val);
            }
        }
    }

    const nextGrid = Array(4).fill().map((_, x) =>
        Array(4).fill().map((_, y) =>
            Array(4).fill().map((_, z) => preservedInterior[x][y][z])
        )
    );

    highestByCube.forEach((value, key) => {
        const [x, y, z] = key.split(',').map(Number);
        nextGrid[x][y][z] = value;
    });

    return nextGrid;
}

function computeGridSpecialsFromRubiksByHighest(sourceBoards = RubikLogic.boards, sourceSpecials = rubikSpecials, baseGrid = GridLogic.grid) {
    const preservedInterior = Array(4).fill().map((_, x) =>
        Array(4).fill().map((_, y) =>
            Array(4).fill().map((_, z) => {
                const isSurface = (x === 0 || x === 3 || y === 0 || y === 3 || z === 0 || z === 3);
                const value = (baseGrid[x] && baseGrid[x][y] && baseGrid[x][y][z]) || 0;
                const special = gridSpecials[x][y][z];
                return isSurface ? null : (cellHasContent(value, special) ? normalizeSpecial(special) : null);
            })
        )
    );

    const specialByCube = new Map();
    function registerCubeSpecial(x, y, z, value, special) {
        const normalized = normalizeSpecial(special);
        if (!cellHasContent(value, normalized)) return;
        const key = `${x},${y},${z}`;
        const prev = specialByCube.get(key);
        if (!prev || value > prev.value || (value === prev.value && normalized && !prev.special)) {
            specialByCube.set(key, { value, special: normalized });
        }
    }

    for (const face of Object.keys(sourceBoards)) {
        for (let row = 0; row < 4; row++) {
            for (let col = 0; col < 4; col++) {
                const val = sourceBoards[face][row][col];
                if (val <= 0) continue;
                const special = sourceSpecials[face][row][col];
                const sticker = RubikLogic.cellToSticker(face, row, col);
                const x = Math.round((sticker.pos.x + 3) / 2);
                const y = Math.round((-sticker.pos.y + 3) / 2);
                const z = Math.round((sticker.pos.z + 3) / 2);
                registerCubeSpecial(x, y, z, val, special);
            }
        }
    }

    const nextSpecials = Array(4).fill().map((_, x) =>
        Array(4).fill().map((_, y) =>
            Array(4).fill().map((_, z) => preservedInterior[x][y][z])
        )
    );

    specialByCube.forEach((entry, key) => {
        const [x, y, z] = key.split(',').map(Number);
        nextSpecials[x][y][z] = entry.special || null;
    });

    return nextSpecials;
}

const toggleBtnEl = document.getElementById('toggle-btn');
const restartBtnEl = document.getElementById('restart-btn');
const toGridBtnEl = document.getElementById('to-grid-btn');
const toFlatBtnEl = document.getElementById('to-flat-btn');
const sideToGridBtnEl = document.getElementById('side-to-grid-btn');
const sideToFlatBtnEl = document.getElementById('side-to-flat-btn');
const modeBadgeEl = document.getElementById('mode-badge');


function cleanupSceneForFlatMode() {
    flatBoardGroup.visible = true;
    flatTileLayer.visible = true;
    boundingBox.visible = false;
    boundingBox.scale.set(1, 1, 1);
    boundingBoxMat.opacity = 0.0;
    rubikWireframeMat.opacity = 0.0;
    setGlobalMaterialOpacity('grid', 0.0);
    setGlobalMaterialOpacity('rubiks', 0.0);
    cells.forEach((c) => {
        c.group.visible = false;
        c.gridFaces.visible = true;
        c.rubikFaces.visible = true;
        c.fill.visible = true;
        c.wireframe.visible = true;
        c.fillMat.opacity = 0.0;
        c.gridFaces.material = Array(6).fill(invisibleMat);
        c.rubikFaces.material = Array(6).fill(invisibleMat);
    });
    controls.enabled = false;
    controls.target.set(0, pageLayoutTargetY, 0);
    controls.update();
}

function buildFlatStateFromGridByHighestZ(sourceGrid = GridLogic.grid, sourceSpecials = gridSpecials) {
    const nextFlat = makeEmptyFlatGrid();
    const nextFlatSpecials = makeEmptyFlatSpecials();
    const representatives = [];

    for (let r = 0; r < FLAT_GRID_SIZE; r++) {
        for (let c = 0; c < FLAT_GRID_SIZE; c++) {
            const gx = c;
            const gy = 3 - r;
            let bestValue = 0;
            let bestZ = -1;
            let bestSpecial = null;
            let bestPowerZ = -1;
            let bestPowerSpecial = null;

            for (let z = 0; z < 4; z++) {
                const value = (sourceGrid[gx] && sourceGrid[gx][gy] && sourceGrid[gx][gy][z]) || 0;
                const special = (sourceSpecials[gx] && sourceSpecials[gx][gy]) ? sourceSpecials[gx][gy][z] : null;
                const normalized = normalizeSpecial(special);

                if (value > bestValue || (value === bestValue && value > 0 && z > bestZ)) {
                    bestValue = value;
                    bestZ = z;
                    bestSpecial = normalized;
                }
                if (value <= 0 && isPowerOnlySpecial(normalized) && z > bestPowerZ) {
                    bestPowerZ = z;
                    bestPowerSpecial = normalized;
                }
            }

            if (bestValue > 0 && bestZ >= 0) {
                nextFlat[r][c] = bestValue;
                nextFlatSpecials[r][c] = bestSpecial;
                representatives.push({
                    r, c, value: bestValue, special: bestSpecial,
                    from: { x: gx, y: gy, z: bestZ },
                    to: getFlatCellPosition(r, c)
                });
            } else if (bestPowerZ >= 0) {
                nextFlat[r][c] = 0;
                nextFlatSpecials[r][c] = bestPowerSpecial;
                representatives.push({
                    r, c, value: 0, special: bestPowerSpecial,
                    from: { x: gx, y: gy, z: bestPowerZ },
                    to: getFlatCellPosition(r, c)
                });
            }
        }
    }

    return { nextFlat, nextFlatSpecials, representatives };
}


function convertCurrent3DToFlatByHighestZ(animateTransition = false) {
    if (window.isTransitioning || window.isAnimatingMove) return;

    if (window.activeGameMode === 'rubiks') {
        convertRubiksToGridByHighest();
    }

    if (animateTransition && window.activeGameMode === 'grid') {
        animateGridToFlatByHighestZ();
        return;
    }

    animationToken += 1;
    window.isTransitioning = false;
    window.isAnimatingMove = false;
    suspendOrbitUpdates = false;

    const { nextFlat, nextFlatSpecials } = buildFlatStateFromGridByHighestZ(GridLogic.grid, gridSpecials);

    flatGrid = nextFlat;
    flatSpecials = nextFlatSpecials;
    clearFlatTiles();
    rebuildFlatTiles();

    currentSpacing = GRID_SPACING;
    updateCellPositions();
    pageLayoutTargetY = 0;
    setActiveGameMode('flat2d');
    cleanupSceneForFlatMode();
    lockFlatCamera();
    syncVisuals();
    positionHeaderForCurrentBoard();
    updateModeUI();
    checkGameOverFlatAndShow();
}

function animateGridToFlatByHighestZ() {
    if (window.activeGameMode !== 'grid' || window.isTransitioning || window.isAnimatingMove) return;
    clearAutoModeTransitionRaf();
    window.isTransitioning = true;
    suspendOrbitUpdates = true;
    controls.enabled = false;

    const { nextFlat, nextFlatSpecials, representatives } = buildFlatStateFromGridByHighestZ(GridLogic.grid, gridSpecials);
    const representativeKeys = new Set(representatives.map(rep => `${rep.from.x},${rep.from.y},${rep.from.z}`));

    const startCamera = camera.position.clone();
    const startTarget = controls.target.clone();

    const flatBaseCamera = new THREE.Vector3(0, 0, FLAT_CAMERA_Z);
    const flatBaseBounds = getBoardScreenBoundsForPose('flat2d', flatBaseCamera, 0);
    const header = document.getElementById('top-controls');
    const headerStartTop = parseFloat(getComputedStyle(header).top) || header.offsetTop || 16;
    const headerGap = getHeaderGapForMode('flat2d');
    const headerHeight = header ? (header.offsetHeight || 96) : 96;
    const headerEndTop = Math.max(16, (window.innerHeight - (headerHeight + headerGap + flatBaseBounds.height)) / 2);
    const desiredBoardTop = headerEndTop + headerHeight + headerGap;
    const flatVisibleHeight = 2 * FLAT_CAMERA_Z * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
    const flatWorldPerPixel = flatVisibleHeight / Math.max(window.innerHeight, 1);
    const finalFlatTargetY = (desiredBoardTop - flatBaseBounds.top) * flatWorldPerPixel;

    const endCamera = new THREE.Vector3(0, finalFlatTargetY, FLAT_CAMERA_Z);
    const endTarget = new THREE.Vector3(0, finalFlatTargetY, 0);
    const transitionCamera = camera.clone();

    flatGrid = nextFlat;
    flatSpecials = nextFlatSpecials;
    rebuildFlatTiles();

    flatBoardGroup.visible = true;
    flatTileLayer.visible = true;
    flatBoardMesh.material.opacity = 0;
    flatSlotMeshes.forEach(row => row.forEach(slot => slot.material.opacity = 0));
    setFlatTileLayerOpacity(0);

    const ghosts = representatives.map((rep) => {
        const ghostGroup = new THREE.Group();

        const ghostFaces = new THREE.Mesh(
            boxGeo,
            Array(6).fill(getMaterialForValue(rep.value, 'grid', rep.special))
        );

        const ghostTheme = rep.value > 0
            ? gameColors[rep.value]
            : getSpecialTileTheme(rep.special);

        const ghostFill = new THREE.Mesh(
            fillGeo,
            new THREE.MeshBasicMaterial({
                color: hex(ghostTheme ? ghostTheme.bg : CORE_COLOR),
                transparent: true,
                opacity: 1
            })
        );

        ghostGroup.add(ghostFill);
        ghostGroup.add(ghostFaces);

        const sourceCell = getCell(rep.from.x, rep.from.y, rep.from.z);
        ghostGroup.position.copy(sourceCell.group.position);
        ghostGroup.scale.set(1, 1, 1);
        scene.add(ghostGroup);

        return {
            group: ghostGroup,
            startPos: sourceCell.group.position.clone(),
            endPos: rep.to.clone(),
            startDepth: 1.0,
            endDepth: Math.max(FLAT_TILE_DEPTH, 0.04),
        };
    });

    const duration = 700;
    const start = performance.now();

    setGlobalMaterialOpacity('grid', 0.0);
    boundingBox.visible = false;
    boundingBoxMat.opacity = 0.0;
    cells.forEach((c) => {
        c.group.visible = false;
        c.fillMat.opacity = 0.0;
        c.wireframe.material.opacity = 0.0;
    });

    function frame(now) {
        try {
            const t = Math.min((now - start) / duration, 1);
            const g = t * t * t * (t * (t * 6 - 15) + 10);

            const currentTarget = new THREE.Vector3().lerpVectors(startTarget, endTarget, g);
            const currentCamera = new THREE.Vector3().lerpVectors(startCamera, endCamera, g);

            // Stable detached camera path
            transitionCamera.position.copy(currentCamera);
            transitionCamera.up.set(0, 1, 0);
            transitionCamera.lookAt(currentTarget);
            transitionCamera.updateMatrixWorld();

            camera.position.copy(transitionCamera.position);
            camera.quaternion.copy(transitionCamera.quaternion);
            camera.updateMatrixWorld();

            if (header) {
                header.style.top = `${headerStartTop + (headerEndTop - headerStartTop) * g}px`;
                header.style.transform = 'translateX(-50%)';
            }

            const boardRevealStart = 0.96;
            const boardReveal =
                g <= boardRevealStart ? 0 : Math.min((g - boardRevealStart) / (1 - boardRevealStart), 1);
            flatBoardMesh.material.opacity = boardReveal;
            flatSlotMeshes.forEach(row => row.forEach(slot => {
                slot.material.opacity = boardReveal;
            }));

            const realTileRevealStart = 0.90;
            const realTileReveal =
                g <= realTileRevealStart ? 0 : Math.min((g - realTileRevealStart) / (1 - realTileRevealStart), 1);
            setFlatTileLayerOpacity(realTileReveal);

            ghosts.forEach((ghost) => {
                const currentPos = new THREE.Vector3().lerpVectors(ghost.startPos, ghost.endPos, g);
                currentPos.y = ghost.endPos.y;
                ghost.group.position.copy(currentPos);

                const flattenStart = 0.78;
                const flattenMix =
                    g <= flattenStart ? 0 : Math.min((g - flattenStart) / (1 - flattenStart), 1);
                const depth = ghost.startDepth + (ghost.endDepth - ghost.startDepth) * flattenMix;
                ghost.group.scale.set(1, 1, depth);

                if (g >= 0.995) {
                    ghost.group.position.copy(ghost.endPos);
                    ghost.group.scale.set(1, 1, ghost.endDepth);
                }

                const ghostFade = g <= 0.88 ? 1 : Math.max(0, 1 - (g - 0.88) / 0.12);
                ghost.group.children.forEach(child => {
                    const mats = Array.isArray(child.material) ? child.material : [child.material];
                    mats.forEach(mat => {
                        if (!mat) return;
                        mat.transparent = true;
                        mat.opacity = ghostFade;
                    });
                });
            });

            if (t < 1) {
                requestAnimationFrame(frame);
            } else {
                setFlatTileLayerOpacity(1);
                ghosts.forEach((ghost) => scene.remove(ghost.group));

                flatBoardGroup.visible = true;
                flatTileLayer.visible = true;
                flatBoardMesh.material.opacity = 1;
                flatSlotMeshes.forEach(row => row.forEach(slot => {
                    slot.material.opacity = 1;
                }));

                camera.position.copy(endCamera);
                controls.target.copy(endTarget);
                camera.up.set(0, 1, 0);
                camera.lookAt(endTarget);
                camera.updateMatrixWorld();

                currentSpacing = GRID_SPACING;
                updateCellPositions();

                pageLayoutTargetY = finalFlatTargetY;
                setActiveGameMode('flat2d');
                cleanupSceneForFlatMode();
                lockFlatCamera();

                syncVisuals();
                if (header) {
                    header.style.top = `${headerEndTop}px`;
                    header.style.transform = 'translateX(-50%)';
                }

                skipNextCenteredLayout = true;
                updateModeUI();

                suspendOrbitUpdates = false;
                window.isTransitioning = false;
                checkGameOverFlatAndShow();
            }
        } catch (err) {
            console.error('animateGridToFlatByHighestZ failed:', err);
            ghosts.forEach((ghost) => scene.remove(ghost.group));
            releaseTransitionLock();
        }
    }

    requestAnimationFrame(frame);
}

function resetToFlatMode() {
    animationToken += 1;
    window.isTransitioning = false;
    window.isAnimatingMove = false;
    suspendOrbitUpdates = false;
    window.globalScore = 0;
    updateGlobalScore();
    flatGrid = makeEmptyFlatGrid();
    flatSpecials = makeEmptyFlatSpecials();
    clearFlatTiles();
    stopPets();
    initFlatMode();
    initPets();
    GridLogic.grid = Array(4).fill().map(() => Array(4).fill().map(() => Array(4).fill(0)));
    gridSpecials = makeEmptyGridSpecials();
    for (const face of Object.keys(RubikLogic.boards)) {
        RubikLogic.boards[face] = Array.from({ length: 4 }, () => Array(4).fill(0));
    }
    rubikSpecials = makeEmptyRubikSpecials();
    powerUpsUnlocked = false;
    currentSpacing = GRID_SPACING;
    updateCellPositions();
    pageLayoutTargetY = 0;
    setActiveGameMode('flat2d');
    cleanupSceneForFlatMode();
    lockFlatCamera();
    syncVisuals();
    positionHeaderForCurrentBoard();
    updateModeUI();
    window.isGameOverFlat = false;
    hideGameOverOverlay();
    checkGameOverFlatAndShow();
}

function resetToGridMode() {
    animationToken += 1;
    window.isTransitioning = false;
    window.isAnimatingMove = false;
    suspendOrbitUpdates = false;
    window.globalScore = 0;
    updateGlobalScore();
    stopPets();
    initFlatMode();
    initPets();

    const freshGrid = buildGridFromFlatState(flatGrid);
    const freshGridSpecials = buildGridSpecialsFromFlatState(flatSpecials, flatGrid);
    GridLogic.grid = cloneGridState(freshGrid);
    gridSpecials = cloneGridSpecials(freshGridSpecials);
    RubikLogic.boards = buildRubikBoardsFromGridState(freshGrid);
    rubikSpecials = buildRubikSpecialsFromGridState(freshGridSpecials, freshGrid);
    applyGridValuesToCells(freshGrid, freshGridSpecials);
    applyRubikValuesToFaces(RubikLogic.boards, rubikSpecials);

    clearFlatTiles();
    flatBoardGroup.visible = false;
    flatTileLayer.visible = false;
    currentSpacing = GRID_SPACING;
    updateCellPositions();
    pageLayoutTargetY = 0;
    currentGridFace = 'front';
    setActiveGameMode('grid');
    boundingBox.visible = true;
    boundingBox.scale.set(1, 1, 1);
    boundingBoxMat.opacity = 0.3;
    rubikWireframeMat.opacity = 0.0;
    setGlobalMaterialOpacity('grid', 1.0);
    setGlobalMaterialOpacity('rubiks', 0.0);
    snapToGridIdleView(true);
    syncVisuals();
    positionHeaderForCurrentBoard();
    updateModeUI();
    window.isGameOverFlat = false;
    hideGameOverOverlay();
}

function resetToRubiksMode() {
    animationToken += 1;
    window.isTransitioning = false;
    window.isAnimatingMove = false;
    suspendOrbitUpdates = false;
    window.globalScore = 0;
    updateGlobalScore();
    stopPets();
    initFlatMode();
    initPets();

    const freshGrid = buildGridFromFlatState(flatGrid);
    const freshGridSpecials = buildGridSpecialsFromFlatState(flatSpecials, flatGrid);
    GridLogic.grid = cloneGridState(freshGrid);
    gridSpecials = cloneGridSpecials(freshGridSpecials);
    RubikLogic.boards = buildRubikBoardsFromGridState(freshGrid);
    rubikSpecials = buildRubikSpecialsFromGridState(freshGridSpecials, freshGrid);
    applyGridValuesToCells(freshGrid, freshGridSpecials);
    applyRubikValuesToFaces(RubikLogic.boards, rubikSpecials);

    clearFlatTiles();
    flatBoardGroup.visible = false;
    flatTileLayer.visible = false;
    currentSpacing = RUBIK_SPACING;
    updateCellPositions();
    pageLayoutTargetY = 0;
    setActiveGameMode('rubiks');
    boundingBox.visible = false;
    boundingBox.scale.set(1, 1, 1);
    boundingBoxMat.opacity = 0.0;
    rubikWireframeMat.opacity = 1.0;
    setGlobalMaterialOpacity('grid', 0.0);
    setGlobalMaterialOpacity('rubiks', 1.0);
    controls.enabled = true;
    controls.update();
    syncVisuals();
    positionHeaderForCurrentBoard();
    updateModeUI();
    window.isGameOverFlat = false;
    hideGameOverOverlay();
}

function convertFlatToGrid() {
    if (window.activeGameMode !== 'flat2d' || window.isTransitioning || window.isAnimatingMove) return;
    window.isTransitioning = true;

    const targetGrid = buildGridFromFlatState(flatGrid);
    const targetGridSpecials = buildGridSpecialsFromFlatState(flatSpecials, flatGrid);
    applyGridValuesToCells(targetGrid, targetGridSpecials);

    const animated = [];
    for (let r = 0; r < FLAT_GRID_SIZE; r++) {
        for (let c = 0; c < FLAT_GRID_SIZE; c++) {
            const tile = flatTiles[r][c];
            if (!tile) continue;
            const targetCell = getCell(c, 3 - r, FLAT_FRONT_Z);
            const targetFrontPos = targetCell.group.position.clone();
            animated.push({
                tile,
                special: flatSpecials[r][c],
                startPos: tile.position.clone(),
                endPos: targetFrontPos,
                startDepth: FLAT_TILE_DEPTH,
                endDepth: 1.02
            });
        }
    }

    const header = document.getElementById('top-controls');
    const headerStartTop = parseFloat(getComputedStyle(header).top) || header.offsetTop || 16;
    const headerEndBounds = getBoardScreenBoundsForPose('grid', getGridIdleCameraPosition(), 0);
    const headerGap = getHeaderGapForMode('grid');
    const headerHeight = header ? (header.offsetHeight || 96) : 96;
    const headerEndTop = Math.max(16, (window.innerHeight - (headerHeight + headerGap + headerEndBounds.height)) / 2);

    const startCamera = camera.position.clone();
    const endCamera = getGridIdleCameraPosition();
    boundingBox.visible = true;
    boundingBoxMat.opacity = 0;
    const duration = 700;
    const start = performance.now();

    function frame(now) {
        const t = Math.min((now - start) / duration, 1);
        const g = t * t * t * (t * (t * 6 - 15) + 10);
        camera.position.copy(startCamera).lerp(endCamera, g);
        camera.lookAt(0, 0, 0);
        if (header) {
            header.style.top = `${headerStartTop + (headerEndTop - headerStartTop) * g}px`;
            header.style.transform = 'translateX(-50%)';
        }
        boundingBoxMat.opacity = 0.3 * g;
        flatBoardMesh.material.opacity = 1 - g;
        flatSlotMeshes.forEach(row => row.forEach(slot => slot.material.opacity = 1 - g));
        animated.forEach(item => {
            item.tile.position.lerpVectors(item.startPos, item.endPos, g);
            item.tile.userData.mesh.scale.z = item.startDepth + (item.endDepth - item.startDepth) * g;
        });
        if (t < 1) requestAnimationFrame(frame);
        else {
            camera.position.copy(endCamera);
            camera.lookAt(0, 0, 0);
            controls.target.set(0, 0, 0);
            controls.update();
            GridLogic.grid = cloneGridState(targetGrid);
            gridSpecials = cloneGridSpecials(targetGridSpecials);
            pageLayoutTargetY = 0;
            currentGridFace = 'front';
            setActiveGameMode('grid');
            flatBoardMesh.material.opacity = 1;
            flatSlotMeshes.forEach(row => row.forEach(slot => slot.material.opacity = 1));
            clearFlatTiles();
            window.isTransitioning = false;
            syncVisuals();
            setGlobalMaterialOpacity('grid', 1.0);
            setGlobalMaterialOpacity('rubiks', 0.0);
            cells.forEach((c) => {
                c.group.visible = true;
                c.gridFaces.visible = true;
                c.rubikFaces.visible = true;
                c.fill.visible = true;
            });
            updateModeUI();
        }
    }
    requestAnimationFrame(frame);
}


function convertRubiksToGridByHighest() {
GridLogic.grid = computeGridFromRubiksByHighest(RubikLogic.boards, rubikSpecials, GridLogic.grid);
gridSpecials = computeGridSpecialsFromRubiksByHighest(RubikLogic.boards, rubikSpecials, GridLogic.grid);
}

function applyGridValuesToCells(gridState = GridLogic.grid, specialState = gridSpecials) {
cells.forEach(c => {
    c.group.userData.gridValue = (gridState[c.logical.x] && gridState[c.logical.x][c.logical.y] && gridState[c.logical.x][c.logical.y][c.logical.z]) || 0;
    c.group.userData.gridSpecial = (specialState[c.logical.x] && specialState[c.logical.x][c.logical.y]) ? specialState[c.logical.x][c.logical.y][c.logical.z] : null;
});
}

function applyRubikValuesToFaces(rubikState = RubikLogic.boards, specialState = rubikSpecials) {
cells.forEach(c => {
    const rMats = Array(6).fill(invisibleMat);

    for (const face of Object.keys(rubikState)) {
        for (let r = 0; r < 4; r++) {
            for (let cL = 0; cL < 4; cL++) {
                const val = rubikState[face][r][cL];
                const special = specialState[face][r][cL];
                if (!cellHasContent(val, special)) continue;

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

    c.rubikFaces.material = rMats;
});
}

function toggleGridRubikMode() {
    if (window.isTransitioning || window.isAnimatingMove) return;
    clearAutoModeTransitionRaf();
    const token = ++animationToken;
    window.isTransitioning = true;
    suspendOrbitUpdates = true;
    controls.enabled = false;

    const fromMode = window.activeGameMode;
    const targetMode = fromMode === 'grid' ? 'rubiks' : 'grid';
    const sourceGridState = cloneGridState(GridLogic.grid);
    const sourceGridSpecials = cloneGridSpecials(gridSpecials);
    const sourceRubikState = RubikLogic.cloneBoards(RubikLogic.boards);
    const sourceRubikSpecials = cloneRubikSpecials(rubikSpecials);

    const targetGridState = targetMode === 'rubiks'
        ? cloneGridState(sourceGridState)
        : computeGridFromRubiksByHighest(sourceRubikState, sourceRubikSpecials, sourceGridState);
    const targetGridSpecials = targetMode === 'rubiks'
        ? cloneGridSpecials(sourceGridSpecials)
        : computeGridSpecialsFromRubiksByHighest(sourceRubikState, sourceRubikSpecials, sourceGridState);
    const targetRubikState = targetMode === 'rubiks'
        ? buildRubikBoardsFromGridState(sourceGridState)
        : RubikLogic.cloneBoards(sourceRubikState);
    const targetRubikSpecials = targetMode === 'rubiks'
        ? buildRubikSpecialsFromGridState(sourceGridSpecials, sourceGridState)
        : cloneRubikSpecials(sourceRubikSpecials);

    applyGridValuesToCells(targetGridState, targetGridSpecials);
    applyRubikValuesToFaces(targetRubikState, targetRubikSpecials);
    boundingBox.visible = true;

    const duration = 720;
    const start = performance.now();
    const startSpacing = targetMode === 'rubiks' ? GRID_SPACING : RUBIK_SPACING;
    const endSpacing = targetMode === 'rubiks' ? RUBIK_SPACING : GRID_SPACING;

    function frame(now) {
        if (token !== animationToken) {
          releaseTransitionLock();
          return;
        }

        const t = Math.min((now - start) / duration, 1);
        const g = t * t * t * (t * (t * 6 - 15) + 10);

        currentSpacing = startSpacing + (endSpacing - startSpacing) * g;
        updateCellPositions();

        if (targetMode === 'rubiks') {
            const scaleDown = 1.0 - g * (1.0 - (RUBIK_SPACING / GRID_SPACING));
            boundingBox.scale.set(scaleDown, scaleDown, scaleDown);
            boundingBoxMat.opacity = 0.3 * (1 - g);
            rubikWireframeMat.opacity = g;

            setGlobalMaterialOpacity('grid', 1 - g);
            setGlobalMaterialOpacity('rubiks', g);

            cells.forEach(c => {
                const val = c.group.userData.gridValue || 0;
                const special = c.group.userData.gridSpecial;
                if (cellHasContent(val, special)) {
                    const fillHex = val > 0 ? hex(gameColors[val].bg) : hex(getSpecialTileTheme(special).bg);
                    const gridColor = new THREE.Color(fillHex);
                    c.fillMat.color.lerpColors(gridColor, new THREE.Color(CORE_COLOR), g);
                    c.fillMat.opacity = 1.0;
                } else {
                    c.fillMat.color.setHex(CORE_COLOR);
                    c.fillMat.opacity = Math.pow(g, 2);
                }
            });
        } else {
            const scaleUp = (RUBIK_SPACING / GRID_SPACING) + g * (1.0 - (RUBIK_SPACING / GRID_SPACING));
            const handoffCutoff = 0.94;
            const revealMix = g < handoffCutoff ? 0 : Math.min((g - handoffCutoff) / (1 - handoffCutoff), 1);
            const rubikFade = 1 - revealMix;

            boundingBox.scale.set(scaleUp, scaleUp, scaleUp);
            boundingBoxMat.opacity = 0.3;
            rubikWireframeMat.opacity = rubikFade;

            setGlobalMaterialOpacity('rubiks', rubikFade);
            setGlobalMaterialOpacity('grid', revealMix);

            cells.forEach(c => {
                const val = c.group.userData.gridValue || 0;
                const special = c.group.userData.gridSpecial;
                if (cellHasContent(val, special)) {
                    const fillHex = val > 0 ? hex(gameColors[val].bg) : hex(getSpecialTileTheme(special).bg);
                    const gridColor = new THREE.Color(fillHex);
                    const bodyMix = Math.min(g / handoffCutoff, 1);
                    c.fillMat.color.lerpColors(new THREE.Color(CORE_COLOR), gridColor, bodyMix);
                    c.fillMat.opacity = 1.0;
                } else {
                    c.fillMat.opacity = 1.0 - Math.min(g / handoffCutoff, 1);
                }
            });

            if (g >= handoffCutoff) {
                rubikWireframeMat.opacity = 0.0;
            }
        }

        if (t < 1) {
            requestAnimationFrame(frame);
        } else {
            try {
                currentSpacing = endSpacing;
                updateCellPositions();

                GridLogic.grid = cloneGridState(targetGridState);
                gridSpecials = cloneGridSpecials(targetGridSpecials);
                RubikLogic.boards = RubikLogic.cloneBoards(targetRubikState);
                rubikSpecials = cloneRubikSpecials(targetRubikSpecials);

                if (targetMode === 'grid') {
                    currentGridFace = getDominantCubeFace();
                }

                setActiveGameMode(targetMode);
                syncVisuals();

                if (targetMode === 'grid') {
                    currentSpacing = GRID_SPACING;
                    updateCellPositions();
                    boundingBox.visible = true;
                    boundingBox.scale.set(1, 1, 1);
                    boundingBoxMat.opacity = 0.3;
                    rubikWireframeMat.opacity = 0.0;
                    setGlobalMaterialOpacity('grid', 1.0);
                    setGlobalMaterialOpacity('rubiks', 0.0);
                    preserveNextGridPose = true;
                    skipNextCenteredLayout = true;
                } else {
                    currentSpacing = RUBIK_SPACING;
                    updateCellPositions();
                    boundingBox.visible = false;
                    rubikWireframeMat.opacity = 1.0;
                    setGlobalMaterialOpacity('grid', 0.0);
                    setGlobalMaterialOpacity('rubiks', 1.0);
                    skipNextCenteredLayout = true;
                }

                updateGlobalScore();
                updateModeUI();
            } finally {
                window.isTransitioning = false;
                suspendOrbitUpdates = false;

                if (typeof controls !== 'undefined' && controls) {
                    controls.enabled = true;
                    controls.update();
                }
            }
        }
    }

    requestAnimationFrame(frame);
}

toggleBtnEl.addEventListener('click', () => {
    if (window.activeGameMode === 'flat2d') {
        convertFlatToGrid();
    }
});

if (toGridBtnEl) {
    toGridBtnEl.addEventListener('click', () => {
        if (window.isTransitioning || window.isAnimatingMove) return;
        clearAutoModeTransitionRaf();

        if (window.activeGameMode === 'grid' || window.activeGameMode === 'rubiks') {
            toggleGridRubikMode();
        }
    });
}

if (toFlatBtnEl) {
    toFlatBtnEl.addEventListener('click', () => {
        if (window.isTransitioning || window.isAnimatingMove) return;
        clearAutoModeTransitionRaf();

        if (window.activeGameMode === 'grid') convertCurrent3DToFlatByHighestZ(true);
        else if (window.activeGameMode !== 'flat2d') convertCurrent3DToFlatByHighestZ();
    });
}

function handleSideToGrid(event) {
    if (event) {
        event.preventDefault();
        event.stopPropagation();
    }
    if (window.isTransitioning || window.isAnimatingMove) return;
    if (window.activeGameMode === 'rubiks') {
        toggleGridRubikMode();
    }
}

function handleSideToFlat(event) {
    if (event) {
        event.preventDefault();
        event.stopPropagation();
    }

    if (window.isTransitioning || window.isAnimatingMove) return;

    clearAutoModeTransitionRaf();

    if (window.activeGameMode === 'grid') {
        convertCurrent3DToFlatByHighestZ(true);
    } else if (window.activeGameMode === 'rubiks') {
        convertCurrent3DToFlatByHighestZ();
    }
}

if (sideToGridBtnEl) {
    sideToGridBtnEl.addEventListener('pointerdown', handleSideToGrid, { passive: false });
    sideToGridBtnEl.addEventListener('click', handleSideToGrid, { passive: false });
}

if (sideToFlatBtnEl) {
    sideToFlatBtnEl.addEventListener('click', handleSideToFlat, { passive: false });
}

function releaseMoveLock() {
    window.isAnimatingMove = false;

    if (typeof controls !== 'undefined' && controls) {
        controls.enabled = window.activeGameMode !== 'flat2d';
        controls.update();
    }
}

function releaseTransitionLock() {
    window.isTransitioning = false;
    suspendOrbitUpdates = false;

    if (typeof controls !== 'undefined' && controls) {
        controls.enabled = window.activeGameMode !== 'flat2d';
        controls.update();
    }
}

function clearInteractionLocks() {
    animationToken += 1;
    clearAutoModeTransitionRaf();

    dragInfo = null;
    flatSwipeStart = null;
    isCameraAnimating = false;
    suspendOrbitUpdates = false;

    if (typeof controls !== 'undefined' && controls) {
        controls.enabled = window.activeGameMode !== 'flat2d';
        controls.update();
    }

    window.isTransitioning = false;
    window.isAnimatingMove = false;

    cells.forEach(c => {
        c.gridFaces.visible = true;
        c.rubikFaces.visible = true;
        c.fill.visible = true;
        c.wireframe.visible = true;
   });
}

restartBtnEl.addEventListener('click', () => {
    clearInteractionLocks();

    if (typeof playRestartAudio === 'function') playRestartAudio();
    if (typeof resetBGM === 'function') resetBGM(); 

    highestTileEverReached = 0;
    document.body.classList.remove('bg-phase-2', 'bg-phase-3');
    resetToFlatMode();
});

document.getElementById('gameover-restart-btn').addEventListener('click', () => {
    clearInteractionLocks();
    if (typeof playRestartAudio === 'function') playRestartAudio();
    if (typeof resetBGM === 'function') resetBGM();
    resetToFlatMode();
});

function animateFlatMove(plan) {
    const token = ++animationToken;
    window.isAnimatingMove = true;

    const hasBomb = plan.moves.some(m => m.merged && (isBombSpecial(flatSpecials[m.from.r][m.from.c]) || isBombSpecial(flatSpecials[m.to.r][m.to.c])));
    if (hasBomb) playBombAudio();
    else playFlickAudio();

    const oldRefs = flatTiles.map(row => row.slice());
    const duration = 120;
    const start = performance.now();

    function frame(now) {
        if (token !== animationToken) {
          releaseMoveLock();
          return;
        }
        const t = Math.min((now - start) / duration, 1);
        const g = 1 - Math.pow(1 - t, 3);

        plan.moves.forEach(move => {
            const tile = oldRefs[move.from.r][move.from.c];
            if (!tile) return;
            const from = getFlatCellPosition(move.from.r, move.from.c);
            const to = getFlatCellPosition(move.to.r, move.to.c);
            tile.position.set(
                from.x + (to.x - from.x) * g,
                from.y + (to.y - from.y) * g,
                0
            );
        });

        if (t < 1) requestAnimationFrame(frame);
        else {
            flatGrid = cloneFlatGrid(plan.nextGrid);
            flatSpecials = cloneFlatSpecials(plan.nextSpecials);
            window.globalScore += plan.gained;
            updateGlobalScore();
            rebuildFlatTiles();
            plan.mergedTargets.forEach(cell => pulseFlatTile(flatTiles[cell.r][cell.c], token));
            spawnFlatRandom(token);
            refreshPowerUpsAfterMove(getMaxTileInFlatState(flatGrid));
            window.isAnimatingMove = false;
            maybeTriggerAutoModeProgress();
            checkGameOverFlatAndShow();
        }
    }
    requestAnimationFrame(frame);
}

function animateGridMove(plan, callback) {
    const token = ++animationToken;
    window.isAnimatingMove = true;

    const hasBomb = plan.slideActions.some(a => a.merged && (isBombSpecial(gridSpecials[a.fromRef.x][a.fromRef.y][a.fromRef.z]) || isBombSpecial(gridSpecials[a.toRef.x][a.toRef.y][a.toRef.z])));
    if (hasBomb) playBombAudio();
    else playFlickAudio();

    const hiddenCells = new Set();
    plan.slideActions.forEach(a => {
        hiddenCells.add(`${a.fromRef.x},${a.fromRef.y},${a.fromRef.z}`);
        if (a.merged) hiddenCells.add(`${a.toRef.x},${a.toRef.y},${a.toRef.z}`);
    });

    cells.forEach(c => {
        const key = `${c.logical.x},${c.logical.y},${c.logical.z}`;
        const shouldHide = hiddenCells.has(key);
        c.gridFaces.visible = !shouldHide;
        c.fill.visible = !shouldHide;
    });

    const ghosts = [];
    plan.slideActions.forEach(a => {
        const ghostGroup = new THREE.Group();
        const ghostFaces = new THREE.Mesh(boxGeo, Array(6).fill(getMaterialForValue(a.value, 'grid', a.special)));
        const ghostFillMat = new THREE.MeshBasicMaterial({ color: a.value > 0 ? hex(gameColors[a.value].bg) : hex(getSpecialTileTheme(a.special).bg) });
        const ghostFill = new THREE.Mesh(fillGeo, ghostFillMat);
        ghostGroup.add(ghostFaces);
        ghostGroup.add(ghostFill);

        const cx1 = a.fromRef.x - 1.5; const cy1 = a.fromRef.y - 1.5; const cz1 = a.fromRef.z - 1.5;
        const cx2 = a.toRef.x - 1.5; const cy2 = a.toRef.y - 1.5; const cz2 = a.toRef.z - 1.5;

        const startPos = new THREE.Vector3(cx1 * GRID_SPACING, cy1 * GRID_SPACING, cz1 * GRID_SPACING);
        const endPos = new THREE.Vector3(cx2 * GRID_SPACING, cy2 * GRID_SPACING, cz2 * GRID_SPACING);

        ghostGroup.position.copy(startPos);
        scene.add(ghostGroup);
        ghosts.push({ group: ghostGroup, startPos, endPos });
    });

    const duration = 250; const start = performance.now();
    function frame(now) {
        if (token !== animationToken) {
            ghosts.forEach(ghost => scene.remove(ghost.group));
            cells.forEach(c => {
                c.gridFaces.visible = true;
                c.fill.visible = true;
            });
            releaseMoveLock();
            return;
        }
        const t = Math.min((now - start) / duration, 1);
        const g = 1 - Math.pow(1 - t, 2.4);

        ghosts.forEach(ghost => {
            ghost.group.position.lerpVectors(ghost.startPos, ghost.endPos, g);
        });

        if (t < 1) requestAnimationFrame(frame);
        else {
            try {
                ghosts.forEach(ghost => scene.remove(ghost.group));
                cells.forEach(c => {
                    c.gridFaces.visible = true;
                    c.fill.visible = true;
                });
                callback();
            } finally {
                window.isAnimatingMove = false;
                if (typeof controls !== 'undefined' && controls) {
                    controls.enabled = window.activeGameMode !== 'flat2d';
                    controls.update();
                }
            }
        }
    }
    requestAnimationFrame(frame);
}

function animateRubikMove(logicMove, plan, threeAngle, callback) {
    const token = ++animationToken;
    window.isAnimatingMove = true;

    const hasBomb = plan.slideActions.some(a => a.merged && (isBombSpecial(rubikSpecials[a.fromRef.face][a.fromRef.row][a.fromRef.col]) || isBombSpecial(rubikSpecials[a.toRef.face][a.toRef.row][a.toRef.col])));
    if (hasBomb) playBombAudio();
    else playFlickAudio();
    
    const expectedLayer = logicMove.axis === 'y' ? -logicMove.layer : logicMove.layer;
    const physicalLayer = expectedLayer * (RUBIK_SPACING / 2);
    const affectedCells = cells.filter(c => Math.abs(c.group.position[logicMove.axis] - physicalLayer) < 0.1);
    const mergedTargetKeys = new Set(
        plan.slideActions
            .filter(a => a.merged)
            .map(a => `${a.face}:${a.toRef.row}:${a.toRef.col}`)
    );

    affectedCells.forEach(c => c.rubikFaces.visible = false);
    affectedCells.forEach(c => c.fill.visible = false);
    affectedCells.forEach(c => c.wireframe.visible = false);

    const pivot = new THREE.Group();
    scene.add(pivot);
    const ghosts = [];
    const stickerGeo = new THREE.PlaneGeometry(0.9, 0.9);
    const zAxis = new THREE.Vector3(0, 0, 1);
    const stickerOffset = 0.5145;
    const backStickerInset = 0.0015;

    function createStickerPlanes(parentGroup, value, special, threeNormal) {
        const baseMat = getMaterialForValue(value, 'rubiks', special);
        if (!baseMat || baseMat === invisibleMat) return [];

        const mats = [];
        const normal = threeNormal.clone().normalize();
        const baseQuat = new THREE.Quaternion().setFromUnitVectors(zAxis, normal);

        const frontMat = baseMat.clone();
        frontMat.transparent = true;
        frontMat.opacity = 1;
        frontMat.depthWrite = false;
        frontMat.side = THREE.FrontSide;
        frontMat.polygonOffset = true;
        frontMat.polygonOffsetFactor = -2;
        frontMat.polygonOffsetUnits = -2;

        const front = new THREE.Mesh(stickerGeo, frontMat);
        front.quaternion.copy(baseQuat);
        front.position.copy(normal).multiplyScalar(stickerOffset);
        parentGroup.add(front);
        mats.push(frontMat);

        const backMat = baseMat.clone();
        backMat.transparent = true;
        backMat.opacity = 1;
        backMat.depthWrite = false;
        backMat.side = THREE.FrontSide;
        backMat.polygonOffset = true;
        backMat.polygonOffsetFactor = -2;
        backMat.polygonOffsetUnits = -2;

        const back = new THREE.Mesh(stickerGeo, backMat);
        back.quaternion.copy(baseQuat);
        back.rotateY(Math.PI);
        back.position.copy(normal).multiplyScalar(stickerOffset - backStickerInset);
        parentGroup.add(back);
        mats.push(backMat);

        return mats;
    }
    
    for (const face of Object.keys(RubikLogic.boards)) {
        for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
            const value = RubikLogic.boards[face][r][c];
            const special = rubikSpecials[face][r][c];
            if (!cellHasContent(value, special)) continue;
            const sticker = RubikLogic.cellToSticker(face, r, c);
            if (Math.round(sticker.pos[logicMove.axis]) !== Math.round(logicMove.layer)) continue;

            const moveAction = plan.slideActions.find(a => a.face === face && a.fromRef.row === r && a.fromRef.col === c);
            const isReceiver = mergedTargetKeys.has(`${face}:${r}:${c}`) && !moveAction;
            const renderSpecial = moveAction ? moveAction.special : special;

            const ghostGroup = new THREE.Group();
            const ghostFaces = new THREE.Mesh(boxGeo, Array(6).fill(invisibleMat));
            const ghostFillMat = new THREE.MeshBasicMaterial({ color: CORE_COLOR, transparent: true, opacity: 1, depthWrite: false });
            const ghostFill = new THREE.Mesh(fillGeo, ghostFillMat);
            const ghostWireMat = rubikWireframeMat.clone();
            ghostWireMat.transparent = true;
            ghostWireMat.opacity = 1;
            ghostWireMat.depthWrite = false;
            const ghostWire = new THREE.LineSegments(edgesGeo, ghostWireMat);
            ghostGroup.add(ghostFaces);
            ghostGroup.add(ghostFill);
            ghostGroup.add(ghostWire);

            const threeNormal = new THREE.Vector3(sticker.n.x, -sticker.n.y, sticker.n.z);
            const stickerMats = createStickerPlanes(ghostGroup, value, renderSpecial, threeNormal);

            const SCALE_MULT = RUBIK_SPACING / 2;
            const startPos = new THREE.Vector3(sticker.pos.x * SCALE_MULT, -sticker.pos.y * SCALE_MULT, sticker.pos.z * SCALE_MULT);
            let endPos = startPos.clone();
            if (moveAction) {
                const endSticker = RubikLogic.cellToSticker(moveAction.face, moveAction.toRef.row, moveAction.toRef.col);
                endPos.set(endSticker.pos.x * SCALE_MULT, -endSticker.pos.y * SCALE_MULT, endSticker.pos.z * SCALE_MULT);
            }

            ghostGroup.position.copy(startPos);
            pivot.add(ghostGroup);
            ghosts.push({
                group: ghostGroup,
                startPos,
                endPos,
                merged: moveAction ? moveAction.merged : isReceiver,
                isReceiver,
                isPowerOnly: isPowerOnlySpecial(renderSpecial),
                stickerMats,
                fillMat: ghostFillMat,
                wireMat: ghostWireMat
            });
        }
    }
    
    const staticFillGeo = new THREE.BoxGeometry(1.01, 1.01, 1.01);
    affectedCells.forEach(c => {
        const emptyGroup = new THREE.Group();
        const emptyFill = new THREE.Mesh(staticFillGeo, new THREE.MeshBasicMaterial({ color: CORE_COLOR }));
        const emptyWire = new THREE.LineSegments(edgesGeo, rubikWireframeMat);
        emptyGroup.add(emptyFill); emptyGroup.add(emptyWire);
        emptyGroup.position.copy(c.group.position); 
        pivot.add(emptyGroup);
    });

    const targetRot = (threeAngle * Math.PI) / 180;
    const duration = 380;
    const start = performance.now();
    const axisMap = { x: 'x', y: 'y', z: 'z' };
    const rAxis = axisMap[logicMove.axis];

    function applyGhostOpacity(ghost, opacity) {
        const clamped = Math.max(0, Math.min(1, opacity));
        if (ghost.stickerMats) ghost.stickerMats.forEach(mat => { if (mat) mat.opacity = clamped; });
        if (ghost.fillMat) ghost.fillMat.opacity = clamped;
        if (ghost.wireMat) ghost.wireMat.opacity = clamped;
    }

    function frame(now) {
        if (token !== animationToken) {
            scene.remove(pivot);
            stickerGeo.dispose();

            ghosts.forEach(ghost => {
                if (ghost.stickerMats) ghost.stickerMats.forEach(mat => mat && mat.dispose());
                if (ghost.fillMat) ghost.fillMat.dispose();
                if (ghost.wireMat) ghost.wireMat.dispose();
            });

            affectedCells.forEach(c => {
                c.rubikFaces.visible = true;
                c.fill.visible = true;
                c.wireframe.visible = true;
            });

            releaseMoveLock();
            return;
        }
        const t = Math.min((now - start) / duration, 1);
        const g = 1 - Math.pow(1 - t, 2.4);
        pivot.rotation[rAxis] = targetRot * g;
        ghosts.forEach(ghost => {
            ghost.group.position.lerpVectors(ghost.startPos, ghost.endPos, g);
            ghost.group.scale.setScalar(1);
            applyGhostOpacity(ghost, 1);
        });
        if (t < 1) requestAnimationFrame(frame);
        else {
            try {
                scene.remove(pivot);
                stickerGeo.dispose();
                ghosts.forEach(ghost => {
                    if (ghost.stickerMats) ghost.stickerMats.forEach(mat => mat && mat.dispose());
                    if (ghost.fillMat) ghost.fillMat.dispose();
                    if (ghost.wireMat) ghost.wireMat.dispose();
                });
                affectedCells.forEach(c => {
                    c.rubikFaces.visible = true;
                    c.fill.visible = true;
                    c.wireframe.visible = true;
                });
                callback(plan.mergeHighlights);
            } finally {
                window.isAnimatingMove = false;
                if (typeof controls !== 'undefined' && controls) {
                    controls.enabled = true;
                    controls.update();
                }
            }
        }
    }
    requestAnimationFrame(frame);
}

// --- FLIP SCOREBOARD EVENTS ---
document.addEventListener('DOMContentLoaded', () => {
    const flipToBackBtn = document.getElementById('flip-to-back-btn');
    const flipToFrontBtn = document.getElementById('flip-to-front-btn');
    const topControls = document.getElementById('top-controls');

    if (flipToBackBtn) {
        flipToBackBtn.addEventListener('click', () => {
            topControls.classList.add('flipped');
            if (typeof playFlickAudio === 'function') playFlickAudio();
        });
    }
    
    if (flipToFrontBtn) {
        flipToFrontBtn.addEventListener('click', () => {
            topControls.classList.remove('flipped');
            if (typeof playFlickAudio === 'function') playFlickAudio();
        });
    }

    // --- DROPDOWN SAFETY CHECKS (Add this inside your DOMContentLoaded event) ---
    const p2Select = document.getElementById('cheat-p2');
    const p3Select = document.getElementById('cheat-p3');

    if (p2Select && p3Select) {
        // If Phase 2 is set too high, bump Phase 3 up automatically
        p2Select.addEventListener('change', () => {
            const p2Val = parseInt(p2Select.value);
            const p3Val = parseInt(p3Select.value);
            if (p2Val >= p3Val) p3Select.value = (p2Val * 2).toString(); 
        });

        // If Phase 3 is set too low, bump Phase 2 down automatically
        p3Select.addEventListener('change', () => {
            const p2Val = parseInt(p2Select.value);
            const p3Val = parseInt(p3Select.value);
            if (p3Val <= p2Val) p2Select.value = (p3Val / 2).toString(); 
        });
    }
});