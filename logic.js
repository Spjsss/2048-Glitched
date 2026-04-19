/* * Copyright (c) 2026 [Sui Bian Fang]. 
 * This project is proprietary. No commercial or non-commercial 
 * use is permitted without a specific license agreement.
 */
setActiveGameMode('flat2d');
window.isTransitioning = false;
window.isAnimatingMove = false;
window.globalScore = 0;
window.isGameOverFlat = false;

document.addEventListener('DOMContentLoaded', () => {
    const startBtn = document.getElementById('start-game-btn');
    const overlay = document.getElementById('start-overlay');
    
    startBtn.addEventListener('click', () => {
        const bootGlitch = document.getElementById('boot-glitch');
        if (startBtn.dataset.booting === '1') return;

        startBtn.dataset.booting = '1';
        startBtn.disabled = true;
        document.body.classList.add('booting');

        if (typeof playFlickAudio === 'function') playFlickAudio();
        if (bootGlitch) {
            bootGlitch.classList.remove('active');
            void bootGlitch.offsetWidth; // force restart
            bootGlitch.classList.add('active');
        }

        setTimeout(() => {
            if (typeof transitionToGameBGM === 'function') {
                transitionToGameBGM();
            }

            overlay.classList.add('hidden');

            if (typeof initFlatMode === 'function') initFlatMode();
            if (typeof syncVisuals === 'function') syncVisuals();
            if (typeof updateModeUI === 'function') updateModeUI();

            window.isGameOverFlat = false;
            document.getElementById('gameover-overlay').classList.add('hidden');
        }, 1100);

        setTimeout(() => {
            if (bootGlitch) bootGlitch.classList.remove('active');
            document.body.classList.remove('booting');
            startBtn.dataset.booting = '0';
            startBtn.disabled = false;
        }, 1600);
    });
});

function setActiveGameMode(mode) {
    window.activeGameMode = mode;
    document.documentElement.setAttribute('data-mode', mode);
}

function hex(colorStr) { return parseInt(colorStr.replace('#', '0x'), 16); }

let animationToken = 0;
let flatGrid = Array.from({ length: FLAT_GRID_SIZE }, () => Array(FLAT_GRID_SIZE).fill(0));
let flatSpecials = Array.from({ length: FLAT_GRID_SIZE }, () => Array(FLAT_GRID_SIZE).fill(null));
let flatTiles = Array.from({ length: FLAT_GRID_SIZE }, () => Array(FLAT_GRID_SIZE).fill(null));
let flatSwipeStart = null;

const LOGIC_GRID_SIZE = 4;
const FACE_NAMES = ['front', 'back', 'left', 'right', 'top', 'bottom'];
const FLAT_DIRECTIONS = ['left', 'right', 'up', 'down'];

let gridSpecials = makeEmptyGridSpecials();
let rubikSpecials = makeEmptyRubikSpecials();
let powerUpsUnlocked = false;

function makeEmptyFlatSpecials() {
    return Array.from({ length: FLAT_GRID_SIZE }, () => Array(FLAT_GRID_SIZE).fill(null));
}

function cloneFlatSpecials(source = flatSpecials) {
    return source.map(row => row.slice());
}

function makeEmptyGridSpecials() {
    return Array.from({ length: LOGIC_GRID_SIZE }, () =>
        Array.from({ length: LOGIC_GRID_SIZE }, () => Array(LOGIC_GRID_SIZE).fill(null))
    );
}

function cloneGridSpecials(source = gridSpecials) {
    return source.map(plane => plane.map(row => row.slice()));
}

function makeEmptyRubikSpecials() {
    const specials = {};
    for (const face of FACE_NAMES) {
        specials[face] = Array.from({ length: 4 }, () => Array(4).fill(null));
    }
    return specials;
}

function cloneRubikSpecials(source = rubikSpecials) {
    const cloned = {};
    for (const face of Object.keys(source)) cloned[face] = source[face].map(row => row.slice());
    return cloned;
}

function emptyLineCell() {
    return { value: 0, special: null };
}

function normalizeSpecial(special) {
    const POWER_UP_TYPES = ['x2', 'half', 'bomb', 'frozen'];
    return POWER_UP_TYPES.includes(special) ? special : null;
}

