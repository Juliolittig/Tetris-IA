// ===================================
// TETRIS CLASSIC
// Movimento das peças
// ===================================

const board = document.getElementById("board");
const nextPieceElement = document.getElementById("next-piece");
const startButton = document.getElementById("start-button");
const pauseButton = document.getElementById("pause-button");
const newGameButton = document.getElementById("new-game-button");
const holdPieceElement = document.getElementById("hold-piece");
const muteButton = document.getElementById("mute-button");
const volumeSlider = document.getElementById("volume-slider");
const statusMessage = document.getElementById("status");
const scoreElement = document.getElementById("score");
const bestScoreElement = document.getElementById("best-score");
const linesElement = document.getElementById("lines");
const levelElement = document.getElementById("level");

const BOARD_WIDTH = 10;
const BOARD_HEIGHT = 20;
const PREVIEW_SIZE = 4;
const INITIAL_DROP_INTERVAL = 700;
const CONTROL_HINT = "Mouse: arraste move · direito gira (Shift+direito ↶) · roda desce/gira · clique duplo solta · meio reserva.";
const BEST_SCORE_KEY = "tetrisClassicBestScore";
const AUDIO_VOLUME_KEY = "tetrisClassicAudioVolume";
const AUDIO_MUTED_KEY = "tetrisClassicAudioMuted";

// Cada peça é descrita por uma matriz: 1 representa um bloco ocupado.
const PIECES = [
    { name: "I", color: "#00e5ff", shape: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]] },
    { name: "O", color: "#ffd600", shape: [[1, 1], [1, 1]] },
    { name: "T", color: "#b388ff", shape: [[0, 1, 0], [1, 1, 1], [0, 0, 0]] },
    { name: "S", color: "#69f0ae", shape: [[0, 1, 1], [1, 1, 0], [0, 0, 0]] },
    { name: "Z", color: "#ff5252", shape: [[1, 1, 0], [0, 1, 1], [0, 0, 0]] },
    { name: "J", color: "#448aff", shape: [[1, 0, 0], [1, 1, 1], [0, 0, 0]] },
    { name: "L", color: "#ffab40", shape: [[0, 0, 1], [1, 1, 1], [0, 0, 0]] }
];

