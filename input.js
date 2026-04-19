/* * Copyright (c) 2026 [Sui Bian Fang]. 
 * This project is proprietary. No commercial or non-commercial 
 * use is permitted without a specific license agreement.
 */

function rotateActiveView(direction) {
    if (window.activeGameMode === 'rubiks') rotateRubikFaceView(direction);
    else rotateWholeCube(direction);
}

document.querySelectorAll(".rotate-btn").forEach((btn) => {
    btn.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        if (window.isTransitioning) return;
        rotateActiveView(btn.dataset.rotate);
    });
});


let currentGridFace = 'front';

const GRID_FACE_MOVE_MAP = {
    front:  { left: { axis: 'x', dir: -1 }, right: { axis: 'x', dir:  1 }, up: { axis: 'y', dir:  1 }, down: { axis: 'y', dir: -1 }, inward: { axis: 'z', dir: -1 }, outward: { axis: 'z', dir:  1 } },
    back:   { left: { axis: 'x', dir:  1 }, right: { axis: 'x', dir: -1 }, up: { axis: 'y', dir:  1 }, down: { axis: 'y', dir: -1 }, inward: { axis: 'z', dir:  1 }, outward: { axis: 'z', dir: -1 } },
    right:  { left: { axis: 'z', dir:  1 }, right: { axis: 'z', dir: -1 }, up: { axis: 'y', dir:  1 }, down: { axis: 'y', dir: -1 }, inward: { axis: 'x', dir: -1 }, outward: { axis: 'x', dir:  1 } },
    left:   { left: { axis: 'z', dir: -1 }, right: { axis: 'z', dir:  1 }, up: { axis: 'y', dir:  1 }, down: { axis: 'y', dir: -1 }, inward: { axis: 'x', dir:  1 }, outward: { axis: 'x', dir: -1 } },
    top:    { left: { axis: 'x', dir: -1 }, right: { axis: 'x', dir:  1 }, up: { axis: 'z', dir: -1 }, down: { axis: 'z', dir:  1 }, inward: { axis: 'y', dir: -1 }, outward: { axis: 'y', dir:  1 } },
    bottom: { left: { axis: 'x', dir: -1 }, right: { axis: 'x', dir:  1 }, up: { axis: 'z', dir:  1 }, down: { axis: 'z', dir: -1 }, inward: { axis: 'y', dir:  1 }, outward: { axis: 'y', dir: -1 } }
};

function getPreferredGridFaceFromCamera(preferred = currentGridFace) {
    const camPos = camera.position.clone().normalize();
    const candidates = [
        { face: camPos.z >= 0 ? 'front' : 'back', score: Math.abs(camPos.z) },
        { face: camPos.x >= 0 ? 'right' : 'left', score: Math.abs(camPos.x) },
        { face: camPos.y >= 0 ? 'top' : 'bottom', score: Math.abs(camPos.y) }
    ];
    const maxScore = Math.max(...candidates.map(c => c.score));
    const preferredCandidate = candidates.find(c => c.face === preferred);
    if (preferredCandidate && (maxScore - preferredCandidate.score) <= 0.18) return preferred;
    candidates.sort((a, b) => b.score - a.score);
    return candidates[0].face;
}

function resolveCurrentGridFace() {
    currentGridFace = getPreferredGridFaceFromCamera(currentGridFace);
    return currentGridFace;
}

function attemptFlatMove(dir) {
    if (window.isTransitioning || window.isAnimatingMove) return;
    if (window.isGameOverFlat) return;
    if (typeof isPetEatingTile === 'function' && isPetEatingTile()) return;

    const plan = planFlatMove(dir);
    if (plan.moved) animateFlatMove(plan);
}

function getCameraRelativeGridMapping() {
    const camRight = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    const camUp = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    const camPos = camera.position.clone().normalize();
    const frontAxis = ['x', 'y', 'z'].reduce((best, axis) => (
        Math.abs(camPos[axis]) > Math.abs(camPos[best]) ? axis : best
    ), 'z');
    const candidateAxes = ['x', 'y', 'z'].filter(axis => axis !== frontAxis);

    function pickAxis(vec, blocked = []) {
        const allowed = candidateAxes.filter(axis => !blocked.includes(axis));
        let bestAxis = allowed[0] || 'x';
        allowed.forEach((axis) => {
            if (Math.abs(vec[axis]) > Math.abs(vec[bestAxis])) bestAxis = axis;
        });
        let dir = Math.sign(vec[bestAxis]);
        if (dir === 0) dir = 1;
        return { axis: bestAxis, dir };
    }

    const horizontal = pickAxis(camRight);
    const vertical = pickAxis(camUp, [horizontal.axis]);
    return { horizontal, vertical };
}

