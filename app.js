/**
 * NEONSWEEPER - Game Logic, Synthesizer & Canvas Particles
 */

// Oyun Yapılandırması ve Durumu
const PRESETS = {
    easy: { width: 9, height: 9, mines: 10 },
    medium: { width: 16, height: 16, mines: 40 },
    hard: { width: 30, height: 16, mines: 99 }
};

let currentDifficulty = 'easy';
let boardWidth = PRESETS.easy.width;
let boardHeight = PRESETS.easy.height;
let totalMines = PRESETS.easy.mines;

let board = [];
let gameStarted = false;
let gameOver = false;
let gameWon = false;
let timer = 0;
let timerInterval = null;
let flaggedCount = 0;
let revealedCount = 0;

// Ses Ayarları
let soundEnabled = true;
let audioCtx = null;

// Tema Ayarları
const THEMES = ['theme-cyan', 'theme-emerald', 'theme-violet', 'theme-amber'];
const THEME_NAMES = {
    'theme-cyan': 'Neon Mavi',
    'theme-emerald': 'Neon Yeşil',
    'theme-violet': 'Neon Mor',
    'theme-amber': 'Neon Kehribar'
};
let currentThemeIndex = 0;

// DOM Elemanları
const gridElement = document.getElementById('game-grid');
const mineCountDisplay = document.getElementById('mine-count');
const timerDisplay = document.getElementById('timer');
const faceBtn = document.getElementById('face-btn');
const faceIcon = faceBtn.querySelector('.face-icon');
const diffButtons = document.querySelectorAll('.btn-diff');
const customSettings = document.getElementById('custom-settings');
const applyCustomBtn = document.getElementById('apply-custom-btn');
const soundBtn = document.getElementById('sound-btn');
const themeBtn = document.getElementById('theme-btn');
const resetStatsBtn = document.getElementById('reset-stats-btn');
const effectCanvas = document.getElementById('effect-canvas');
const ctx = effectCanvas.getContext('2d');

// Partikül Sistemi
let particles = [];
let confetti = [];

// Canvas Boyutlandırma
function resizeCanvas() {
    effectCanvas.width = window.innerWidth;
    effectCanvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

/* ==========================================================================
   WEB AUDIO API - SES SENTEZLEME (SYNTHESIZER)
   ========================================================================== */

function initAudio() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
}

