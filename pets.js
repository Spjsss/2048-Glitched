/* * Copyright (c) 2026 [Sui Bian Fang]. 
 * This project is proprietary. No commercial or non-commercial 
 * use is permitted without a specific license agreement.
 */
const PET_SPAWN_INTERVAL = 10000;
const PET_SHOOT_INTERVAL = 1800;
const PET_STAY_DURATION = 8000;
const PET_MOVE_SPEED = 0.005; 
const PROJECTILE_SPEED = 0.015;

let _petActive = null;
let _petSpawnTimer = null;
let _petSprite = null;
let _projectiles = [];
let _lastPetBehavior = 'shooting';

const _FLAT_PET_SCALE = FLAT_CELL_SIZE * 0.9;
const _PROJECTILE_SCALE = FLAT_CELL_SIZE * 0.85;

const _PET_DEFS = [
    { bg: '#7FAF9F', ring: '#DCEFE8', sprite: SPRITE_1 },
    { bg: '#E8C84A', ring: '#FFF5BB', sprite: SPRITE_2 },
    { bg: '#7AA8C6', ring: '#E3F0F8', sprite: SPRITE_3 },
    { bg: '#9B59B6', ring: '#E8D5F5', sprite: SPRITE_4 },
];

function _makePetTexture(index) {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const def = _PET_DEFS[index] || _PET_DEFS[0];
    const cx = size / 2, cy = size / 2;
    
    const img = new Image();
    img.src = def.sprite;
    
    const texture = new THREE.CanvasTexture(canvas);
    img.onload = () => {
        const imgSize = size;
        ctx.drawImage(img, cx - imgSize / 2, cy - imgSize / 2, imgSize, imgSize);
        texture.needsUpdate = true;
    };
    
    return texture;
}

