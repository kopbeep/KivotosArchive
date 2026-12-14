
const DATABASE_PATH = "./blue_archive_database/characters.json";
const DATABASE_FOLDER = "./blue_archive_database/";

const characters = [];

const elements = {
    badge: document.getElementById("database-badge"),
    statusLabel: document.getElementById("database-status-label"),
    message: document.getElementById("database-message"),

    placeholder: document.getElementById("preview-placeholder"),
    intro: document.getElementById("preview-intro"),
    details: document.getElementById("preview-details"),
    previewPortrait: document.getElementById("preview-portrait"),
    imageFallback: document.getElementById("preview-image-fallback"),
    previewIcon: document.getElementById("preview-icon"),

    nameTH: document.getElementById("preview-name-th"),
    nameEN: document.getElementById("preview-name-en"),
    school: document.getElementById("preview-school"),
    club: document.getElementById("preview-club"),
    age: document.getElementById("preview-age"),
    height: document.getElementById("preview-height"),

    randomButton: document.getElementById("random-character-button"),
    dailyNote: document.getElementById("daily-note")
};

// Update database status
function setDatabaseStatus(state, label, message) {
    elements.badge.dataset.state = state;
    elements.statusLabel.textContent = label;
    elements.message.textContent = message;
    elements.message.hidden = state === "success";   // โหลดสำเร็จ = ซ่อนข้อความ ให้เห็นแถบไอคอน
}

// แถบไอคอนนักเรียนวิ่ง 2 แถวสวนทางกัน (สุ่มลำดับทุกครั้งที่เปิดหน้า แบ่งครึ่งให้แต่ละแถว)
const MARQUEE_PX_PER_SEC = 40;   // ความเร็วการวิ่ง (พิกเซลต่อวินาที) ยิ่งมากยิ่งเร็ว
function buildMarquee(list) {
    const icons = list.map(c => c.images?.icon).filter(Boolean);
    for (let i = icons.length - 1; i > 0; i--) {   // สลับลำดับ (Fisher–Yates)
        const j = Math.floor(Math.random() * (i + 1));
        [icons[i], icons[j]] = [icons[j], icons[i]];
    }
    const rows = [icons.filter((_, i) => i % 2 === 0), icons.filter((_, i) => i % 2 === 1)];
    rows.forEach((paths, r) => {
        const row = document.getElementById("marquee-row-" + (r + 1));
        if (!row || !paths.length) return;
        const frag = document.createDocumentFragment();
        for (let k = 0; k < 2; k++) {              // ซ้ำชุดเดิม 2 รอบ เพื่อให้วนต่อกันเนียน
            paths.forEach(p => {
                const img = new Image();
                img.src = getImagePath(p); img.alt = ""; img.decoding = "async"; img.draggable = false;
                frag.appendChild(img);
            });
        }
        row.appendChild(frag);
        const pitch = parseFloat(getComputedStyle(row.parentElement).getPropertyValue("--ic-size")) +
                      parseFloat(getComputedStyle(row.parentElement).getPropertyValue("--ic-gap"));
        row.style.setProperty("--dur", (paths.length * pitch / MARQUEE_PX_PER_SEC).toFixed(1) + "s");
    });
}

// Convert a database image path into a website path
function getImagePath(path) {
    if (!path) return "";

    return DATABASE_FOLDER + path.replace(/^\/+/, "");
}

// Load character portrait
function loadPortrait(path) {
    elements.previewPortrait.hidden = true;
    elements.imageFallback.hidden = false;

    if (!path) {
        elements.imageFallback.textContent = "ไม่มีข้อมูล Portrait";
        return;
    }

    const imagePath = getImagePath(path);

    elements.previewPortrait.onload = () => {
        elements.previewPortrait.hidden = false;
        elements.imageFallback.hidden = true;
    };

    elements.previewPortrait.onerror = () => {
        elements.previewPortrait.hidden = true;
        elements.imageFallback.hidden = false;
        elements.imageFallback.textContent = "ไม่พบไฟล์ Portrait";
    };

    elements.previewPortrait.src = imagePath;
}

// Load character icon
function loadIcon(path) {
    elements.previewIcon.hidden = true;

    if (!path) return;

    elements.previewIcon.onload = () => {
        elements.previewIcon.hidden = false;
    };

    elements.previewIcon.onerror = () => {
        elements.previewIcon.hidden = true;
    };

    elements.previewIcon.src = getImagePath(path);
}

// Display a character
function showCharacter(character) {
    if (!character) return;

    // เปลี่ยนจากสถานะ "??" เป็นแสดงข้อมูลนักเรียน
    elements.placeholder.hidden = true;
    elements.intro.hidden = true;
    elements.details.hidden = false;

    elements.nameTH.textContent =
        character.name?.th || "ไม่ทราบชื่อ";

    elements.nameEN.textContent =
        character.name?.en || "Unknown";

    // หัวข้อ (โรงเรียน/ชมรม/อายุ/ส่วนสูง) อยู่ใน <dt> ของ index.html แล้ว ที่นี่ใส่เฉพาะค่า
    elements.school.textContent = character.school || "ไม่ระบุ";

    elements.club.textContent = character.club || "ไม่ระบุ";

    elements.age.textContent = character.age?.raw || "ไม่ทราบ";

    const height = character.height?.cm;

    elements.height.textContent =
        height != null ? height + " ซม." : "ไม่ทราบ";

    loadPortrait(character.images?.portrait);
    loadIcon(character.images?.icon);
}