function isPowerOnlySpecial(special) {
    const normalized = normalizeSpecial(special);
    return normalized === 'x2' || normalized === 'half' || normalized === 'bomb';
}

function isFrozenSpecial(special) {
    const normalized = normalizeSpecial(special);
    return normalized === 'frozen' || special === 'decaying';
}

function isBombSpecial(special) {
    return normalizeSpecial(special) === 'bomb';
}

function cellHasContent(value = 0, special = null) {
    return (value || 0) > 0 || isPowerOnlySpecial(special) || special === 'decaying';
}

function cloneLineCell(cell) {
    return {
        value: cell && cell.value ? cell.value : 0,
        special: cell && cell.special === 'decaying' ? 'decaying' : normalizeSpecial(cell && cell.special)
    };
}

function isLineCellEmpty(cell) {
    return !cell || (!cell.value && !isPowerOnlySpecial(cell.special) && cell.special !== 'decaying');
}

function isStandalonePowerCell(cell) {
    return !!cell && !cell.value && isPowerOnlySpecial(cell.special);
}

function canPowerMergeWithNumber(powerSpecial, numberValue, targetSpecial = null) {
    const normalized = normalizeSpecial(powerSpecial);
    if (!isPowerOnlySpecial(normalized)) return false;
    if (!(numberValue > 0)) return false;
    if (isFrozenSpecial(targetSpecial)) return false;
    if (normalized === 'half' && numberValue <= 2) return false;
    return true;
}

function canNumberTilesMerge(leftCell, rightCell) {
    if (!leftCell || !rightCell) return false;
    if (!(leftCell.value > 0) || !(rightCell.value > 0)) return false;
    return leftCell.value === rightCell.value;
}

function makeBombResult(baseSpecial = null) {
    return { value: 0, special: null, exploded: true, preserveFrozen: isFrozenSpecial(baseSpecial) };
}

function clearLineAfterBomb(originalLine) {
    return originalLine.map(cell => {
        const current = cloneLineCell(cell);
        if (isFrozenSpecial(current.special) && current.value > 0) return { value: current.value, special: current.special };
        return emptyLineCell();
    });
}

function getPowerOnlyResult(baseValue, powerSpecial, preserveFrozen = false) {
    const normalized = normalizeSpecial(powerSpecial);
    let resultValue = Math.max(2, baseValue || 0);
    if (normalized === 'x2') resultValue *= 2;
    if (normalized === 'half') resultValue = Math.max(2, resultValue / 2);
    return {
        value: Math.max(2, Math.round(resultValue)),
        special: preserveFrozen ? 'frozen' : null
    };
}

function applySpecialMergeResult(baseValue, firstSpecial, secondSpecial) {
    return {
        value: Math.max(2, Math.round(baseValue * 2)),
        special: null
    };
}

function getSpecialBadgeText(special) {
    return POWER_UP_LABELS[normalizeSpecial(special)] || '';
}

function getSpecialTileTheme(special) {
    const normalized = normalizeSpecial(special);
    if (normalized === 'x2') {
        return { bg: '#7FAF9F', text: '#F8FFFC' };
    }
    if (normalized === 'half') {
        return { bg: '#446785', text: '#F5FBFF' };
    }
    if (normalized === 'bomb') {
        return { bg: '#5C4A46', text: '#FFF6F3' };
    }
    return { bg: '#243B4C', text: '#ffffff' };
}