const JLSTZ_KICKS_CW = [
    [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
    [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
    [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
    [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]]
];
const JLSTZ_KICKS_CCW = [
    [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
    [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
    [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
    [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]]
];
const I_KICKS_CW = [
    [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
    [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
    [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
    [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]]
];
const I_KICKS_CCW = [
    [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
    [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
    [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
    [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]]
];

const boardCells = [];
let pieceBag = [];
let settledCells = createEmptyBoard();
let currentPiece = null;
let upcomingPiece = null;
let dropTimer = null;
let gameStarted = false;
let gamePaused = false;
let gameOver = false;
let score = 0;
let totalLines = 0;
let level = 1;
let audioContext = null;
let masterGain = null;
let backgroundMusicTimer = null;
let backgroundMusicStep = 0;
let heldPiece = null;
let holdUsed = false;
let mouseDragPointerId = null;
let bestScore = Number(readStorage(BEST_SCORE_KEY, "0")) || 0;
let audioVolume = Math.max(0, Math.min(100, Number(readStorage(AUDIO_VOLUME_KEY, "45")) || 0));
let audioMuted = readStorage(AUDIO_MUTED_KEY, "false") === "true";

function readStorage(key, fallback) {
    try {
        return localStorage.getItem(key) ?? fallback;
    } catch {
        return fallback;
    }
}

function writeStorage(key, value) {
    try {
        localStorage.setItem(key, String(value));
    } catch {
        // O jogo continua funcionando mesmo se o navegador bloquear o armazenamento local.
    }
}

function initializeAudio() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return false;

    if (!audioContext) {
        audioContext = new AudioContextClass();
        masterGain = audioContext.createGain();
        masterGain.gain.value = audioMuted ? 0 : audioVolume / 100;
        masterGain.connect(audioContext.destination);
    }

    if (audioContext.state === "suspended") {
        audioContext.resume().catch(() => {});
    }
    return true;
}

function updateAudioControls() {
    volumeSlider.value = String(audioVolume);
    muteButton.textContent = audioMuted ? "SOM: MUDO" : "SOM: LIGADO";
    muteButton.setAttribute("aria-pressed", String(audioMuted));
}

function applyAudioSettings() {
    if (!masterGain) return;
    masterGain.gain.setTargetAtTime(audioMuted ? 0 : audioVolume / 100, audioContext.currentTime, 0.025);
}

function toggleMute() {
    audioMuted = !audioMuted;
    writeStorage(AUDIO_MUTED_KEY, audioMuted);
    updateAudioControls();
    initializeAudio();
    applyAudioSettings();
    if (!audioMuted) playTone(740, 0.07, "triangle", 0.12, 880);
}

volumeSlider.addEventListener("input", () => {
    audioVolume = Number(volumeSlider.value);
    writeStorage(AUDIO_VOLUME_KEY, audioVolume);
    applyAudioSettings();
});

muteButton.addEventListener("click", toggleMute);

function playTone(frequency, duration, type = "sine", volume = 0.15, endFrequency = frequency, delay = 0) {
    if (!audioContext || !masterGain) return;

    const startAt = audioContext.currentTime + delay;
    const oscillator = audioContext.createOscillator();
    const envelope = audioContext.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, startAt);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, endFrequency), startAt + duration);
    envelope.gain.setValueAtTime(0.0001, startAt);
    envelope.gain.exponentialRampToValueAtTime(volume, startAt + 0.01);
    envelope.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
    oscillator.connect(envelope);
    envelope.connect(masterGain);
    oscillator.start(startAt);
    oscillator.stop(startAt + duration + 0.02);
}

function playStartButtonSound() {
    initializeAudio();
    playTone(523, 0.09, "triangle", 0.15, 659);
    playTone(784, 0.13, "triangle", 0.14, 880, 0.075);
}

function playPauseButtonSound() {
    initializeAudio();
    const notes = gamePaused ? [392, 587] : [587, 392];
    notes.forEach((note, index) => playTone(note, 0.11, "sine", 0.14, note * 0.98, index * 0.08));
}

function playNewGameButtonSound() {
    initializeAudio();
    [440, 554, 659].forEach((note, index) => {
        playTone(note, 0.085, "square", 0.12, note * 1.04, index * 0.055);
    });
}

function playMoveSound(direction) {
    const movingRight = direction > 0;
    playTone(movingRight ? 300 : 460, 0.095, "triangle", 0.18, movingRight ? 620 : 240);
    playTone(movingRight ? 760 : 380, 0.045, "sine", 0.08, movingRight ? 680 : 340, 0.025);
}

function playSoftDropSound() {
    playTone(380, 0.085, "triangle", 0.15, 175);
    playTone(820, 0.035, "square", 0.055, 610, 0.015);
}

function playHardDropSound() {
    playTone(170, 0.16, "triangle", 0.22, 48);
    playTone(920, 0.045, "square", 0.07, 480, 0.015);
}

function playHoldSound() {
    playTone(540, 0.08, "sine", 0.13, 420);
    playTone(760, 0.1, "triangle", 0.12, 900, 0.07);
}

function playRotateSound(direction = 1) {
    const clockwise = direction > 0;
    playTone(clockwise ? 430 : 690, 0.09, "triangle", 0.15, clockwise ? 690 : 430);
}

function playLockSound() {
    playTone(145, 0.13, "triangle", 0.24, 72);
}

function playLineClearSound(lines) {
    const notes = lines === 4 ? [523, 659, 784, 1047] : [587, 740, 988];
    notes.forEach((note, index) => playTone(note, 0.16, "square", 0.12, note * 1.04, index * 0.075));
}

function playGameOverSound() {
    [440, 370, 294, 220].forEach((note, index) => {
        playTone(note, 0.22, "triangle", 0.16, note * 0.9, index * 0.19);
    });
}

function playBackgroundMusicStep() {
    const melody = [523, 659, 784, 659, 587, 698, 880, 698, 523, 659, 784, 1047, 880, 784, 659, 587];
    const bass = [131, 0, 196, 0, 147, 0, 220, 0];
    const melodyNote = melody[backgroundMusicStep % melody.length];
    const bassNote = bass[backgroundMusicStep % bass.length];

    playTone(melodyNote, 0.22, "triangle", 0.09, melodyNote);
    if (bassNote) playTone(bassNote, 0.28, "sine", 0.1, bassNote);
    backgroundMusicStep++;
}

function startBackgroundMusic() {
    if (!initializeAudio() || backgroundMusicTimer) return;
    backgroundMusicStep = 0;
    playBackgroundMusicStep();
    backgroundMusicTimer = setInterval(playBackgroundMusicStep, 300);
}

function stopBackgroundMusic() {
    clearInterval(backgroundMusicTimer);
    backgroundMusicTimer = null;
}

function createEmptyBoard() {
    return Array.from({ length: BOARD_HEIGHT }, () => Array(BOARD_WIDTH).fill(null));
}

function createBoard() {
    const totalCells = BOARD_WIDTH * BOARD_HEIGHT;

    for (let index = 0; index < totalCells; index++) {
        const cell = document.createElement("div");
        cell.classList.add("cell");
        cell.setAttribute("aria-hidden", "true");
        board.appendChild(cell);
        boardCells.push(cell);
    }
}

function randomPiece() {
    if (pieceBag.length === 0) {
        pieceBag = [...PIECES];
        for (let index = pieceBag.length - 1; index > 0; index--) {
            const swapIndex = Math.floor(Math.random() * (index + 1));
            [pieceBag[index], pieceBag[swapIndex]] = [pieceBag[swapIndex], pieceBag[index]];
        }
    }

    const piece = pieceBag.pop();

    // Cada peça recebe sua própria matriz para preservar o catálogo original.
    return {
        name: piece.name,
        color: piece.color,
        shape: piece.shape.map(row => [...row])
    };
}

function drawBoard() {
    for (let y = 0; y < BOARD_HEIGHT; y++) {
        for (let x = 0; x < BOARD_WIDTH; x++) {
            const cell = boardCells[y * BOARD_WIDTH + x];
            const color = settledCells[y][x];

            cell.classList.toggle("locked-piece", Boolean(color));
            cell.classList.remove("active-piece");
            cell.classList.remove("ghost-piece");
            cell.style.backgroundColor = color || "";
            cell.style.borderColor = color || "";
            cell.style.borderStyle = "";
            cell.style.opacity = "";
        }
    }

    if (!currentPiece) return;

    if (gameStarted && !gameOver) {
        const ghostY = getGhostY(currentPiece);
        currentPiece.shape.forEach((row, pieceY) => {
            row.forEach((filled, pieceX) => {
                if (!filled) return;
                const x = currentPiece.x + pieceX;
                const y = ghostY + pieceY;
                if (y < 0 || y >= BOARD_HEIGHT || x < 0 || x >= BOARD_WIDTH) return;

                const cell = boardCells[y * BOARD_WIDTH + x];
                cell.classList.add("ghost-piece");
                cell.style.borderColor = currentPiece.color;
            });
        });
    }

    currentPiece.shape.forEach((row, pieceY) => {
        row.forEach((filled, pieceX) => {
            if (!filled) return;

            const x = currentPiece.x + pieceX;
            const y = currentPiece.y + pieceY;
            if (y < 0 || y >= BOARD_HEIGHT || x < 0 || x >= BOARD_WIDTH) return;

            const cell = boardCells[y * BOARD_WIDTH + x];
            cell.classList.remove("ghost-piece");
            cell.classList.add("active-piece");
            cell.style.backgroundColor = currentPiece.color;
            cell.style.borderColor = currentPiece.color;
            cell.style.borderStyle = "solid";
            cell.style.opacity = "1";
        });
    });
}

function getGhostY(piece) {
    let ghostY = piece.y;
    while (canMove({ ...piece, y: ghostY }, 0, 1)) ghostY++;
    return ghostY;
}

function drawPiecePreview(element, piece, emptyLabel) {
    element.replaceChildren();

    if (!piece) {
        for (let index = 0; index < PREVIEW_SIZE * PREVIEW_SIZE; index++) {
            const cell = document.createElement("div");
            cell.classList.add("preview-cell");
            element.appendChild(cell);
        }
        element.setAttribute("aria-label", emptyLabel);
        return;
    }

    const occupiedCells = [];
    piece.shape.forEach((row, y) => row.forEach((filled, x) => {
        if (filled) occupiedCells.push({ x, y });
    }));
    const minX = Math.min(...occupiedCells.map(cell => cell.x));
    const maxX = Math.max(...occupiedCells.map(cell => cell.x));
    const minY = Math.min(...occupiedCells.map(cell => cell.y));
    const maxY = Math.max(...occupiedCells.map(cell => cell.y));
    const offsetX = Math.floor((PREVIEW_SIZE - (maxX - minX + 1)) / 2) - minX;
    const offsetY = Math.floor((PREVIEW_SIZE - (maxY - minY + 1)) / 2) - minY;

    for (let y = 0; y < PREVIEW_SIZE; y++) {
        for (let x = 0; x < PREVIEW_SIZE; x++) {
            const cell = document.createElement("div");
            cell.classList.add("preview-cell");

            const shapeY = y - offsetY;
            const shapeX = x - offsetX;
            if (piece.shape[shapeY]?.[shapeX] === 1) {
                cell.classList.add("filled");
                cell.style.backgroundColor = piece.color;
                cell.style.borderColor = piece.color;
            }

            element.appendChild(cell);
        }
    }

    element.setAttribute("aria-label", `Prévia da peça ${piece.name}`);
}

function drawNextPiece(piece) {
    drawPiecePreview(nextPieceElement, piece, "Prévia da próxima peça");
}

function drawHeldPiece() {
    drawPiecePreview(holdPieceElement, heldPiece, "Nenhuma peça reservada");
}

function canMove(piece, offsetX, offsetY) {
    return piece.shape.every((row, pieceY) => row.every((filled, pieceX) => {
        if (!filled) return true;

        const x = piece.x + pieceX + offsetX;
        const y = piece.y + pieceY + offsetY;

        if (x < 0 || x >= BOARD_WIDTH || y >= BOARD_HEIGHT) return false;
        return y < 0 || settledCells[y][x] === null;
    }));
}

function movePiece(offsetX, offsetY) {
    if (!gameStarted || gamePaused || gameOver || !currentPiece || !canMove(currentPiece, offsetX, offsetY)) {
        return false;
    }

    currentPiece.x += offsetX;
    currentPiece.y += offsetY;
    drawBoard();
    return true;
}

function movePieceToMouse(clientX, clientY) {
    if (!gameStarted || gamePaused || gameOver || !currentPiece) return;

    const bounds = board.getBoundingClientRect();
    const pointerColumn = Math.max(0, Math.min(BOARD_WIDTH - 1,
        Math.floor(((clientX - bounds.left) / bounds.width) * BOARD_WIDTH)));
    const maxPieceX = BOARD_WIDTH - currentPiece.shape[0].length;
    const targetX = Math.max(0, Math.min(maxPieceX,
        pointerColumn - Math.floor(currentPiece.shape[0].length / 2)));
    const pointerRow = Math.max(0, Math.min(BOARD_HEIGHT - 1,
        Math.floor(((clientY - bounds.top) / bounds.height) * BOARD_HEIGHT)));
    const targetY = Math.max(currentPiece.y,
        pointerRow - Math.floor(currentPiece.shape.length / 2));
    const initialX = currentPiece.x;
    const initialY = currentPiece.y;

    while (currentPiece.x !== targetX) {
        const direction = targetX > currentPiece.x ? 1 : -1;
        if (!canMove(currentPiece, direction, 0)) break;
        currentPiece.x += direction;
    }
    while (currentPiece.y < targetY && canMove(currentPiece, 0, 1)) {
        currentPiece.y++;
    }

    if (currentPiece.x !== initialX || currentPiece.y !== initialY) {
        drawBoard();
        if (currentPiece.x !== initialX) playMoveSound(currentPiece.x > initialX ? 1 : -1);
        if (currentPiece.y !== initialY) playSoftDropSound();
    }
}

function rotatePiece(direction = 1) {
    if (!gameStarted || gamePaused || gameOver || !currentPiece) return false;
    if (currentPiece.name === "O") {
        playRotateSound(direction);
        return true;
    }

    const shape = currentPiece.shape;
    const rotatedShape = direction > 0
        ? shape[0].map((_, column) => shape.map(row => row[column]).reverse())
        : shape[0].map((_, column) => shape.map(row => row[shape[0].length - 1 - column]));
    const fromRotation = currentPiece.rotation || 0;
    const toRotation = (fromRotation + direction + 4) % 4;
    const kickTable = currentPiece.name === "I"
        ? (direction > 0 ? I_KICKS_CW : I_KICKS_CCW)
        : (direction > 0 ? JLSTZ_KICKS_CW : JLSTZ_KICKS_CCW);
    const rotatedPiece = { ...currentPiece, shape: rotatedShape, rotation: toRotation };
    const kicks = kickTable[fromRotation];

    for (const [offsetX, offsetY] of kicks) {
        if (!canMove(rotatedPiece, offsetX, offsetY)) continue;

        currentPiece = {
            ...rotatedPiece,
            x: currentPiece.x + offsetX,
            y: currentPiece.y + offsetY
        };
        drawBoard();
        playRotateSound(direction);
        return true;
    }

    return false;
}

function lockCurrentPiece() {
    playLockSound();
    currentPiece.shape.forEach((row, pieceY) => {
        row.forEach((filled, pieceX) => {
            if (filled) {
                settledCells[currentPiece.y + pieceY][currentPiece.x + pieceX] = currentPiece.color;
            }
        });
    });

    const clearedLines = clearCompletedLines();
    if (clearedLines > 0) {
        playLineClearSound(clearedLines);
        const pointsByLines = [0, 100, 300, 500, 800];
        score += pointsByLines[clearedLines] * level;
        totalLines += clearedLines;

        const newLevel = Math.floor(totalLines / 10) + 1;
        const leveledUp = newLevel > level;
        level = newLevel;
        updateStats();

        if (leveledUp && gameStarted) {
            startDropTimer();
        }
    }

    spawnNextPiece();
    if (clearedLines > 0 && !gameOver) {
        const lineLabel = clearedLines === 1 ? "linha completa" : "linhas completas";
        statusMessage.textContent = `${clearedLines} ${lineLabel}! Pontuação: ${score}. Nível ${level}.`;
    }
}

function copyBasePiece(piece) {
    const basePiece = PIECES.find(candidate => candidate.name === piece.name);
    return {
        name: basePiece.name,
        color: basePiece.color,
        shape: basePiece.shape.map(row => [...row])
    };
}

function placePieceAtSpawn(piece) {
    return {
        ...copyBasePiece(piece),
        x: Math.floor((BOARD_WIDTH - piece.shape[0].length) / 2),
        y: 0,
        rotation: 0
    };
}

function useHold() {
    if (!gameStarted || gamePaused || gameOver || holdUsed || !currentPiece) return false;

    const outgoingPiece = copyBasePiece(currentPiece);
    if (!heldPiece) {
        heldPiece = outgoingPiece;
        drawHeldPiece();
        spawnNextPiece();
    } else {
        const incomingPiece = heldPiece;
        heldPiece = outgoingPiece;
        currentPiece = placePieceAtSpawn(incomingPiece);
        holdUsed = true;

        if (!canMove(currentPiece, 0, 0)) {
            finishGame();
        } else {
            drawHeldPiece();
            drawBoard();
        }
    }

    holdUsed = true;
    drawHeldPiece();
    playHoldSound();
    return true;
}

function hardDrop() {
    if (!gameStarted || gamePaused || gameOver || !currentPiece) return false;

    let rowsDropped = 0;
    while (canMove(currentPiece, 0, 1)) {
        currentPiece.y++;
        rowsDropped++;
    }
    if (rowsDropped > 0) {
        score += rowsDropped * 2;
        updateStats();
    }
    drawBoard();
    playHardDropSound();
    lockCurrentPiece();
    return true;
}

function clearCompletedLines() {
    const remainingRows = settledCells.filter(row => row.some(cell => cell === null));
    const clearedLines = BOARD_HEIGHT - remainingRows.length;

    if (clearedLines > 0) {
        const emptyRows = Array.from({ length: clearedLines }, () => Array(BOARD_WIDTH).fill(null));
        settledCells = [...emptyRows, ...remainingRows];
    }

    return clearedLines;
}

function updateStats() {
    if (score > bestScore) {
        bestScore = score;
        writeStorage(BEST_SCORE_KEY, bestScore);
    }
    scoreElement.textContent = String(score).padStart(6, "0");
    bestScoreElement.textContent = String(bestScore).padStart(6, "0");
    linesElement.textContent = String(totalLines);
    levelElement.textContent = String(level);
}

function startDropTimer() {
    clearInterval(dropTimer);
    const interval = Math.max(100, INITIAL_DROP_INTERVAL - (level - 1) * 60);
    dropTimer = setInterval(advancePiece, interval);
}

function finishGame() {
    gameOver = true;
    gameStarted = false;
    gamePaused = false;
    clearInterval(dropTimer);
    dropTimer = null;
    currentPiece = null;
    startButton.textContent = "JOGAR NOVAMENTE";
    startButton.disabled = false;
    pauseButton.textContent = "PAUSAR";
    pauseButton.disabled = true;
    statusMessage.textContent = "Fim de jogo. Clique para começar de novo.";
    stopBackgroundMusic();
    playGameOverSound();
    drawBoard();
}

function spawnNextPiece() {
    currentPiece = placePieceAtSpawn(upcomingPiece);
    holdUsed = false;

    if (!canMove(currentPiece, 0, 0)) {
        drawNextPiece(upcomingPiece);
        finishGame();
        return;
    } else {
        statusMessage.textContent = `Peça ${currentPiece.name}. ${CONTROL_HINT}`;
    }

    upcomingPiece = randomPiece();
    drawNextPiece(upcomingPiece);
    drawBoard();
}

function advancePiece(isManualDrop = false) {
    if (!gameStarted || gamePaused || gameOver) return false;

    if (!movePiece(0, 1)) {
        lockCurrentPiece();
        return false;
    }

    if (isManualDrop) playSoftDropSound();
    return true;
}

function resetGame() {
    settledCells = createEmptyBoard();
    pieceBag = [];
    heldPiece = null;
    holdUsed = false;
    score = 0;
    totalLines = 0;
    level = 1;
    gameOver = false;
    gamePaused = false;

    const firstPiece = randomPiece();
    currentPiece = {
        ...firstPiece,
        x: Math.floor((BOARD_WIDTH - firstPiece.shape[0].length) / 2),
        y: 0,
        rotation: 0
    };
    upcomingPiece = randomPiece();

    updateStats();
    drawNextPiece(upcomingPiece);
    drawHeldPiece();
    drawBoard();
}

function startGame() {
    if (gameStarted) return;
    if (gameOver) resetGame();

    gameStarted = true;
    gamePaused = false;
    startButton.textContent = "JOGO EM ANDAMENTO";
    startButton.disabled = true;
    pauseButton.textContent = "PAUSAR";
    pauseButton.disabled = false;
    statusMessage.textContent = `Peça ${currentPiece.name}. ${CONTROL_HINT}`;
    drawBoard();
    startBackgroundMusic();
    startDropTimer();
}

function togglePause() {
    if (!gameStarted || gameOver) return;

    gamePaused = !gamePaused;
    if (gamePaused) {
        clearInterval(dropTimer);
        dropTimer = null;
        pauseButton.textContent = "CONTINUAR";
        statusMessage.textContent = "Jogo pausado. Clique em continuar para retomar.";
        stopBackgroundMusic();
        return;
    }

    pauseButton.textContent = "PAUSAR";
    statusMessage.textContent = `Peça ${currentPiece.name}. ${CONTROL_HINT}`;
    drawBoard();
    startBackgroundMusic();
    startDropTimer();
}

function startNewGame() {
    clearInterval(dropTimer);
    dropTimer = null;
    stopBackgroundMusic();
    gameStarted = false;
    resetGame();
    startButton.textContent = "JOGO EM ANDAMENTO";
    startButton.disabled = true;
    pauseButton.textContent = "PAUSAR";
    pauseButton.disabled = false;
    gameStarted = true;
    statusMessage.textContent = `Peça ${currentPiece.name}. ${CONTROL_HINT}`;
    drawBoard();
    startBackgroundMusic();
    startDropTimer();
}

function handleControl(action) {
    if (action === "left" && movePiece(-1, 0)) playMoveSound(-1);
    if (action === "right" && movePiece(1, 0)) playMoveSound(1);
    if (action === "down") advancePiece(true);
    if (action === "rotate-right") rotatePiece(1);
    if (action === "rotate-left") rotatePiece(-1);
    if (action === "drop") hardDrop();
    if (action === "hold") useHold();
}

startButton.addEventListener("click", playStartButtonSound);
pauseButton.addEventListener("click", playPauseButtonSound);
newGameButton.addEventListener("click", playNewGameButtonSound);
startButton.addEventListener("click", startGame);
pauseButton.addEventListener("click", togglePause);
newGameButton.addEventListener("click", startNewGame);

board.addEventListener("contextmenu", event => event.preventDefault());

board.addEventListener("pointerdown", event => {
    if (!gameStarted || gamePaused || gameOver) return;

    if (event.button === 2) {
        event.preventDefault();
        rotatePiece(event.shiftKey ? -1 : 1);
        return;
    }
    if (event.button === 1) {
        event.preventDefault();
        useHold();
        return;
    }
    if (event.button !== 0) return;

    mouseDragPointerId = event.pointerId;
    board.classList.add("mouse-dragging");
    board.setPointerCapture(event.pointerId);
    movePieceToMouse(event.clientX, event.clientY);
});

board.addEventListener("pointermove", event => {
    if (event.pointerId === mouseDragPointerId) {
        movePieceToMouse(event.clientX, event.clientY);
    }
});

function stopMouseDrag(event) {
    if (event.pointerId !== mouseDragPointerId) return;
    mouseDragPointerId = null;
    board.classList.remove("mouse-dragging");
}

board.addEventListener("pointerup", stopMouseDrag);
board.addEventListener("pointercancel", stopMouseDrag);
board.addEventListener("dblclick", event => {
    event.preventDefault();
    hardDrop();
});
board.addEventListener("wheel", event => {
    if (!gameStarted || gamePaused || gameOver) return;
    event.preventDefault();
    if (event.deltaY > 0) advancePiece(true);
    else rotatePiece(-1);
}, { passive: false });

board.addEventListener("dragstart", event => {
    event.preventDefault();
});

document.addEventListener("keydown", event => {
    if (event.target instanceof HTMLInputElement) return;
    const key = event.key.toLowerCase();
    if (event.repeat && key === " ") return;
    const moves = {
        arrowleft: [-1, 0],
        a: [-1, 0],
        arrowright: [1, 0],
        d: [1, 0],
        arrowdown: [0, 1],
        s: [0, 1]
    };
    const move = moves[key];
    const isGameKey = move || key === "w" || key === "arrowup" || key === "q" || key === " " || key === "c";

    if (!isGameKey || !gameStarted || gamePaused || gameOver) return;

    event.preventDefault();
    if (move) {
        handleControl(key === "arrowleft" || key === "a" ? "left" :
            key === "arrowright" || key === "d" ? "right" : "down");
    } else if (key === "w" || key === "arrowup") handleControl("rotate-right");
    else if (key === "q") handleControl("rotate-left");
    else if (key === " ") handleControl("drop");
    else if (key === "c") handleControl("hold");
});

createBoard();
const firstPiece = randomPiece();
currentPiece = {
    ...firstPiece,
    x: Math.floor((BOARD_WIDTH - firstPiece.shape[0].length) / 2),
    y: 0,
    rotation: 0
};
upcomingPiece = randomPiece();
drawBoard();
drawNextPiece(upcomingPiece);
drawHeldPiece();
updateStats();
updateAudioControls();
statusMessage.textContent = `${CONTROL_HINT} Clique em iniciar.`;