// Pick a random character for preview
function showRandomCharacter() {
    if (characters.length === 0) return;

    const randomIndex = Math.floor(Math.random() * characters.length);
    const character = characters[randomIndex];

    showCharacter(character);
    if (window.SFX) SFX.play("sparkle");

    // สุ่มได้วันละครั้ง: จดนักเรียนที่ได้ + วันที่ไว้ ซ่อนปุ่มจนกว่าจะขึ้นวันใหม่
    saveDaily(character);
    lockRandom();
}

/* ---------- นักเรียนประจำวัน: ล็อกทั้งวัน แล้วสุ่มใหม่ได้เมื่อขึ้นวันใหม่ ----------
   จดลง localStorage ของเบราว์เซอร์ { date: "YYYY-MM-DD", id } วันนับตามนาฬิกาเครื่องผู้เล่น (เที่ยงคืนเวลาท้องถิ่น)
   เป็นข้อมูลในเบราว์เซอร์เครื่องนี้ จึงไม่ตามไปเครื่องอื่น และหายถ้าล้างข้อมูลเว็บไซต์ */
const DAILY_KEY = "dailyStudent";

function todayKey() {
    const d = new Date();
    const p = n => String(n).padStart(2, "0");
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}

function saveDaily(character) {
    try {
        localStorage.setItem(DAILY_KEY, JSON.stringify({ date: todayKey(), id: character.id }));
    } catch (e) { /* จดไม่ได้ = ล็อกได้แค่ในหน้านี้จนกว่าจะรีเฟรช */ }
}

// คืนนักเรียนที่ล็อกไว้ของวันนี้ (ไม่มี/คนละวัน/ไม่พบในฐานข้อมูล = null)
function loadDaily() {
    try {
        const d = JSON.parse(localStorage.getItem(DAILY_KEY));
        if (d && d.date === todayKey()) return characters.find(c => c.id === d.id) || null;
    } catch (e) { /* อ่านไม่ได้ = ถือว่ายังไม่ได้สุ่ม */ }
    return null;
}

function lockRandom() {
    elements.randomButton.hidden = true;
    elements.randomButton.disabled = true;
    elements.dailyNote.hidden = false;
}

// ขึ้นวันใหม่: กลับไปหน้า "??" พร้อมปุ่มสุ่ม
function unlockRandom() {
    elements.placeholder.hidden = false;
    elements.intro.hidden = false;
    elements.details.hidden = true;
    elements.previewPortrait.hidden = true;
    elements.imageFallback.hidden = true;
    elements.dailyNote.hidden = true;
    elements.randomButton.hidden = false;
    elements.randomButton.disabled = characters.length === 0;
}

// เช็กว่าข้ามวันหรือยัง (เรียกตอนเที่ยงคืน และตอนกลับมาที่แท็บ เผื่อเครื่องหลับจนตั้งเวลาไม่ทำงาน)
let shownDay = todayKey();
function checkNewDay() {
    if (characters.length === 0 || todayKey() === shownDay) return;
    shownDay = todayKey();
    const saved = loadDaily();
    if (saved) { showCharacter(saved); lockRandom(); } else unlockRandom();
}

function scheduleMidnightCheck() {
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
    setTimeout(() => { checkNewDay(); scheduleMidnightCheck(); }, next - now);
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) checkNewDay(); });
scheduleMidnightCheck();

// Load the database
async function loadDatabase() {
    setDatabaseStatus(
        "loading",
        "กำลังเชื่อมต่อ",
        "กำลังอ่านข้อมูลตัวละคร..."
    );

    try {
        const response = await fetch(DATABASE_PATH);

        if (!response.ok) {
            throw new Error(
                "ไม่สามารถอ่าน characters.json ได้ (HTTP " +
                response.status + ")"
            );
        }

        const data = await response.json();

        if (!Array.isArray(data.characters)) {
            throw new Error(
                "ไม่พบรายการตัวละครในรูปแบบที่ถูกต้อง"
            );
        }

        characters.push(...data.characters);

        buildMarquee(characters);

        setDatabaseStatus(
            "success",
            "เชื่อมต่อสำเร็จ",
            "โหลดข้อมูลตัวละครเรียบร้อยแล้ว"
        );

        // วันนี้สุ่มไปแล้ว → แสดงคนเดิมทันที (ปุ่มซ่อน) · ยังไม่เคยสุ่มวันนี้ → รอให้ผู้ใช้กดปุ่มเอง (แสดง ?? ไว้ก่อน)
        const saved = loadDaily();
        if (saved) {
            showCharacter(saved);
            lockRandom();
        } else {
            elements.randomButton.disabled = false;
        }

    } catch (error) {
        console.error("Database loading error:", error);

        setDatabaseStatus(
            "error",
            "เชื่อมต่อล้มเหลว",
            "เกิดข้อผิดพลาด: " + error.message
        );
    }
}

// Random character button
elements.randomButton.addEventListener(
    "click",
    showRandomCharacter
);

// Start loading
loadDatabase();