function playSynthSound(type) {
    if (!soundEnabled) return;
    try {
        initAudio();
        if (audioCtx.state === 'suspended') {
            audioCtx.resume();
        }

        const now = audioCtx.currentTime;

        switch (type) {
            case 'click': {
                // Kısa bir "tık" sesi (plunk)
                const osc = audioCtx.createOscillator();
                const gain = audioCtx.createGain();
                
                osc.type = 'sine';
                osc.frequency.setValueAtTime(800, now);
                osc.frequency.exponentialRampToValueAtTime(150, now + 0.08);
                
                gain.gain.setValueAtTime(0.15, now);
                gain.gain.linearRampToValueAtTime(0.01, now + 0.08);
                
                osc.connect(gain);
                gain.connect(audioCtx.destination);
                
                osc.start(now);
                osc.stop(now + 0.08);
                break;
            }
            case 'flag': {
                // Yukarı doğru kısa melodik bip
                const osc = audioCtx.createOscillator();
                const gain = audioCtx.createGain();
                
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(350, now);
                osc.frequency.exponentialRampToValueAtTime(550, now + 0.12);
                
                gain.gain.setValueAtTime(0.12, now);
                gain.gain.linearRampToValueAtTime(0.01, now + 0.12);
                
                osc.connect(gain);
                gain.connect(audioCtx.destination);
                
                osc.start(now);
                osc.stop(now + 0.12);
                break;
            }
            case 'unflag': {
                // Aşağı doğru kısa melodik bip
                const osc = audioCtx.createOscillator();
                const gain = audioCtx.createGain();
                
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(550, now);
                osc.frequency.exponentialRampToValueAtTime(350, now + 0.12);
                
                gain.gain.setValueAtTime(0.1, now);
                gain.gain.linearRampToValueAtTime(0.01, now + 0.12);
                
                osc.connect(gain);
                gain.connect(audioCtx.destination);
                
                osc.start(now);
                osc.stop(now + 0.12);
                break;
            }
            case 'explosion': {
                // Gürültü ve düşük frekanslı patlama sentezi
                // Beyaz gürültü tamponu oluşturma
                const bufferSize = audioCtx.sampleRate * 0.8; // 0.8 saniye
                const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
                const data = buffer.getChannelData(0);
                for (let i = 0; i < bufferSize; i++) {
                    data[i] = Math.random() * 2 - 1;
                }

                const noise = audioCtx.createBufferSource();
                noise.buffer = buffer;

                // Düşük frekans geçiren filtre (patlama hissi için)
                const filter = audioCtx.createBiquadFilter();
                filter.type = 'lowpass';
                filter.frequency.setValueAtTime(1000, now);
                filter.frequency.exponentialRampToValueAtTime(60, now + 0.6);

                // Düşük frekanslı sinüs dalgası ekleme (sub-bass sarsıntısı)
                const subOsc = audioCtx.createOscillator();
                subOsc.type = 'sine';
                subOsc.frequency.setValueAtTime(120, now);
                subOsc.frequency.exponentialRampToValueAtTime(30, now + 0.5);

                const gainNode = audioCtx.createGain();
                gainNode.gain.setValueAtTime(0.4, now);
                gainNode.gain.exponentialRampToValueAtTime(0.01, now + 0.7);

                // Bağlantılar
                noise.connect(filter);
                filter.connect(gainNode);
                subOsc.connect(gainNode);
                
                gainNode.connect(audioCtx.destination);

                noise.start(now);
                subOsc.start(now);
                noise.stop(now + 0.8);
                subOsc.stop(now + 0.8);
                break;
            }
            case 'victory': {
                // Şık retro neon synth akor dizisi (C Majör 7)
                const notes = [261.63, 329.63, 392.00, 493.88, 523.25]; // C4, E4, G4, B4, C5
                notes.forEach((freq, idx) => {
                    const timeOffset = idx * 0.08;
                    const osc = audioCtx.createOscillator();
                    const gain = audioCtx.createGain();
                    
                    osc.type = 'sine';
                    osc.frequency.setValueAtTime(freq, now + timeOffset);
                    
                    gain.gain.setValueAtTime(0, now + timeOffset);
                    gain.gain.linearRampToValueAtTime(0.08, now + timeOffset + 0.03);
                    gain.gain.exponentialRampToValueAtTime(0.001, now + timeOffset + 0.5);
                    
                    osc.connect(gain);
                    gain.connect(audioCtx.destination);
                    
                    osc.start(now + timeOffset);
                    osc.stop(now + timeOffset + 0.6);
                });
                break;
            }
        }
    } catch (e) {
        console.warn("Ses sentezlenemedi (Kullanıcı etkileşimi bekleniyor olabilir):", e);
    }
}

/* ==========================================================================
   PARTİKÜL VE KONFETİ EFEKT SİSTEMİ (CANVAS)
   ========================================================================== */

class Particle {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        this.size = Math.random() * 4 + 2;
        this.speedX = (Math.random() - 0.5) * 12;
        this.speedY = (Math.random() - 0.5) * 12 - 3;
        this.gravity = 0.2;
        this.color = color;
        this.alpha = 1;
        this.decay = Math.random() * 0.02 + 0.015;
    }

    update() {
        this.x += this.speedX;
        this.y += this.speedY;
        this.speedY += this.gravity;
        this.alpha -= this.decay;
    }

    draw() {
        ctx.save();
        ctx.globalAlpha = this.alpha;
        ctx.shadowBlur = 10;
        ctx.shadowColor = this.color;
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
}

class Confetti {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.size = Math.random() * 8 + 6;
        this.color = `hsl(${Math.random() * 360}, 100%, 60%)`;
        this.speedX = (Math.random() - 0.5) * 15;
        this.speedY = -Math.random() * 15 - 10;
        this.gravity = 0.3;
        this.rotation = Math.random() * 360;
        this.rotationSpeed = (Math.random() - 0.5) * 10;
        this.alpha = 1;
        this.decay = Math.random() * 0.01 + 0.005;
    }

    update() {
        this.x += this.speedX;
        this.y += this.speedY;
        this.speedY += this.gravity;
        this.rotation += this.rotationSpeed;
        this.alpha -= this.decay;
    }

    draw() {
        ctx.save();
        ctx.globalAlpha = this.alpha;
        ctx.translate(this.x, this.y);
        ctx.rotate((this.rotation * Math.PI) / 180);
        ctx.fillStyle = this.color;
        ctx.fillRect(-this.size / 2, -this.size / 2, this.size, this.size);
        ctx.restore();
    }
}