const GridLogic = {
    grid: Array(4).fill().map(() => Array(4).fill().map(() => Array(4).fill(0))),
    init() { this.spawnRandom(); this.spawnRandom(); },
    spawnRandom() {
        let empty = [];
        for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) for (let z = 0; z < 4; z++) if (!cellHasContent(this.grid[x][y][z], gridSpecials[x][y][z])) empty.push({ x, y, z });
        if (empty.length > 0) {
            let cell = empty[Math.floor(Math.random() * empty.length)];
            this.grid[cell.x][cell.y][cell.z] = Math.random() < 0.9 ? 2 : 4;
            gridSpecials[cell.x][cell.y][cell.z] = null;
            return cell;
        }
        return null;
    },
    computeMove(axis, dir) {
        const before = JSON.stringify(this.grid);
        const beforeSpecials = JSON.stringify(gridSpecials);
        const working = JSON.parse(before);
        const workingSpecials = cloneGridSpecials(gridSpecials);
        const staticAxes = ['x', 'y', 'z'].filter(a => a !== axis);
        const slideActions = []; const mergeHighlights = []; let totalScoreGain = 0;

        for (let i = 0; i < 4; i++) {
            for (let j = 0; j < 4; j++) {
                let lineRefs = []; let lineCells = [];
                for (let k = 0; k < 4; k++) {
                    const coords = { [staticAxes[0]]: i, [staticAxes[1]]: j, [axis]: k };
                    lineRefs.push(coords);
                    lineCells.push({
                        value: working[coords.x][coords.y][coords.z],
                        special: workingSpecials[coords.x][coords.y][coords.z]
                    });
                }

                const result = RubikLogic.mergeLineDetailed(lineCells, dir === 1);
                lineRefs.forEach((ref, idx) => {
                    working[ref.x][ref.y][ref.z] = result.line[idx].value;
                    workingSpecials[ref.x][ref.y][ref.z] = result.line[idx].special;
                });

                result.actions.forEach(a => {
                    slideActions.push({ fromRef: lineRefs[a.fromIndex], toRef: lineRefs[a.toIndex], value: a.value, special: a.special, merged: a.merged });
                });
                result.mergedIndices.forEach(idx => mergeHighlights.push(lineRefs[idx]));
                totalScoreGain += result.scoreGain;
            }
        }
        const changed = before !== JSON.stringify(working) || beforeSpecials !== JSON.stringify(workingSpecials);
        return { changed, scoreGain: totalScoreGain, slideActions, mergeHighlights, finalGrid: working, finalSpecials: workingSpecials };
    }
};

function makeEmptyFlatGrid() {
    return Array.from({ length: FLAT_GRID_SIZE }, () => Array(FLAT_GRID_SIZE).fill(0));
}

function cloneFlatGrid(grid = flatGrid) {
    return grid.map(row => row.slice());
}

function flatGridsEqual(a, b) {
    for (let r = 0; r < FLAT_GRID_SIZE; r++) {
        for (let c = 0; c < FLAT_GRID_SIZE; c++) {
            if (a[r][c] !== b[r][c]) return false;
        }
    }
    return true;
}

function getFlatLineCells(dir, index) {
    const cells = [];
    if (dir === 'left') for (let c = 0; c < FLAT_GRID_SIZE; c++) cells.push({ r: index, c });
    if (dir === 'right') for (let c = FLAT_GRID_SIZE - 1; c >= 0; c--) cells.push({ r: index, c });
    if (dir === 'up') for (let r = 0; r < FLAT_GRID_SIZE; r++) cells.push({ r, c: index });
    if (dir === 'down') for (let r = FLAT_GRID_SIZE - 1; r >= 0; r--) cells.push({ r, c: index });
    return cells;
}

function planFlatMove(dir) {
    const nextGrid = makeEmptyFlatGrid();
    const nextSpecials = makeEmptyFlatSpecials();
    const moves = [];
    const mergedTargets = [];
    let gained = 0;

    for (let lineIndex = 0; lineIndex < FLAT_GRID_SIZE; lineIndex++) {
        const cells = getFlatLineCells(dir, lineIndex);
        const lineCells = cells.map(cell => ({ value: flatGrid[cell.r][cell.c], special: flatSpecials[cell.r][cell.c] }));
        const result = RubikLogic.mergeLineDetailed(lineCells, false);

        cells.forEach((cell, idx) => {
            nextGrid[cell.r][cell.c] = result.line[idx].value;
            nextSpecials[cell.r][cell.c] = result.line[idx].special;
        });

        result.actions.forEach(action => {
            moves.push({
                from: { r: cells[action.fromIndex].r, c: cells[action.fromIndex].c },
                to: { r: cells[action.toIndex].r, c: cells[action.toIndex].c },
                special: action.special,
                merged: action.merged
            });
        });
        result.mergedIndices.forEach(idx => mergedTargets.push({ r: cells[idx].r, c: cells[idx].c }));
        gained += result.scoreGain;
    }

    const moved = !flatGridsEqual(flatGrid, nextGrid) || JSON.stringify(flatSpecials) !== JSON.stringify(nextSpecials);
    return { nextGrid, nextSpecials, moves, mergedTargets, gained, moved };
}