function _makeProjectileTexture(type) {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const cx = size / 2, cy = size / 2;

    const isX2 = type === 'x2';
    const color = isX2 ? '#F08976' : '#8FB9AB';
    const label = isX2 ? 'X2' : '÷2';

    // outer glow
    const glow = ctx.createRadialGradient(cx, cy, size * 0.08, cx, cy, size * 0.5);
    glow.addColorStop(0, 'rgba(255,255,255,0.95)');
    glow.addColorStop(0.25, color);
    glow.addColorStop(0.65, color + 'CC');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, size, size);

    // solid core
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.26, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();

    // thick white ring
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.26, 0, Math.PI * 2);
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();

    // darker inner disk for contrast
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.18, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fill();

    // big text with strong outline
    ctx.font = `900 ${Math.round(size * 0.26)}px Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 12;
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.strokeText(label, cx, cy + 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(label, cx, cy + 2);

    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    return texture;
}

function _spawnPet() {
    if (!petsUnlocked()) {
        _petSpawnTimer = setTimeout(_spawnPet, PET_SPAWN_INTERVAL);
        return;
    }

    if (_petActive || window.activeGameMode !== 'flat2d') {
        _petSpawnTimer = setTimeout(_spawnPet, PET_SPAWN_INTERVAL);
        return;
    }

    playPetSpawnAudio();

    const behavior = _lastPetBehavior === 'shooting' ? 'wandering' : 'shooting';
    _lastPetBehavior = behavior;

    const index = Math.floor(Math.random() * _PET_DEFS.length);
    const tex = _makePetTexture(index);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
    _petSprite = new THREE.Sprite(mat);
    _petSprite.scale.set(_FLAT_PET_SCALE, _FLAT_PET_SCALE, 1);
    scene.add(_petSprite);

    if (behavior === 'shooting') {
        const side = Math.random() < 0.5 ? 'left' : 'right';
        const cornerX = side === 'left' ? -flatBoardSize / 2 : flatBoardSize / 2;
        const cornerY = -flatBoardSize / 2;
        const startX = side === 'left' ? cornerX - 5 : cornerX + 5;
        const startY = cornerY - 2;

        _petSprite.position.set(startX, startY, 0.5);
        _petActive = {
            type: 'shooting',
            state: 'sliding_in',
            side,
            targetPos: new THREE.Vector3(cornerX, cornerY, 0.5),
            exitPos: new THREE.Vector3(startX, startY, 0.5),
            shootTimer: 0,
            stayTimer: 0
        };
    } else {
        const r = Math.floor(Math.random() * FLAT_GRID_SIZE);
        const c = Math.floor(Math.random() * FLAT_GRID_SIZE);
        const startPos = getFlatCellPosition(r, c);
        const startX = Math.random() < 0.5 ? -flatBoardSize : flatBoardSize;
        const startY = Math.random() < 0.5 ? -flatBoardSize : flatBoardSize;

        _petSprite.position.set(startX, startY, 0.5);
        _petActive = {
            type: 'wandering',
            state: 'sliding_in',
            gridPos: { r, c },
            dir: { dr: Math.random() < 0.5 ? 1 : -1, dc: Math.random() < 0.5 ? 1 : -1 },
            targetPos: new THREE.Vector3(startPos.x, startPos.y, 0.5),
            decayProgress: 0
        };
    }
}

function petsUnlocked() {
    if (typeof getCurrentHighestTile === 'function') {
        return getCurrentHighestTile() >= 32;
    }
    if (typeof powerUpsUnlocked !== 'undefined') {
        return !!powerUpsUnlocked;
    }
    return false;
}

function _shootProjectile() {
    if (!_petSprite) return;
    
    const occupied = [];
    for (let r = 0; r < FLAT_GRID_SIZE; r++) {
        for (let c = 0; c < FLAT_GRID_SIZE; c++) {
            if (flatGrid[r][c] > 0) occupied.push({ r, c });
        }
    }
    if (occupied.length === 0) return;

    const target = occupied[Math.floor(Math.random() * occupied.length)];
    const targetPos = getFlatCellPosition(target.r, target.c);
    const type = Math.random() < 0.7 ? 'x2' : 'div2';

    const tex = _makeProjectileTexture(type === 'x2' ? 'x2' : 'div2');
    const mat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        opacity: 1,
        blending: THREE.NormalBlending,
        depthWrite: false
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(_PROJECTILE_SCALE, _PROJECTILE_SCALE, 1);
    sprite.position.copy(_petSprite.position);
    scene.add(sprite);

    _projectiles.push({
        sprite,
        target,
        targetPos: new THREE.Vector3(targetPos.x, targetPos.y, 0.5),
        type: type === 'x2' ? 'x2' : 'div2'
    });

    if (typeof playFlickAudio === 'function') playFlickAudio();
}

function _updatePets(now) {
    if (!_petActive) return;

    if (window.activeGameMode !== 'flat2d') {
        _despawnPetImmediate();
        return;
    }

    if (_petActive.type === 'shooting') {
        if (_petActive.state === 'sliding_in') {
            _petSprite.position.lerp(_petActive.targetPos, 0.05);
            if (_petSprite.position.distanceTo(_petActive.targetPos) < 0.05) {
                _petActive.state = 'shooting';
                _petActive.stayTimer = now + PET_STAY_DURATION;
                _petActive.shootTimer = now + PET_SHOOT_INTERVAL;
            }
        } else if (_petActive.state === 'shooting') {
            if (now > _petActive.shootTimer) {
                _shootProjectile();
                _petActive.shootTimer = now + PET_SHOOT_INTERVAL;
            }
            if (now > _petActive.stayTimer) {
                _petActive.state = 'sliding_out';
            }
        } else if (_petActive.state === 'sliding_out') {
            _petSprite.position.lerp(_petActive.exitPos, 0.05);
            if (_petSprite.position.distanceTo(_petActive.exitPos) < 0.05) {
                _despawnPetImmediate();
            }
        }
    } else if (_petActive.type === 'wandering') {
        if (_petActive.state === 'sliding_in') {
            _petSprite.position.lerp(_petActive.targetPos, 0.05);
            if (_petSprite.position.distanceTo(_petActive.targetPos) < 0.05) {
                _petActive.state = 'moving';
            }
        } else if (_petActive.state === 'moving') {
            _petSprite.position.lerp(_petActive.targetPos, 0.08);
            if (_petSprite.position.distanceTo(_petActive.targetPos) < 0.02) {
                const r = _petActive.gridPos.r;
                const c = _petActive.gridPos.c;
                if (flatGrid[r][c] > 0 && Math.random() < 0.25) {
                    _petActive.state = 'consuming';
                    flatSpecials[r][c] = 'decaying';
                    _petActive.decayProgress = 0;
                } else {
                    let nr = r + _petActive.dir.dr;
                    let nc = c + _petActive.dir.dc;
                    if (nr < 0 || nr >= FLAT_GRID_SIZE) { _petActive.dir.dr *= -1; nr = r + _petActive.dir.dr; }
                    if (nc < 0 || nc >= FLAT_GRID_SIZE) { _petActive.dir.dc *= -1; nc = c + _petActive.dir.dc; }
                    _petActive.gridPos.r = nr;
                    _petActive.gridPos.c = nc;
                    const nextPos = getFlatCellPosition(nr, nc);
                    _petActive.targetPos.set(nextPos.x, nextPos.y, 0.5);
                }
            }
        } else if (_petActive.state === 'consuming') {
            _petActive.decayProgress += 0.008;
            const tile = flatTiles[_petActive.gridPos.r][_petActive.gridPos.c];
            if (tile) {
                const s = Math.max(0.01, 1 - _petActive.decayProgress);
                tile.scale.set(s, s, s);
                _petSprite.scale.set(_FLAT_PET_SCALE * s, _FLAT_PET_SCALE * s, 1);
            }
            if (_petActive.decayProgress >= 1) {
                flatGrid[_petActive.gridPos.r][_petActive.gridPos.c] = 0;
                flatSpecials[_petActive.gridPos.r][_petActive.gridPos.c] = null;
                _despawnPetImmediate();
                rebuildFlatTiles();
            }
        }
    }

    for (let i = _projectiles.length - 1; i >= 0; i--) {
        const p = _projectiles[i];
        p.sprite.position.lerp(p.targetPos, 0.1);
        if (p.sprite.position.distanceTo(p.targetPos) < 0.1) {
            _applyProjectileHit(p);
            scene.remove(p.sprite);
            if (p.sprite.material.map) p.sprite.material.map.dispose();
            p.sprite.material.dispose();
            _projectiles.splice(i, 1);
        }
    }
}

function _applyProjectileHit(p) {
    const r = p.target.r;
    const c = p.target.c;
    const val = flatGrid[r][c];
    if (val <= 0) return;

    let newVal = p.type === 'x2' ? val * 2 : Math.max(2, Math.floor(val / 2));
    flatGrid[r][c] = newVal;
    
    rebuildFlatTiles();
    const tile = flatTiles[r][c];
    if (tile) {
        pulseFlatTile(tile, animationToken, 1.5, 300);
    }
    updateGlobalScore();
    if (typeof playBombAudio === 'function') playBombAudio();
}

function _despawnPetImmediate() {
    if (_petSprite) {
        scene.remove(_petSprite);
        if (_petSprite.material.map) _petSprite.material.map.dispose();
        _petSprite.material.dispose();
        _petSprite = null;
    }
    _petActive = null;
    if (_petSpawnTimer) clearTimeout(_petSpawnTimer);
    _petSpawnTimer = setTimeout(_spawnPet, PET_SPAWN_INTERVAL);
}

function _clearProjectiles() {
    _projectiles.forEach(p => {
        scene.remove(p.sprite);
        if (p.sprite.material.map) p.sprite.material.map.dispose();
        p.sprite.material.dispose();
    });
    _projectiles = [];
}

function isPetEatingTile() {
    return !!_petActive
        && window.activeGameMode === 'flat2d'
        && _petActive.type === 'wandering'
        && _petActive.state === 'consuming';
}

function initPets() {
    stopPets();
    if (!petsUnlocked()) return;
    _petSpawnTimer = setTimeout(_spawnPet, PET_SPAWN_INTERVAL);
}

function stopPets() {
    if (_petSpawnTimer) clearTimeout(_petSpawnTimer);
    _despawnPetImmediate();
    _clearProjectiles();
}
