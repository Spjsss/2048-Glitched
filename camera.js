/* * Copyright (c) 2026 [Sui Bian Fang]. 
 * This project is proprietary. No commercial or non-commercial 
 * use is permitted without a specific license agreement.
 */

let isCameraAnimating = false;


function rotateWholeCube(direction) {
    if (isCameraAnimating) return;
    if (window.activeGameMode === 'grid') {
        const nextFace = (RUBIK_FACE_NAV[currentGridFace] || RUBIK_FACE_NAV.front)[direction];
        if (nextFace) currentGridFace = nextFace;
    }
    const center = new THREE.Vector3(0, 0, 0); const radius = camera.position.distanceTo(center);
    const currentSpherical = new THREE.Spherical().setFromVector3(camera.position);
    
    let targetTheta = Math.round((currentSpherical.theta - Math.PI/4) / (Math.PI / 2)) * (Math.PI / 2) + Math.PI/4;
    let targetPhi = Math.round((currentSpherical.phi - Math.PI/4) / (Math.PI / 2)) * (Math.PI / 2) + Math.PI/4;

    if (direction === 'left') targetTheta -= Math.PI / 2;
    if (direction === 'right') targetTheta += Math.PI / 2;
    if (direction === 'up') targetPhi -= Math.PI / 2;
    if (direction === 'down') targetPhi += Math.PI / 2;
    
    // Clamp phi so we can only look down from a top corner, or up from a bottom corner
    targetPhi = Math.max(Math.PI/4, Math.min(Math.PI * 3/4, targetPhi));

    const targetPos = new THREE.Vector3().setFromSpherical(new THREE.Spherical(radius, targetPhi, targetTheta));
    const startPos = camera.position.clone();
    
    isCameraAnimating = true; controls.enabled = false;
    const duration = 300; const start = performance.now();

    function animFrame(now) {
        const t = Math.min((now - start) / duration, 1); const g = 1 - Math.pow(1 - t, 3);
        camera.position.copy(startPos).lerp(targetPos, g); camera.position.setLength(radius); camera.lookAt(center);
        if (t < 1) requestAnimationFrame(animFrame);
        else {
        camera.position.copy(targetPos); camera.lookAt(center); controls.update();
        controls.enabled = true; isCameraAnimating = false;
        }
    }
    requestAnimationFrame(animFrame);
}

const RUBIK_FACE_NAV = {
    front:  { left: 'left',  right: 'right', up: 'top',    down: 'bottom' },
    back:   { left: 'right', right: 'left',  up: 'top',    down: 'bottom' },
    left:   { left: 'back',  right: 'front', up: 'top',    down: 'bottom' },
    right:  { left: 'front', right: 'back',  up: 'top',    down: 'bottom' },
    top:    { left: 'left',  right: 'right', up: 'back',   down: 'front' },
    bottom: { left: 'left',  right: 'right', up: 'front',  down: 'back' }
};

function getDominantCubeFace() {
    const camPos = camera.position.clone().normalize();
    const abs = { x: Math.abs(camPos.x), y: Math.abs(camPos.y), z: Math.abs(camPos.z) };
    if (abs.x >= abs.y && abs.x >= abs.z) return camPos.x >= 0 ? 'right' : 'left';
    if (abs.y >= abs.x && abs.y >= abs.z) return camPos.y >= 0 ? 'top' : 'bottom';
    return camPos.z >= 0 ? 'front' : 'back';
}

function getRubikFaceCameraTarget(face, radius) {
    switch (face) {
        case 'front': return { pos: new THREE.Vector3(0, 0, radius), up: new THREE.Vector3(0, 1, 0) };
        case 'back': return { pos: new THREE.Vector3(0, 0, -radius), up: new THREE.Vector3(0, 1, 0) };
        case 'left': return { pos: new THREE.Vector3(-radius, 0, 0), up: new THREE.Vector3(0, 1, 0) };
        case 'right': return { pos: new THREE.Vector3(radius, 0, 0), up: new THREE.Vector3(0, 1, 0) };
        case 'top': return { pos: new THREE.Vector3(0, radius, 0), up: new THREE.Vector3(0, 0, -1) };
        case 'bottom': return { pos: new THREE.Vector3(0, -radius, 0), up: new THREE.Vector3(0, 0, 1) };
        default: return { pos: new THREE.Vector3(0, 0, radius), up: new THREE.Vector3(0, 1, 0) };
    }
}

