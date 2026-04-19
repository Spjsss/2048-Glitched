/* * Copyright (c) 2026 [Sui Bian Fang]. 
 * This project is proprietary. No commercial or non-commercial 
 * use is permitted without a specific license agreement.
 */
const milestoneAudioFiles = {
    4: 'audio/4.m4a',
    8: 'audio/8.m4a',
    16: 'audio/16.m4a',
    32: 'audio/32.m4a',
    64: 'audio/64.m4a',
    128: 'audio/128.m4a',
    256: 'audio/256.m4a',
    512: 'audio/512.m4a',
    1024: 'audio/1024.m4a',
    2048: 'audio/2048.m4a'
};

let playedAudioMilestones = new Set();

const bombAudio = new Audio('audio/bomb.m4a');
const restartAudio = new Audio('audio/restart.m4a');
const flickAudio = new Audio('audio/flick.m4a');
const laughAudio = new Audio('audio/laugh.m4a');
const gameOverAudio = new Audio('audio/fah.mp3');
const petSpawnAudio = new Audio('audio/dog.mp3');

let isSfxMuted = false;
let isMusicMuted = false;

function checkAndPlayMilestoneAudio(currentHighest) {
    const milestones = [4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048];
    milestones.forEach(milestone => {
        if (currentHighest >= milestone && !playedAudioMilestones.has(milestone)) {
            playedAudioMilestones.add(milestone);
            if (milestoneAudioFiles[milestone]) {
                const audio = new Audio(milestoneAudioFiles[milestone]);
                audio.muted = isSfxMuted;
                audio.play().catch(e => console.warn(e));
            }
        }
    });
}

function resetAudioMilestones() {
    playedAudioMilestones.clear();
}

function playSound(audioObj) {
    if (audioObj) {
        audioObj.muted = isSfxMuted;
        audioObj.currentTime = 0;
        audioObj.play().catch(e => console.warn(e));
    }
}

function playBombAudio() { playSound(bombAudio); }
function playRestartAudio() { playSound(restartAudio); }
function playFlickAudio() { playSound(flickAudio); }
function playLaughAudio() { playSound(laughAudio); }
function playGameOverAudio() { playSound(gameOverAudio); }
function playPetSpawnAudio() { playSound(petSpawnAudio); }

const bgmStart = new Audio('audio/maple.mp3');
bgmStart.loop = true;
const bgmPhase1 = new Audio('audio/Prologue.mp3');
bgmPhase1.loop = true;
const bgmPhase2 = new Audio('audio/Dimension.mp3');
bgmPhase2.loop = true;
const bgmPhase3 = new Audio('audio/Abenteuer.mp3');
bgmPhase3.loop = true;

let currentBGM = null;
let finalMusicReached = false;
let gameStarted = false;

function fadeAudio(audioOut, audioIn, duration = 2000) {
    if (!audioOut) {
        if (audioIn) {
            audioIn.volume = 1;
            audioIn.muted = isMusicMuted;
            audioIn.play().catch(e => console.warn(e));
            currentBGM = audioIn;
        }
        return;
    }

    const steps = 40;
    const stepTime = duration / steps;
    let currentStep = 0;
    const startVolume = audioOut.volume;

    const fadeInterval = setInterval(() => {
        currentStep++;
        const ratio = currentStep / steps;
        audioOut.volume = Math.max(0, startVolume * (1 - ratio));

        if (currentStep >= steps) {
            clearInterval(fadeInterval);
            audioOut.pause();
            audioOut.volume = 1;

            if (audioIn) {
                audioIn.volume = 1;
                audioIn.muted = isMusicMuted;
                audioIn.play().catch(e => console.warn(e));
                currentBGM = audioIn;
            }
        }
    }, stepTime);
}

function startInitialMusic() {
    if (!currentBGM && !gameStarted) {
        bgmStart.volume = 1;
        bgmStart.muted = isMusicMuted;
        bgmStart.play().catch(e => console.warn(e));
        currentBGM = bgmStart;
    }
    document.removeEventListener('click', startInitialMusic);
    document.removeEventListener('keydown', startInitialMusic);
}

document.addEventListener('click', startInitialMusic);
document.addEventListener('keydown', startInitialMusic);

function transitionToGameBGM() {
    gameStarted = true;
    if (currentBGM === bgmStart) {
        fadeAudio(bgmStart, bgmPhase1, 1500);
    } else if (!currentBGM) {
        bgmPhase1.volume = 1;
        bgmPhase1.muted = isMusicMuted;
        bgmPhase1.play().catch(e => console.warn(e));
        currentBGM = bgmPhase1;
    }
}

function triggerPhase2Music() {
    if (!finalMusicReached && currentBGM === bgmPhase1) {
        fadeAudio(bgmPhase1, bgmPhase2, 2000);
    }
}

function triggerPhase3Music() {
    if (!finalMusicReached) {
        finalMusicReached = true;
        fadeAudio(currentBGM, bgmPhase3, 2000);
    }
}

function resetBGM() {
    if (currentBGM) {
        currentBGM.pause();
        currentBGM.currentTime = 0;
    }
    bgmStart.currentTime = 0;
    bgmPhase1.currentTime = 0;
    bgmPhase2.currentTime = 0;
    bgmPhase3.currentTime = 0;
    finalMusicReached = false;
    gameStarted = false;
    currentBGM = null;
    startInitialMusic();
}

document.addEventListener('DOMContentLoaded', () => {
    const sfxBtn = document.getElementById('toggle-sfx-btn');
    const musicBtn = document.getElementById('toggle-music-btn');

    if (sfxBtn) {
        sfxBtn.addEventListener('click', () => {
            isSfxMuted = !isSfxMuted;
            if (isSfxMuted) {
                sfxBtn.classList.add('muted');
                sfxBtn.innerText = '🔇 SFX';
            } else {
                sfxBtn.classList.remove('muted');
                sfxBtn.innerText = '🔊 SFX';
            }
            bombAudio.muted = isSfxMuted;
            restartAudio.muted = isSfxMuted;
            flickAudio.muted = isSfxMuted;
            laughAudio.muted = isSfxMuted;
            gameOverAudio.muted = isSfxMuted;
            petSpawnAudio.muted = isSfxMuted;
        });
    }

    if (musicBtn) {
        musicBtn.addEventListener('click', () => {
            isMusicMuted = !isMusicMuted;
            if (isMusicMuted) {
                musicBtn.classList.add('muted');
                musicBtn.innerText = '🔇 Music';
            } else {
                musicBtn.classList.remove('muted');
                musicBtn.innerText = '🎵 Music';
            }
            bgmStart.muted = isMusicMuted;
            bgmPhase1.muted = isMusicMuted;
            bgmPhase2.muted = isMusicMuted;
            bgmPhase3.muted = isMusicMuted;
            if (currentBGM) {
                currentBGM.muted = isMusicMuted;
            }
        });
    }
});