function spawnExplosion(clientX, clientY) {
    const colors = ['#ff0055', '#ff5500', '#ffd700', '#ffffff'];
    for (let i = 0; i < 40; i++) {
        const color = colors[Math.floor(Math.random() * colors.length)];
        particles.push(new Particle(clientX, clientY, color));
    }
}

function spawnVictoryConfetti() {
    // Ekranın alt köşelerinden yukarı doğru fırlayan konfetiler
    for (let i = 0; i < 60; i++) {
        confetti.push(new Confetti(50, effectCanvas.height - 20));
        confetti.push(new Confetti(effectCanvas.width - 50, effectCanvas.height - 20));
    }
}

function animateParticles() {
    ctx.clearRect(0, 0, effectCanvas.width, effectCanvas.height);

    // Patlama Partikülleri Güncelleme ve Çizme
    for (let i = particles.length - 1; i >= 0; i--) {
        particles[i].update();
        particles[i].draw();
        if (particles[i].alpha <= 0) {
            particles.splice(i, 1);
        }
    }

    // Konfeti Güncelleme ve Çizme
    for (let i = confetti.length - 1; i >= 0; i--) {
        confetti[i].update();
        confetti[i].draw();
        if (confetti[i].alpha <= 0) {
            confetti.splice(i, 1);
        }
    }

    requestAnimationFrame(animateParticles);
}
requestAnimationFrame(animateParticles);

/* ==========================================================================
   MAYIN TARLASI OYUN MANTIĞI
   ========================================================================== */

// Skorları LocalStorage'dan Alma ve Yazma
function updateScoreboard() {
    const easyBest = localStorage.getItem('best_easy') || '-';
    const mediumBest = localStorage.getItem('best_medium') || '-';
    const hardBest = localStorage.getItem('best_hard') || '-';

    document.getElementById('best-easy').innerText = easyBest !== '-' ? `${easyBest} sn` : '-';
    document.getElementById('best-medium').innerText = mediumBest !== '-' ? `${mediumBest} sn` : '-';
    document.getElementById('best-hard').innerText = hardBest !== '-' ? `${hardBest} sn` : '-';
}

function checkAndSaveHighScore() {
    if (currentDifficulty === 'custom') return; // Özel zorluklarda skor kaydedilmez.
    
    const key = `best_${currentDifficulty}`;
    const bestScore = localStorage.getItem(key);
    
    if (!bestScore || timer < parseInt(bestScore)) {
        localStorage.setItem(key, timer.toString());
        updateScoreboard();
        return true; // Yeni rekor!
    }
    return false;
}

// Oyunu İlk Durumuna Getirme
function initGame() {
    // Zamanlayıcıyı Temizleme
    clearInterval(timerInterval);
    timerInterval = null;
    timer = 0;
    timerDisplay.innerText = "000";

    gameStarted = false;
    gameOver = false;
    gameWon = false;
    flaggedCount = 0;
    revealedCount = 0;

    faceIcon.innerText = "😊";
    updateMineCountDisplay();

    // Matris Oluşturma
    board = [];
    gridElement.innerHTML = '';
    
    // Grid CSS sütun sayısını ayarlama
    gridElement.style.gridTemplateColumns = `repeat(${boardWidth}, 1fr)`;

    for (let r = 0; r < boardHeight; r++) {
        board[r] = [];
        for (let c = 0; c < boardWidth; c++) {
            const cell = {
                r: r,
                c: c,
                isMine: false,
                isRevealed: false,
                isFlagged: false,
                neighborMines: 0
            };
            board[r][c] = cell;

            // DOM Hücresini Yaratma
            const cellDiv = document.createElement('div');
            cellDiv.classList.add('cell');
            cellDiv.dataset.row = r;
            cellDiv.dataset.col = c;
            
            // Sol Tıklama
            cellDiv.addEventListener('click', (e) => handleCellClick(r, c, e));
            // Sağ Tıklama (Bayrak)
            cellDiv.addEventListener('contextmenu', (e) => {
                e.preventDefault();
                handleCellRightClick(r, c);
            });
            // Çift Tıklama (Chord)
            cellDiv.addEventListener('dblclick', (e) => {
                e.preventDefault();
                handleCellDoubleClick(r, c);
            });

            gridElement.appendChild(cellDiv);
        }
    }
}