document.addEventListener("keydown", (e) => {
    if (window.isTransitioning || window.isAnimatingMove) return;
    if (window.isGameOverFlat && window.activeGameMode === 'flat2d') {
        e.preventDefault();
        return;
    }
    const validKeys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "w", "a", "s", "d", "W", "A", "S", "D", "q", "Q", "e", "E"];
    if (!validKeys.includes(e.key)) return;
    e.preventDefault();

    if (window.activeGameMode === 'flat2d') {
        const key = e.key.toLowerCase();
        if (key === 'arrowleft' || key === 'a') attemptFlatMove('left');
        else if (key === 'arrowright' || key === 'd') attemptFlatMove('right');
        else if (key === 'arrowup' || key === 'w') attemptFlatMove('up');
        else if (key === 'arrowdown' || key === 's') attemptFlatMove('down');
    } else if (window.activeGameMode === 'grid') {
        const face = resolveCurrentGridFace();
        const faceMap = GRID_FACE_MOVE_MAP[face] || GRID_FACE_MOVE_MAP.front;
        const key = e.key.toLowerCase();
        let move = null;

        if (key === 'arrowleft' || key === 'a') move = faceMap.left;
        else if (key === 'arrowright' || key === 'd') move = faceMap.right;
        else if (key === 'arrowup' || key === 'w') move = faceMap.up;
        else if (key === 'arrowdown' || key === 's') move = faceMap.down;
        else if (key === 'q') move = faceMap.inward;
        else if (key === 'e') move = faceMap.outward;

        if (!move) return;
        const axis = move.axis;
        const dir = move.dir;
        const plan = GridLogic.computeMove(axis, dir);
        if (plan.changed) {
            animateGridMove(plan, () => {
                GridLogic.grid = plan.finalGrid;
                gridSpecials = cloneGridSpecials(plan.finalSpecials);
                window.globalScore += plan.scoreGain;
                const newCell = GridLogic.spawnRandom();
                syncVisuals();
                updateGlobalScore();
                if(newCell) {
                    const targetCell = getCell(newCell.x, newCell.y, newCell.z);
                    if(targetCell) {
                        targetCell.gridFaces.scale.set(0.1, 0.1, 0.1);
                        targetCell.fill.scale.set(0.1, 0.1, 0.1);
                        targetCell.gridFaces.userData.isPopping = true;
                    }
                }

                plan.mergeHighlights.forEach(h => {
                    const targetCell = getCell(h.x, h.y, h.z);
                    if(targetCell) {
                        targetCell.gridFaces.scale.set(1.3, 1.3, 1.3);
                        targetCell.fill.scale.set(1.3, 1.3, 1.3);
                        targetCell.gridFaces.userData.isPopping = true;
                    }
                });
                refreshPowerUpsAfterMove(getMaxTileInGridState(GridLogic.grid));
                maybeTriggerAutoModeProgress();
            });
        }
    } else {
        if (!e.key.startsWith('Arrow')) return;
        rotateActiveView(e.key.replace("Arrow", "").toLowerCase());
    }
});

window.addEventListener('pointerdown', (e) => {
    if (window.activeGameMode !== 'flat2d' || window.isTransitioning || window.isAnimatingMove) return;
    if (window.isGameOverFlat) return;
    if (typeof isPetEatingTile === 'function' && isPetEatingTile()) return;
    if (e.target.closest('#global-ui') || e.target.closest('#top-controls')) return;
    flatSwipeStart = { x: e.clientX, y: e.clientY };
});

window.addEventListener('pointerup', (e) => {
    if (window.activeGameMode !== 'flat2d' || window.isTransitioning || window.isAnimatingMove || !flatSwipeStart) return;
    if (window.isGameOverFlat) return;
    const dx = e.clientX - flatSwipeStart.x;
    const dy = e.clientY - flatSwipeStart.y;
    flatSwipeStart = null;
    if (Math.hypot(dx, dy) < 18) return;
    if (Math.abs(dx) > Math.abs(dy)) attemptFlatMove(dx > 0 ? 'right' : 'left');
    else attemptFlatMove(dy > 0 ? 'down' : 'up');
});

const raycaster = new THREE.Raycaster();
let dragInfo = null;

function isOuterRubikCell(cell) {
    return cell.logical.x === 0 || cell.logical.x === 3 || cell.logical.y === 0 || cell.logical.y === 3 || cell.logical.z === 0 || cell.logical.z === 3;
}