function animateCameraToFace(face) {
    if (isCameraAnimating) return;
    const center = new THREE.Vector3(0, 0, 0);
    const radius = camera.position.distanceTo(center);
    const startPos = camera.position.clone();
    const startUp = camera.up.clone();
    const target = getRubikFaceCameraTarget(face, radius);

    isCameraAnimating = true;
    controls.enabled = false;
    const duration = 300;
    const start = performance.now();

    function animFrame(now) {
        const t = Math.min((now - start) / duration, 1);
        const g = 1 - Math.pow(1 - t, 3);
        camera.position.copy(startPos).lerp(target.pos, g);
        camera.up.copy(startUp).lerp(target.up, g).normalize();
        camera.lookAt(center);
        controls.target.copy(center);
        if (t < 1) requestAnimationFrame(animFrame);
        else {
            camera.position.copy(target.pos);
            camera.up.copy(target.up).normalize();
            camera.lookAt(center);
            controls.target.copy(center);
            controls.update();
            controls.enabled = true;
            isCameraAnimating = false;
            updateViewName();
        }
    }

    requestAnimationFrame(animFrame);
}

function rotateRubikFaceView(direction) {
    const currentFace = getDominantCubeFace();
    const targetFace = (RUBIK_FACE_NAV[currentFace] || RUBIK_FACE_NAV.front)[direction] || currentFace;
    animateCameraToFace(targetFace);
}

function updateViewName() {
    if (window.activeGameMode === 'flat2d') { document.getElementById('view-name').innerText = 'Front'; return; }
    if (window.activeGameMode === 'rubiks') {
        const face = getDominantCubeFace();
        document.getElementById('view-name').innerText = face.charAt(0).toUpperCase() + face.slice(1);
        return;
    }
    const face = resolveCurrentGridFace();
    document.getElementById('view-name').innerText = face.charAt(0).toUpperCase() + face.slice(1);
}

function projectToScreenY(vec3) {
const projected = vec3.clone().project(camera);
return (1 - projected.y) * 0.5 * window.innerHeight;
}

function getVisibleBoardScreenBounds() {
const points = [];
if (window.activeGameMode === 'flat2d') {
    const half = flatBoardSize / 2;
    const z = 0;
    [
        [-half, -half, z], [ half, -half, z],
        [-half,  half, z], [ half,  half, z]
    ].forEach(([x, y, zz]) => points.push(new THREE.Vector3(x, y, zz)));
} else {
    const half = BOUNDING_SIZE / 2 + 0.12;
    [-half, half].forEach((x) => {
        [-half, half].forEach((y) => {
            [-half, half].forEach((z) => {
                points.push(new THREE.Vector3(x, y, z));
            });
        });
    });
}
const ys = points.map(projectToScreenY);
return {
    top: Math.min(...ys),
    bottom: Math.max(...ys),
    height: Math.max(...ys) - Math.min(...ys)
};
}

function getWorldPerPixel() {
const target = new THREE.Vector3(0, pageLayoutTargetY, 0);
const dist = camera.position.distanceTo(target);
const visibleHeight = 2 * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
return visibleHeight / Math.max(window.innerHeight, 1);
}

function getBoardScreenBoundsForPose(mode, camPos, targetY = 0) {
const tempCamera = camera.clone();
tempCamera.position.copy(camPos);
tempCamera.up.copy(camera.up);
tempCamera.lookAt(new THREE.Vector3(0, targetY, 0));
tempCamera.updateMatrixWorld();
tempCamera.updateProjectionMatrix();

const points = [];
if (mode === 'flat2d') {
    const half = flatBoardSize / 2;
    const z = 0;
    [
        [-half, -half, z], [ half, -half, z],
        [-half,  half, z], [ half,  half, z]
    ].forEach(([x, y, zz]) => points.push(new THREE.Vector3(x, y, zz)));
} else {
    const half = BOUNDING_SIZE / 2 + 0.12;
    [-half, half].forEach((x) => {
        [-half, half].forEach((y) => {
            [-half, half].forEach((z) => {
                points.push(new THREE.Vector3(x, y, z));
            });
        });
    });
}

const ys = points.map((point) => {
    const projected = point.clone().project(tempCamera);
    return (1 - projected.y) * 0.5 * window.innerHeight;
});

return {
    top: Math.min(...ys),
    bottom: Math.max(...ys),
    height: Math.max(...ys) - Math.min(...ys)
};
}