// Mayınların Yerleştirilmesi (İlk Tıklama Korunarak)
function generateMines(firstClickR, firstClickC) {
    let minesPlaced = 0;

    // İlk tıklanan hücre ve çevresindeki 3x3 alanı koruma bölgesi ilan etme
    const safetyZone = new Set();
    // Eğer mayın sayısı çok yüksekse, koruma bölgesini sadece ilk tıklanan hücreye daralt
    const maxSafeSize = boardWidth * boardHeight - totalMines;
    const sizeToExclude = maxSafeSize > 9 ? 1 : 0; // 1 = 3x3 bölge, 0 = Sadece tıklanan hücre

    for (let dr = -sizeToExclude; dr <= sizeToExclude; dr++) {
        for (let dc = -sizeToExclude; dc <= sizeToExclude; dc++) {
            const nr = firstClickR + dr;
            const nc = firstClickC + dc;
            if (nr >= 0 && nr < boardHeight && nc >= 0 && nc < boardWidth) {
                safetyZone.add(`${nr},${nc}`);
            }
        }
    }

    while (minesPlaced < totalMines) {
        const r = Math.floor(Math.random() * boardHeight);
        const c = Math.floor(Math.random() * boardWidth);

        if (!board[r][c].isMine && !safetyZone.has(`${r},${c}`)) {
            board[r][c].isMine = true;
            minesPlaced++;
        }
    }

    // Komşu Mayın Sayılarını Hesaplama
    for (let r = 0; r < boardHeight; r++) {
        for (let c = 0; c < boardWidth; c++) {
            if (!board[r][c].isMine) {
                board[r][c].neighborMines = getNeighborCount(r, c);
            }
        }
    }
}

// Komşu Mayınları Sayma
function getNeighborCount(r, c) {
    let count = 0;
    for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr >= 0 && nr < boardHeight && nc >= 0 && nc < boardWidth) {
                if (board[nr][nc].isMine) count++;
            }
        }
    }
    return count;
}

// Mayın Sayacı Güncellemesi
function updateMineCountDisplay() {
    const displayVal = totalMines - flaggedCount;
    // Sayıyı 3 haneli neon formatta gösterme (örn: 008 veya -02)
    if (displayVal >= 0) {
        mineCountDisplay.innerText = displayVal.toString().padStart(3, '0');
    } else {
        const absVal = Math.abs(displayVal).toString().padStart(2, '0');
        mineCountDisplay.innerText = `-${absVal}`;
    }
}

// Zamanlayıcıyı Başlatma
function startTimer() {
    if (timerInterval) return;
    timerInterval = setInterval(() => {
        timer++;
        if (timer > 999) {
            timerDisplay.innerText = "999";
            clearInterval(timerInterval);
        } else {
            timerDisplay.innerText = timer.toString().padStart(3, '0');
        }
    }, 1000);
}

// Sol Tıklama İşlemi
function handleCellClick(r, c, event) {
    if (gameOver || gameWon) return;

    const cell = board[r][c];
    if (cell.isRevealed || cell.isFlagged) return;

    // İlk tıklamada mayın üretimi (Safe Start)
    if (!gameStarted) {
        gameStarted = true;
        generateMines(r, c);
        startTimer();
    }

    playSynthSound('click');
    revealCell(r, c, event);
}

// Hücre Açma (Rekürsif - BFS/DFS)
function revealCell(r, c, event = null) {
    const cell = board[r][c];
    if (cell.isRevealed || cell.isFlagged) return;

    cell.isRevealed = true;
    revealedCount++;

    const cellDiv = gridElement.children[r * boardWidth + c];
    cellDiv.classList.add('revealed');

    // Mayına basıldıysa
    if (cell.isMine) {
        triggerGameOver(r, c, event);
        return;
    }

    // Sayı varsa yazdır
    if (cell.neighborMines > 0) {
        cellDiv.innerText = cell.neighborMines;
        cellDiv.classList.add(`num-${cell.neighborMines}`);
    } else {
        // 0 ise komşuları otomatik aç (Flood Fill)
        for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
                const nr = r + dr;
                const nc = c + dc;
                if (nr >= 0 && nr < boardHeight && nc >= 0 && nc < boardWidth) {
                    revealCell(nr, nc);
                }
            }
        }
    }

    // Kazanma Durumu Kontrolü
    checkWinCondition();
}