function flatCanMove() {
    return FLAT_DIRECTIONS.some((dir) => planFlatMove(dir).moved);
}

const RubikLogic = {
    size: LOGIC_GRID_SIZE,
    boards: Object.fromEntries(FACE_NAMES.map((face) => [face, []])),
    cloneBoards(boards = this.boards) { return JSON.parse(JSON.stringify(boards)); },
    mergeLineDetailed(line, reverse = false) {
        const n = line.length;
        const directed = reverse ? [...line].reverse().map(cloneLineCell) : line.map(cloneLineCell);
        const originalDirected = directed.map(cloneLineCell);
        const board = directed.map(cloneLineCell);
        const actions = [];
        const mergedIndices = [];
        const mergedThisTurn = Array(n).fill(false);
        let scoreGain = 0;
        let bombTriggered = false;

        for (let i = 1; i < n; i++) {
            const current = cloneLineCell(board[i]);
            if (isLineCellEmpty(current) || (current.value > 0 && isFrozenSpecial(current.special))) continue;

            board[i] = emptyLineCell();
            let pos = i;
            let merged = false;

            while (pos > 0) {
                const previous = cloneLineCell(board[pos - 1]);

                if (isLineCellEmpty(previous)) {
                    pos -= 1;
                    continue;
                }

                if (!mergedThisTurn[pos - 1] && isStandalonePowerCell(previous) && canPowerMergeWithNumber(previous.special, current.value, current.special)) {
                    if (isBombSpecial(previous.special)) {
                        board[pos - 1] = makeBombResult(current.special);
                        mergedThisTurn[pos - 1] = true;
                        actions.push({ fromIndex: i, toIndex: pos - 1, value: current.value, special: current.special, merged: true });
                        mergedIndices.push(pos - 1);
                        bombTriggered = true;
                    } else {
                        const resultCell = getPowerOnlyResult(current.value, previous.special, isFrozenSpecial(current.special));
                        board[pos - 1] = resultCell;
                        mergedThisTurn[pos - 1] = true;
                        actions.push({ fromIndex: i, toIndex: pos - 1, value: current.value, special: current.special, merged: true });
                        mergedIndices.push(pos - 1);
                        scoreGain += resultCell.value;
                    }
                    merged = true;
                    break;
                }

                if (!mergedThisTurn[pos - 1] && isStandalonePowerCell(current) && canPowerMergeWithNumber(current.special, previous.value, previous.special)) {
                    if (isBombSpecial(current.special)) {
                        board[pos - 1] = makeBombResult(previous.special);
                        mergedThisTurn[pos - 1] = true;
                        actions.push({ fromIndex: i, toIndex: pos - 1, value: current.value, special: current.special, merged: true });
                        mergedIndices.push(pos - 1);
                        bombTriggered = true;
                    } else {
                        const resultCell = getPowerOnlyResult(previous.value, current.special, isFrozenSpecial(previous.special));
                        board[pos - 1] = resultCell;
                        mergedThisTurn[pos - 1] = true;
                        actions.push({ fromIndex: i, toIndex: pos - 1, value: current.value, special: current.special, merged: true });
                        mergedIndices.push(pos - 1);
                        scoreGain += resultCell.value;
                    }
                    merged = true;
                    break;
                }

                if (!mergedThisTurn[pos - 1] && canNumberTilesMerge(previous, current)) {
                    const mergedCell = applySpecialMergeResult(previous.value, previous.special, current.special);
                    board[pos - 1] = mergedCell;
                    mergedThisTurn[pos - 1] = true;
                    actions.push({ fromIndex: i, toIndex: pos - 1, value: current.value, special: current.special, merged: true });
                    mergedIndices.push(pos - 1);
                    scoreGain += mergedCell.value;
                    merged = true;
                    break;
                }

                break;
            }

            if (bombTriggered) break;

            if (!merged) {
                board[pos] = current;
                if (pos !== i) actions.push({ fromIndex: i, toIndex: pos, value: current.value, special: current.special, merged: false });
            }
        }

        const resolvedBoard = bombTriggered ? clearLineAfterBomb(originalDirected) : board;
        let finalLine = resolvedBoard;
        let finalActions = actions;
        let finalMergedIndices = mergedIndices;
        if (reverse) {
            finalLine = [...resolvedBoard].reverse().map(cloneLineCell);
            finalActions = actions.map((action) => ({ ...action, fromIndex: n - 1 - action.fromIndex, toIndex: n - 1 - action.toIndex }));
            finalMergedIndices = mergedIndices.map((index) => n - 1 - index);
        }
        return { line: finalLine, scoreGain, actions: finalActions, mergedIndices: finalMergedIndices };
    },
    cellToSticker(face, row, col) {
        const size = this.size; const x = col * 2 - (size - 1); const y = row * 2 - (size - 1); const zOff = size - 1;
        if (face === "front") return { pos: { x, y, z: zOff }, n: { x: 0, y: 0, z: 1 } };
        if (face === "back") return { pos: { x: -x, y, z: -zOff }, n: { x: 0, y: 0, z: -1 } };
        if (face === "right") return { pos: { x: zOff, y, z: -x }, n: { x: 1, y: 0, z: 0 } };
        if (face === "left") return { pos: { x: -zOff, y, z: x }, n: { x: -1, y: 0, z: 0 } };
        if (face === "top") return { pos: { x, y: -zOff, z: y }, n: { x: 0, y: -1, z: 0 } };
        if (face === "bottom") return { pos: { x, y: zOff, z: -y }, n: { x: 0, y: 1, z: 0 } }; return null;
    },
    stickerToCell(pos, n) {
        const size = this.size; const x = Math.round(pos.x); const y = Math.round(pos.y); const z = Math.round(pos.z);
        const nx = Math.round(n.x); const ny = Math.round(n.y); const nz = Math.round(n.z);
        const toGridPos = (val) => Math.round((val + size - 1) / 2); const toGridNeg = (val) => Math.round((-val + size - 1) / 2);
        if (nz === 1) return { face: "front", row: toGridPos(y), col: toGridPos(x) };
        if (nz === -1) return { face: "back", row: toGridPos(y), col: toGridNeg(x) };
        if (nx === 1) return { face: "right", row: toGridPos(y), col: toGridNeg(z) };
        if (nx === -1) return { face: "left", row: toGridPos(y), col: toGridPos(z) };
        if (ny === -1) return { face: "top", row: toGridPos(z), col: toGridPos(x) };
        if (ny === 1) return { face: "bottom", row: toGridNeg(z), col: toGridPos(x) }; return null;
    },
    rotateVector(v, axis, angle) {
        const rad = (angle * Math.PI) / 180; const c = Math.round(Math.cos(rad)); const s = Math.round(Math.sin(rad));
        if (axis === "x") return { x: v.x, y: v.y * c - v.z * s, z: v.y * s + v.z * c };
        if (axis === "y") return { x: v.x * c + v.z * s, y: v.y, z: v.z * c - v.x * s };
        if (axis === "z") return { x: v.x * c - v.y * s, y: v.x * s + v.y * c, z: v.z }; return { ...v };
    },
    getOccupiedGridCoords() {
        const occupied = new Set();
        for (const f of Object.keys(this.boards)) {
            for (let r = 0; r < this.size; r++) {
                for (let c = 0; c < this.size; c++) {
                    const value = this.boards[f][r][c];
                    const special = rubikSpecials[f][r][c];
                    if (cellHasContent(value, special)) {
                        const s = this.cellToSticker(f, r, c);
                        const lx = Math.round((s.pos.x + 3) / 2);
                        const ly = Math.round((-s.pos.y + 3) / 2);
                        const lz = Math.round((s.pos.z + 3) / 2);
                        occupied.add(`${lx},${ly},${lz}`);
                    }
                }
            }
        }
        return occupied;
    },
    spawnRandom() {
        const occupied = this.getOccupiedGridCoords();
        const empty = [];
        for (const face of Object.keys(this.boards)) {
            for (let r = 0; r < this.size; r++) {
                for (let c = 0; c < this.size; c++) {
                    if (!cellHasContent(this.boards[face][r][c], rubikSpecials[face][r][c])) {
                        const s = this.cellToSticker(face, r, c);
                        const lx = Math.round((s.pos.x + 3) / 2);
                        const ly = Math.round((-s.pos.y + 3) / 2);
                        const lz = Math.round((s.pos.z + 3) / 2);
                        if (!occupied.has(`${lx},${ly},${lz}`)) empty.push({ face, r, c });
                    }
                }
            }
        }
        if (empty.length === 0) return false;
        const chosen = empty[Math.floor(Math.random() * empty.length)];
        this.boards[chosen.face][chosen.r][chosen.c] = Math.random() < 0.9 ? 2 : 4;
        rubikSpecials[chosen.face][chosen.r][chosen.c] = null;
        return true;
    },
    spawnOnFace(face) {
        const occupied = this.getOccupiedGridCoords();
        const empty = [];

        for (let r = 0; r < this.size; r++) {
            for (let c = 0; c < this.size; c++) {
                if (!cellHasContent(this.boards[face][r][c], rubikSpecials[face][r][c])) {
                    const s = this.cellToSticker(face, r, c);
                    const lx = Math.round((s.pos.x + 3) / 2);
                    const ly = Math.round((-s.pos.y + 3) / 2);
                    const lz = Math.round((s.pos.z + 3) / 2);
                    if (!occupied.has(`${lx},${ly},${lz}`)) empty.push({ r, c });
                }
            }
        }

        if (empty.length === 0) return this.spawnRandom();

        const chosen = empty[Math.floor(Math.random() * empty.length)];
        this.boards[face][chosen.r][chosen.c] = Math.random() < 0.9 ? 2 : 4;
        rubikSpecials[face][chosen.r][chosen.c] = null;
        return true;
    },
    
    getFaceBasis(face) {
        if (face === "front") return { u: { x: 1, y: 0, z: 0 }, v: { x: 0, y: 1, z: 0 } };
        if (face === "back") return { u: { x: -1, y: 0, z: 0 }, v: { x: 0, y: 1, z: 0 } };
        if (face === "right") return { u: { x: 0, y: 0, z: -1 }, v: { x: 0, y: 1, z: 0 } };
        if (face === "left") return { u: { x: 0, y: 0, z: 1 }, v: { x: 0, y: 1, z: 0 } };
        if (face === "top") return { u: { x: 1, y: 0, z: 0 }, v: { x: 0, y: 0, z: 1 } };
        if (face === "bottom") return { u: { x: 1, y: 0, z: 0 }, v: { x: 0, y: 0, z: -1 } }; return null;
    },
    dot(a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; },
    cross(a, b) { return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x }; },
    axisUnit(axis) {
        if (axis === "x") return { x: 1, y: 0, z: 0 };
        if (axis === "y") return { x: 0, y: 1, z: 0 }; return { x: 0, y: 0, z: 1 };
    },
    getSliceFaceLines(axis, layer) {
        const lines = [];
        for (const face of Object.keys(this.boards)) {
            const refs = [];
            for (let r = 0; r < this.size; r++) for (let c = 0; c < this.size; c++) {
                const sticker = this.cellToSticker(face, r, c);
                if (Math.round(sticker.pos[axis]) === Math.round(layer)) refs.push({ face, r, c });
            }
            if (refs.length !== this.size) continue;
            const sameRow = refs.every((ref) => ref.r === refs[0].r);
            const sameCol = refs.every((ref) => ref.c === refs[0].c);
            if (!sameRow && !sameCol) continue;
            if (sameRow) refs.sort((a, b) => a.c - b.c); else refs.sort((a, b) => a.r - b.r);
            lines.push({ face, refs: refs.map(ref => ({ face: ref.face, row: ref.r, col: ref.c })), sameRow });
        }
        return lines;
    },
    shouldReverseLine(face, refs, sameRow, axis, angle) {
        const basis = this.getFaceBasis(face);
        const localDir = sameRow ? basis.u : basis.v;
        const sample = refs[Math.floor(refs.length / 2)];
        const { pos } = this.cellToSticker(face, sample.row, sample.col);
        const axisVec = this.axisUnit(axis);
        const turnSign = Math.sign(angle) || 1;
        const velocity = this.cross(axisVec, pos);
        const movement = { x: velocity.x * turnSign, y: velocity.y * turnSign, z: velocity.z * turnSign };
        return this.dot(movement, localDir) > 0;
    },
    rotateBoards(boards, axis, layer, angle) {
        const nextBoards = {};
        for (const face of Object.keys(boards)) nextBoards[face] = Array.from({ length: this.size }, () => Array(this.size).fill(0));
        for (const face of Object.keys(boards)) {
            for (let r = 0; r < this.size; r++) {
                for (let c = 0; c < this.size; c++) {
                    const value = boards[face][r][c];
                    let { pos, n } = this.cellToSticker(face, r, c);
                    if (Math.round(pos[axis]) === Math.round(layer)) {
                        pos = this.rotateVector(pos, axis, angle); n = this.rotateVector(n, axis, angle);
                    }
                    const dest = this.stickerToCell(pos, n);
                    if (dest) nextBoards[dest.face][dest.row][dest.col] = value;
                }
            }
        }
        return nextBoards;
    },
    statesEqual(boardsA, specialsA, boardsB, specialsB) {
        return JSON.stringify(boardsA) === JSON.stringify(boardsB) && JSON.stringify(specialsA) === JSON.stringify(specialsB);
    },
    sliceHasAnyContent(axis, layer, boards = this.boards, specials = rubikSpecials) {
        for (const face of Object.keys(boards)) {
            for (let r = 0; r < this.size; r++) {
                for (let c = 0; c < this.size; c++) {
                    const sticker = this.cellToSticker(face, r, c);
                    if (Math.round(sticker.pos[axis]) !== Math.round(layer)) continue;
                    if (cellHasContent(boards[face][r][c], specials[face][r][c])) return true;
                }
            }
        }
        return false;
    },
    computeMovePlan({ currentFacingFace, axis, layer, angle }) {
        const before = this.cloneBoards(); const working = this.cloneBoards();
        const beforeSpecials = cloneRubikSpecials(rubikSpecials); const workingSpecials = cloneRubikSpecials(rubikSpecials);
        const slideActions = []; const mergeHighlights = []; let totalScoreGain = 0;
        const faceLines = this.getSliceFaceLines(axis, layer);

        for (const lineInfo of faceLines) {
            const values = lineInfo.refs.map((ref) => ({ value: working[ref.face][ref.row][ref.col], special: workingSpecials[ref.face][ref.row][ref.col] }));
            const reverse = this.shouldReverseLine(lineInfo.face, lineInfo.refs, lineInfo.sameRow, axis, angle);
            const result = this.mergeLineDetailed(values, reverse);
            lineInfo.refs.forEach((ref, i) => {
                working[ref.face][ref.row][ref.col] = result.line[i].value;
                workingSpecials[ref.face][ref.row][ref.col] = result.line[i].special;
            });

            for (const action of result.actions) {
                const fromRef = lineInfo.refs[action.fromIndex]; const toRef = lineInfo.refs[action.toIndex];
                if (!fromRef || !toRef || !cellHasContent(action.value, action.special)) continue;
                if (fromRef.row !== toRef.row || fromRef.col !== toRef.col || action.merged) {
                    slideActions.push({ face: lineInfo.face, fromRef, toRef, value: action.value, special: action.special, merged: action.merged });
                }
            }
            for (const mergedIndex of result.mergedIndices) {
                const srcRef = lineInfo.refs[mergedIndex];
                let { pos, n } = this.cellToSticker(srcRef.face, srcRef.row, srcRef.col);
                pos = this.rotateVector(pos, axis, angle); n = this.rotateVector(n, axis, angle);
                const dest = this.stickerToCell(pos, n);
                if (dest) mergeHighlights.push(dest);
            }
            totalScoreGain += result.scoreGain;
        }
        const finalBoards = this.rotateBoards(working, axis, layer, angle);
        const finalSpecials = this.rotateBoards(workingSpecials, axis, layer, angle);
        const changed = !this.statesEqual(before, beforeSpecials, finalBoards, finalSpecials);
        const layerHasAnyContent = this.sliceHasAnyContent(axis, layer, before, beforeSpecials);
        return {
            changed,
            layerHasAnyContent,
            scoreGain: changed ? totalScoreGain : 0,
            slideActions: changed ? slideActions : [],
            mergeHighlights: changed ? mergeHighlights : [],
            finalBoards,
            finalSpecials
        };
    }
};