window.addEventListener('pointerdown', (e) => {
    if (window.activeGameMode !== 'rubiks' || window.isTransitioning || window.isAnimatingMove || isCameraAnimating) return;
    if (e.target.closest('#top-controls') || e.target.closest('.rotate-controls') || e.target.closest('.mode-side-controls')) return;

    const mouse = new THREE.Vector2((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    raycaster.setFromCamera(mouse, camera);

    const shellCells = cells.filter(isOuterRubikCell);
    const hitMeshes = shellCells.flatMap(c => [c.rubikFaces, c.fill]);
    const intersects = raycaster.intersectObjects(hitMeshes, false);

    if (intersects.length > 0) {
        controls.enabled = false;
        const hit = intersects[0];
        const clickedMesh = hit.object;
        const clickedCell = shellCells.find(c => c.rubikFaces === clickedMesh || c.fill === clickedMesh);
        if (!clickedCell) {
            dragInfo = null;
            controls.enabled = true;
            return;
        }

        let worldNormal;
        if (hit.face && clickedMesh.matrixWorld) {
            const normalMatrix = new THREE.Matrix3().getNormalMatrix(clickedMesh.matrixWorld);
            worldNormal = hit.face.normal.clone().applyMatrix3(normalMatrix).normalize();
        } else {
            const p = clickedCell.group.position.clone();
            const absX = Math.abs(p.x), absY = Math.abs(p.y), absZ = Math.abs(p.z);
            if (absZ >= absX && absZ >= absY) worldNormal = new THREE.Vector3(0, 0, Math.sign(p.z) || 1);
            else if (absX >= absY && absX >= absZ) worldNormal = new THREE.Vector3(Math.sign(p.x) || 1, 0, 0);
            else worldNormal = new THREE.Vector3(0, Math.sign(p.y) || 1, 0);
        }

        dragInfo = { startX: e.clientX, startY: e.clientY, normal: worldNormal, clickedCell };
    }
});

window.addEventListener('pointermove', (e) => {
    if (!dragInfo || window.isAnimatingMove || window.isTransitioning) return;
    const dx = e.clientX - dragInfo.startX; const dy = e.clientY - dragInfo.startY;

    if (Math.abs(dx) > 15 || Math.abs(dy) > 15) {
        const normal = dragInfo.normal; const swipeVec = new THREE.Vector2(dx, -dy).normalize(); 
        let possibleAxes = [];
        if (Math.abs(normal.z) > 0.5) possibleAxes = ['x', 'y'];
        else if (Math.abs(normal.x) > 0.5) possibleAxes = ['y', 'z'];
        else if (Math.abs(normal.y) > 0.5) possibleAxes = ['x', 'z'];

        let bestAxis = null, bestAngle = 0, maxDot = -1;
        possibleAxes.forEach(rotAxis => {
            const axisVec = new THREE.Vector3(); axisVec[rotAxis] = 1;
            const moveDirPos = new THREE.Vector3().crossVectors(axisVec, normal);
            const p1 = dragInfo.clickedCell.group.position.clone().project(camera);
            const p2 = dragInfo.clickedCell.group.position.clone().add(moveDirPos).project(camera);
            const screenMove = new THREE.Vector2(p2.x - p1.x, p2.y - p1.y).normalize();

            const dot = swipeVec.dot(screenMove);
            if (Math.abs(dot) > maxDot) { 
                maxDot = Math.abs(dot); 
                bestAxis = rotAxis; 
                bestAngle = dot > 0 ? 90 : -90; 
            } 
        });

        if (!bestAxis) { 
            dragInfo = null; controls.enabled = true; return; 
        }

        const physicalLayer = dragInfo.clickedCell.group.position[bestAxis];
        const logicLayerRaw = Math.round(physicalLayer / (RUBIK_SPACING / 2)); 
        const logicLayer = bestAxis === 'y' ? -logicLayerRaw : logicLayerRaw; 
        const logicAngle = bestAxis === 'y' ? bestAngle : -bestAngle;

        let faceName = "front";
        if (normal.z > 0.5) faceName = "front"; else if (normal.z < -0.5) faceName = "back";
        else if (normal.x > 0.5) faceName = "right"; else if (normal.x < -0.5) faceName = "left";
        else if (normal.y > 0.5) faceName = "top"; else if (normal.y < -0.5) faceName = "bottom";

        const logicMove = { currentFacingFace: faceName, axis: bestAxis, layer: logicLayer, angle: logicAngle };
        dragInfo = null; 
        
        let plan = RubikLogic.computeMovePlan(logicMove);
        if (!plan.changed && plan.layerHasAnyContent) {
            const rotatedBoards = RubikLogic.rotateBoards(RubikLogic.boards, logicMove.axis, logicMove.layer, logicMove.angle);
            const rotatedSpecials = RubikLogic.rotateBoards(rubikSpecials, logicMove.axis, logicMove.layer, logicMove.angle);
            plan = {
                ...plan,
                changed: true,
                scoreGain: 0,
                slideActions: [],
                mergeHighlights: [],
                finalBoards: rotatedBoards,
                finalSpecials: rotatedSpecials
            };
        }
        const shouldAnimateTurn = plan.changed || plan.layerHasAnyContent;
        if (shouldAnimateTurn) {
            animateRubikMove(logicMove, plan, bestAngle, (highlights) => {
                RubikLogic.boards = plan.finalBoards;
                rubikSpecials = cloneRubikSpecials(plan.finalSpecials);
                if (plan.scoreGain > 0 || plan.slideActions.length > 0 || plan.mergeHighlights.length > 0) {
                    window.globalScore += plan.scoreGain;
                    RubikLogic.spawnOnFace(logicMove.currentFacingFace);
                }
                syncVisuals();
                updateGlobalScore();
                
                if (plan.mergeHighlights.length > 0) {
                }
                refreshPowerUpsAfterMove(getMaxTileInRubikState(RubikLogic.boards));
                maybeTriggerAutoModeProgress();
            });
        } else {
            controls.enabled = true;
        }
    }
});

window.addEventListener('pointerup', () => { dragInfo = null; controls.enabled = true; });
window.addEventListener('pointercancel', () => { dragInfo = null; controls.enabled = true; });