// Sağ Tıklama (Bayrak Koyma) İşlemi
function handleCellRightClick(r, c) {
    if (gameOver || gameWon) return;

    const cell = board[r][c];
    if (cell.isRevealed) return;

    const cellDiv = gridElement.children[r * boardWidth + c];

    if (!cell.isFlagged) {
        // Bayrak Ekle
        cell.isFlagged = true;
        cellDiv.classList.add('flagged');
        flaggedCount++;
        playSynthSound('flag');
    } else {
        // Bayrağı Kaldır
        cell.isFlagged = false;
        cellDiv.classList.remove('flagged');
        flaggedCount--;
        playSynthSound('unflag');
    }

    updateMineCountDisplay();
}

// Çift Tıklama (Chord) - Hızlı Çevre Açma
function handleCellDoubleClick(r, c) {
    if (gameOver || gameWon) return;

    const cell = board[r][c];
    if (!cell.isRevealed || cell.neighborMines === 0) return;

    // Etraftaki bayrak sayısını bul
    let localFlags = 0;
    for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr >= 0 && nr < boardHeight && nc >= 0 && nc < boardWidth) {
                if (board[nr][nc].isFlagged) localFlags++;
            }
        }
    }

    // Eğer bayrak sayısı hücredeki sayı ile eşleşiyorsa, bayraksız tüm komşuları aç
    if (localFlags === cell.neighborMines) {
        let exploded = false;
        for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
                const nr = r + dr;
                const nc = c + dc;
                if (nr >= 0 && nr < boardHeight && nc >= 0 && nc < boardWidth) {
                    const neighbor = board[nr][nc];
                    if (!neighbor.isRevealed && !neighbor.isFlagged) {
                        if (neighbor.isMine) {
                            exploded = true;
                            // Hangi hücrenin tetiklendiğini belirtmek için
                            const element = gridElement.children[nr * boardWidth + nc];
                            revealCell(nr, nc); // Bu fonksiyon oyunu sonlandıracak
                        } else {
                            revealCell(nr, nc);
                        }
                    }
                }
            }
        }
        if (!exploded) {
            playSynthSound('click');
        }
    }
}

// Oyunu Kazanma Kontrolü
function checkWinCondition() {
    const totalSafeCells = boardWidth * boardHeight - totalMines;
    if (revealedCount === totalSafeCells) {
        gameWon = true;
        clearInterval(timerInterval);
        
        faceIcon.innerText = "😎";
        playSynthSound('victory');
        spawnVictoryConfetti();
        
        // Kalan tüm mayınları otomatik bayrakla
        for (let r = 0; r < boardHeight; r++) {
            for (let c = 0; c < boardWidth; c++) {
                if (board[r][c].isMine && !board[r][c].isFlagged) {
                    board[r][c].isFlagged = true;
                    gridElement.children[r * boardWidth + c].classList.add('flagged');
                }
            }
        }
        flaggedCount = totalMines;
        updateMineCountDisplay();

        // En iyi dereceyi kontrol et
        const isNewRecord = checkAndSaveHighScore();
        if (isNewRecord) {
            setTimeout(() => {
                alert(`Tebrikler! Yeni bir rekor kırdınız: ${timer} saniye! 🎉`);
            }, 500);
        }
    }
}