function getHeaderGapForMode(mode = window.activeGameMode) {
const isCompact = window.innerWidth <= 560;
if (mode === 'flat2d') return isCompact ? 28 : 40;
return isCompact ? 8 : 10;
}

function positionHeaderForBounds(bounds) {
const header = document.getElementById('top-controls');
if (!header || !bounds) return;
const gap = getHeaderGapForMode();
const headerH = header.offsetHeight || 96;
const refinedTop = Math.max(16, (window.innerHeight - (headerH + gap + bounds.height)) / 2);
header.style.top = `${refinedTop}px`;
header.style.transform = 'translateX(-50%)';
}

function positionHeaderForCurrentBoard() {
positionHeaderForBounds(getVisibleBoardScreenBounds());
}

function applyCenteredPageLayout() {
const header = document.getElementById('top-controls');
if (!header) return;

const gap = getHeaderGapForMode();
const bounds = getVisibleBoardScreenBounds();
const headerH = header.offsetHeight || 96;
const totalH = headerH + gap + bounds.height;
const desiredTop = Math.max(16, (window.innerHeight - totalH) / 2);
const desiredBoardTop = desiredTop + headerH + gap;
const deltaPx = desiredBoardTop - bounds.top;

pageLayoutTargetY += deltaPx * getWorldPerPixel();

if (window.activeGameMode === 'flat2d') {
    lockFlatCamera();
} else {
    controls.target.y = pageLayoutTargetY;
    camera.lookAt(controls.target);
}

positionHeaderForCurrentBoard();
}

function animate() {
    requestAnimationFrame(animate);
    const now = performance.now();
    updateRandomCameraDifficulty(now);
    if (window.activeGameMode === 'flat2d') lockFlatCamera();
    else if (!suspendOrbitUpdates && !window.isTransitioning && !isCameraAnimating) controls.update();
    applyCameraDifficulty(now);
    updateViewName(); 

    // PET & PROJECTILE UPDATE
    if (typeof _updatePets === 'function') _updatePets(now);

    for (let r = 0; r < FLAT_GRID_SIZE; r++) {
        for (let c = 0; c < FLAT_GRID_SIZE; c++) {
            const tile = flatTiles[r][c];
            if (!tile) continue;
            const data = tile.userData;
            if (!data || !data.pulseDuration || data.pulseToken !== animationToken) continue;
            const t = Math.min((performance.now() - data.pulseStart) / data.pulseDuration, 1);
            const pulse = t < 0.5 ? 1 + (data.pulsePeak - 1) * (t / 0.5) : data.pulsePeak - (data.pulsePeak - 1) * ((t - 0.5) / 0.5);
            tile.scale.set(pulse, pulse, 1);
            if (t >= 1) {
                tile.scale.set(1, 1, 1);
                data.pulseDuration = 0;
            }
        }
    }

    cells.forEach(c => { 
        if (c.gridFaces.userData.isPopping) {
            c.gridFaces.scale.lerp(new THREE.Vector3(1, 1, 1), 0.15);
            c.rubikFaces.scale.lerp(new THREE.Vector3(1, 1, 1), 0.15);
            c.fill.scale.lerp(new THREE.Vector3(1, 1, 1), 0.15);
            if(Math.abs(c.gridFaces.scale.x - 1.0) < 0.01) {
                c.gridFaces.scale.set(1,1,1); c.rubikFaces.scale.set(1,1,1); c.fill.scale.set(1,1,1); 
                c.gridFaces.userData.isPopping = false;
            }
        }
    });

    renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

// START
window.globalScore = 0;
GridLogic.grid = Array(4).fill().map(() => Array(4).fill().map(() => Array(4).fill(0)));
gridSpecials = makeEmptyGridSpecials();
for (const face of Object.keys(RubikLogic.boards)) {
    RubikLogic.boards[face] = Array.from({ length: 4 }, () => Array(4).fill(0));
}
rubikSpecials = makeEmptyRubikSpecials();
flatSpecials = makeEmptyFlatSpecials();
initFlatMode();
updateCellPositions();
lockFlatCamera();
syncVisuals();
updateGlobalScore();
updateModeUI();
animate();
initPets();