// Oyunu Kaybetme (Mayın Patlaması)
function triggerGameOver(triggeredR, triggeredC, event = null) {
    gameOver = true;
    clearInterval(timerInterval);

    faceIcon.innerText = "😵";
    playSynthSound('explosion');

    // Grid sarsılma efekti
    gridElement.classList.add('shake-animation');
    setTimeout(() => {
        gridElement.classList.remove('shake-animation');
    }, 400);

    // Patlayan hücre koordinatları (Partikül için)
    let particleX = window.innerWidth / 2;
    let particleY = window.innerHeight / 2;

    if (event) {
        particleX = event.clientX;
        particleY = event.clientY;
    } else {
        const triggeredDiv = gridElement.children[triggeredR * boardWidth + triggeredC];
        const rect = triggeredDiv.getBoundingClientRect();
        particleX = rect.left + rect.width / 2;
        particleY = rect.top + rect.height / 2;
    }
    
    spawnExplosion(particleX, particleY);

    // Tetiklenen mayını özel olarak renklendir
    const triggeredDiv = gridElement.children[triggeredR * boardWidth + triggeredC];
    triggeredDiv.classList.add('mine-triggered');

    // Tüm diğer mayınları ve yanlış bayrakları göster
    for (let r = 0; r < boardHeight; r++) {
        for (let c = 0; c < boardWidth; c++) {
            const cell = board[r][c];
            const div = gridElement.children[r * boardWidth + c];

            if (cell.isMine) {
                if (!cell.isFlagged) {
                    div.classList.add('mine');
                }
            } else {
                if (cell.isFlagged) {
                    div.classList.remove('flagged');
                    div.classList.add('wrong-flag');
                }
            }
        }
    }
}

/* ==========================================================================
   ARAYÜZ KONTROLLERİ VE BUTON OLAYLARI
   ========================================================================== */

// Zorluk Seçimi
diffButtons.forEach(btn => {
    btn.addEventListener('click', (e) => {
        diffButtons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        
        const diff = btn.dataset.difficulty;
        currentDifficulty = diff;

        if (diff === 'custom') {
            customSettings.classList.remove('hidden');
        } else {
            customSettings.classList.add('hidden');
            boardWidth = PRESETS[diff].width;
            boardHeight = PRESETS[diff].height;
            totalMines = PRESETS[diff].mines;
            initGame();
        }
        playSynthSound('click');
    });
});

// Özel Zorluk Uygulama
applyCustomBtn.addEventListener('click', () => {
    let w = parseInt(document.getElementById('custom-width').value);
    let h = parseInt(document.getElementById('custom-height').value);
    let m = parseInt(document.getElementById('custom-mines').value);

    // Sınırlandırma ve Güvenlik Kontrolleri
    w = Math.max(9, Math.min(30, w));
    h = Math.max(9, Math.min(24, h));
    
    const maxMines = Math.floor((w * h) * 0.7); // Hücrelerin en fazla %70'i mayın olabilir
    m = Math.max(5, Math.min(maxMines, m));

    // Inputları güncelle
    document.getElementById('custom-width').value = w;
    document.getElementById('custom-height').value = h;
    document.getElementById('custom-mines').value = m;

    boardWidth = w;
    boardHeight = h;
    totalMines = m;

    initGame();
    playSynthSound('click');
});

// Gülen Yüz Butonu (Yeniden Başlat)
faceBtn.addEventListener('click', () => {
    initGame();
    playSynthSound('click');
});

// Ses Butonu
soundBtn.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    const soundIcon = soundBtn.querySelector('.sound-icon');
    const soundText = soundBtn.querySelector('.btn-text');
    
    if (soundEnabled) {
        soundIcon.innerText = "🔊";
        soundText.innerText = "Ses Açık";
        initAudio();
    } else {
        soundIcon.innerText = "🔇";
        soundText.innerText = "Ses Kapalı";
    }
    playSynthSound('click');
});

// Tema Butonu
themeBtn.addEventListener('click', () => {
    // Önceki temayı kaldır
    document.body.classList.remove(THEMES[currentThemeIndex]);
    
    // Temayı döngüsel artır
    currentThemeIndex = (currentThemeIndex + 1) % THEMES.length;
    
    // Yeni temayı ekle
    const newTheme = THEMES[currentThemeIndex];
    if (newTheme !== 'theme-cyan') {
        document.body.classList.add(newTheme);
    }

    themeBtn.querySelector('.btn-text').innerText = THEME_NAMES[newTheme];
    playSynthSound('click');
});

// İstatistikleri Sıfırlama
resetStatsBtn.addEventListener('click', () => {
    if (confirm("Tüm en iyi dereceleri sıfırlamak istediğinize emin misiniz?")) {
        localStorage.removeItem('best_easy');
        localStorage.removeItem('best_medium');
        localStorage.removeItem('best_hard');
        updateScoreboard();
        playSynthSound('explosion');
    }
});

// Sayfa Yüklendiğinde Başlangıç
updateScoreboard();
initGame();
