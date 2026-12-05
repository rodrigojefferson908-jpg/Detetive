import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  deleteDoc,
  getDocs
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyB_FXEqDdBO_uVXwOaZ9aLb_ugvBirrtss",
  authDomain: "detetive-25e68.firebaseapp.com",
  projectId: "detetive-25e68",
  storageBucket: "detetive-25e68.firebasestorage.app",
  messagingSenderId: "858442276672",
  appId: "1:858442276672:web:d2aa20416ea9ac367de4a5"
};

if (window.pdfjsLib) {
  pdfjsLib.GlobalWorkerOptions.workerSrc =
    "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
}

const LOCAL_CASES_KEY = "detetive_cases_v1";
const COLLECTION_NAME = "detective_cases";

let db = null;
let cloudConnected = false;

let state = {
  cases: [],
  activeCaseId: null,
  activeChapterIndex: 0,
  editingCaseId: null
};

const $ = (id) => document.getElementById(id);

function showToast(msg) {
  const toast = $("toast");
  toast.textContent = msg;
  toast.classList.add("show");
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => toast.classList.remove("show"), 2800);
}

function escapeHtml(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function setCloudStatus(connected, text) {
  cloudConnected = connected;
  const pill = $("btnStorageStatus");
  const label = $("storageLabel");
  pill.classList.toggle("cloud", connected);
  label.textContent = text;
}

function initFirebase() {
  try {
    const app = initializeApp(firebaseConfig);
    db = getFirestore(app);
    setCloudStatus(true, "Firebase Conectado");
  } catch (err) {
    console.error("Erro ao iniciar Firebase:", err);
    setCloudStatus(false, "Modo Local (Offline)");
  }
}

function generateDrawingPortrait(name = "Suspeito", style = "noir") {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const h = Math.abs(hash);

  const skinTones = ["#f2cbb0", "#e0ac84", "#c6865c", "#8d5536", "#5e3824"];
  const hairColors = ["#1c1d24", "#4a3222", "#7c5334", "#c99e48", "#8d929e"];
  const bgColors = ["#181c28", "#221b24", "#182422", "#261e17"];

  const skin = skinTones[h % skinTones.length];
  const hair = hairColors[(h >> 3) % hairColors.length];
  const bg = bgColors[(h >> 5) % bgColors.length];
  const hairStyle = h % 4;
  const hasGlasses = (h % 3) === 0;
  const strokeColor = style === "sketch" ? "#cbd5e1" : "#0b0d12";
  const strokeWidth = style === "comic" ? 3.2 : 2.2;

  const glassesSvg = hasGlasses
    ? `<g stroke="${strokeColor}" stroke-width="2" fill="rgba(255,255,255,0.08)">
         <rect x="64" y="76" width="26" height="16" rx="4" />
         <rect x="110" y="76" width="26" height="16" rx="4" />
         <line x1="90" y1="84" x2="110" y2="84" />
       </g>`
    : "";

  let hairSvg = "";
  if (hairStyle === 0) {
    hairSvg = `<path d="M58 76 C58 36, 142 36, 142 76 C136 52, 64 52, 58 76 Z" fill="${hair}" stroke="${strokeColor}" stroke-width="${strokeWidth}" />`;
  } else if (hairStyle === 1) {
    hairSvg = `<path d="M56 86 C54 34, 146 34, 144 86 L138 118 L128 80 C115 58, 85 58, 72 80 L62 118 Z" fill="${hair}" stroke="${strokeColor}" stroke-width="${strokeWidth}" />`;
  } else if (hairStyle === 2) {
    hairSvg = `<path d="M62 72 C64 42, 136 42, 138 72 L134 62 L66 62 Z" fill="${hair}" stroke="${strokeColor}" stroke-width="${strokeWidth}" />`;
  } else {
    hairSvg = `<path d="M58 80 C62 38, 138 38, 142 80 C125 60, 75 60, 58 80 Z" fill="${hair}" stroke="${strokeColor}" stroke-width="${strokeWidth}" />`;
  }

  const noirOverlay = style === "noir"
    ? `<polygon points="0,0 115,0 65,180 0,180" fill="rgba(0,0,0,0.22)" />`
    : "";

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 180">
    <rect width="200" height="180" fill="${bg}" />
    <circle cx="100" cy="86" r="62" fill="rgba(224,159,62,0.08)" />
    <path d="M36 180 C42 138, 72 128, 100 128 C128 128, 158 138, 164 180 Z" fill="#2a3142" stroke="${strokeColor}" stroke-width="${strokeWidth}" />
    <polygon points="100,130 82,180 118,180" fill="#e5e9f0" stroke="${strokeColor}" stroke-width="1.6" />
    <polygon points="100,136 93,165 100,178 107,165" fill="#c83e37" />
    <rect x="86" y="106" width="28" height="26" rx="6" fill="${skin}" stroke="${strokeColor}" stroke-width="${strokeWidth}" />
    <path d="M64 72 C64 46, 136 46, 136 72 C136 102, 118 118, 100 118 C82 118, 64 102, 64 72 Z" fill="${skin}" stroke="${strokeColor}" stroke-width="${strokeWidth}" />
    <circle cx="77" cy="84" r="4.2" fill="${strokeColor}" />
    <circle cx="123" cy="84" r="4.2" fill="${strokeColor}" />
    <circle cx="78.4" cy="82.6" r="1.4" fill="#fff" />
    <circle cx="124.4" cy="82.6" r="1.4" fill="#fff" />
    <line x1="68" y1="73" x2="86" y2="75" stroke="${strokeColor}" stroke-width="2.4" stroke-linecap="round" />
    <line x1="114" y1="75" x2="132" y2="73" stroke="${strokeColor}" stroke-width="2.4" stroke-linecap="round" />
    <path d="M100 82 L96 96 L103 97" fill="none" stroke="${strokeColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
    <path d="M88 105 Q100 111 112 105" fill="none" stroke="${strokeColor}" stroke-width="2.2" stroke-linecap="round" />
    ${glassesSvg}
    ${hairSvg}
    ${noirOverlay}
  </svg>`;

  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

function splitStoryIntoChapters(rawText = "") {
  const cleaned = rawText.replace(/\r\n/g, "\n").trim();
  if (!cleaned) {
    return [{ title: "Capítulo 1", content: "História ainda não preenchida." }];
  }

  const chapterRegex = /(?:^|\n)((?:cap[íi]tulo|ato|parte|epis[óo]dio|cena)\s+[^\n]+)/gi;
  const matches = [...cleaned.matchAll(chapterRegex)];

  if (matches.length >= 2) {
    const chapters = [];
    for (let i = 0; i < matches.length; i++) {
      const start = matches[i].index + (matches[i][0].startsWith("\n") ? 1 : 0);
      const end = i + 1 < matches.length
        ? matches[i + 1].index + (matches[i + 1][0].startsWith("\n") ? 1 : 0)
        : cleaned.length;
      const block = cleaned.slice(start, end).trim();
      const lines = block.split("\n");
      const title = lines.shift().trim();
      const content = lines.join("\n").trim() || block;
      chapters.push({ title, content });
    }
    return chapters;
  }

  const paragraphs = cleaned.split(/\n\s*\n/).filter(Boolean);
  if (paragraphs.length <= 4) {
    return [{ title: "Relato Completo", content: cleaned }];
  }

  const chunkSize = Math.ceil(paragraphs.length / 4);
  const chapters = [];
  for (let i = 0; i < paragraphs.length; i += chunkSize) {
    const idx = Math.floor(i / chunkSize) + 1;
    chapters.push({
      title: `Parte ${idx}`,
      content: paragraphs.slice(i, i + chunkSize).join("\n\n")
    });
  }
  return chapters;
}

function parsePdfTextToCase(fullText, fileName) {
  const lines = fullText.split("\n").map((l) => l.trim()).filter(Boolean);
  const baseTitle = fileName.replace(/\.pdf$/i, "").replace(/[-_]+/g, " ").trim() || "Caso Importado";
  const title = lines[0] && lines[0].length <= 85 ? lines[0] : baseTitle;

  const characters = [];
  const clues = [];
  const seenChars = new Set();
  const seenClues = new Set();

  for (const line of lines) {
    const charMatch = line.match(/^(?:personagem|suspeito|testemunha|v[íi]tima|detetive)\s*[:\-]\s*(.+)$/i);
    if (charMatch) {
      const parts = charMatch[1].split("|").map((s) => s.trim());
      const name = parts[0];
      if (name && !seenChars.has(name.toLowerCase())) {
        seenChars.add(name.toLowerCase());
        characters.push({
          id: crypto.randomUUID(),
          name,
          role: parts[1] || "Envolvido",
          bio: parts[2] || line,
          style: "noir",
          portrait: generateDrawingPortrait(name, "noir")
        });
      }
    }

    const clueMatch = line.match(/^(?:pista|evid[êe]ncia|prova)\s*[:\-]\s*(.+)$/i);
    if (clueMatch) {
      const parts = clueMatch[1].split("|").map((s) => s.trim());
      const cTitle = parts[0];
      if (cTitle && !seenClues.has(cTitle.toLowerCase())) {
        seenClues.add(cTitle.toLowerCase());
        clues.push({
          id: crypto.randomUUID(),
          title: cTitle,
          place: parts[1] || "Cena do Caso",
          description: parts[2] || line,
          found: false
        });
      }
    }
  }

  let culprit = "";
  let solutionNotes = "";
  const solMatch = fullText.match(/(?:solu[çc][ãa]o|culpado|desfecho)\s*[:\-]\s*([^\n]+)/i);
  if (solMatch) {
    culprit = solMatch[1].trim();
    solutionNotes = solMatch[0].trim();
  }

  return {
    title,
    storyText: fullText.trim(),
    characters,
    clues,
    culprit,
    solutionNotes
  };
}

async function handlePdfUpload(event) {
  const file = event.target.files?.[0];
  event.target.value = "";
  if (!file) return;

  if (!window.pdfjsLib) {
    showToast("PDF.js não carregou. Verifique a internet.");
    return;
  }

  try {
    showToast("Lendo arquivo PDF...");
    const buffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
    let extracted = "";

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();
      const pageText = content.items.map((item) => item.str).join(" ");
      extracted += `\n\n${pageText}`;
    }

    const parsed = parsePdfTextToCase(extracted, file.name);
    openCaseModal(null, parsed);
    showToast(`PDF lido (${pdf.numPages} páginas). Revise e salve.`);
  } catch (err) {
    console.error(err);
    showToast("Erro ao ler o arquivo PDF.");
  }
}

function saveLocalCases() {
  localStorage.setItem(LOCAL_CASES_KEY, JSON.stringify(state.cases));
}

async function persistCase(caseObj) {
  const idx = state.cases.findIndex((c) => c.id === caseObj.id);
  if (idx >= 0) {
    state.cases[idx] = caseObj;
  } else {
    state.cases.unshift(caseObj);
  }
  saveLocalCases();

  if (db) {
    try {
      await setDoc(doc(db, COLLECTION_NAME, caseObj.id), caseObj);
      setCloudStatus(true, "Firebase Sincronizado");
    } catch (err) {
      console.error("Erro ao salvar no Firestore:", err);
      setCloudStatus(false, "Local (Erro Firestore)");
      showToast("Salvo no navegador; verifique as regras do Firestore.");
    }
  }
}

async function deleteCase(caseId) {
  state.cases = state.cases.filter((c) => c.id !== caseId);
  saveLocalCases();

  if (db) {
    try {
      await deleteDoc(doc(db, COLLECTION_NAME, caseId));
    } catch (err) {
      console.error("Erro ao excluir no Firestore:", err);
    }
  }

  state.activeCaseId = state.cases[0]?.id || null;
  state.activeChapterIndex = 0;
  renderAll();
  showToast("Caso excluído.");
}

async function loadCases() {
  const rawLocal = localStorage.getItem(LOCAL_CASES_KEY);
  if (rawLocal) {
    try {
      state.cases = JSON.parse(rawLocal) || [];
    } catch {
      state.cases = [];
    }
  }

  if (db) {
    try {
      const snap = await getDocs(collection(db, COLLECTION_NAME));
      const cloudCases = [];
      snap.forEach((docSnap) => cloudCases.push(docSnap.data()));
      if (cloudCases.length) {
        state.cases = cloudCases;
        saveLocalCases();
      }
      setCloudStatus(true, "Firebase Conectado");
    } catch (err) {
      console.error("Erro ao carregar do Firestore:", err);
      setCloudStatus(false, "Local (Regras Firestore)");
    }
  }

  if (state.cases.length && !state.activeCaseId) {
    state.activeCaseId = state.cases[0].id;
  }
  renderAll();
}

function getActiveCase() {
  return state.cases.find((c) => c.id === state.activeCaseId) || null;
}

function renderAll() {
  renderCaseList();
  renderWorkspace();
}

function renderCaseList() {
  const list = $("caseList");
  $("caseCount").textContent = `${state.cases.length} ${state.cases.length === 1 ? "caso" : "casos"}`;

  if (!state.cases.length) {
    list.innerHTML = `<div style="font-size: 0.84rem; color: var(--text-muted); padding: 10px 4px;">Nenhum caso cadastrado ainda.</div>`;
    return;
  }

  list.innerHTML = state.cases.map((c) => {
    const active = c.id === state.activeCaseId ? "active" : "";
    const chCount = (c.chapters || []).length;
    const clueCount = (c.clues || []).length;
    return `
      <div class="case-item ${active}" data-id="${c.id}">
        <div class="case-item-title">${escapeHtml(c.title)}</div>
        <div class="case-item-meta">
          <span>${chCount} ${chCount === 1 ? "parte" : "partes"}</span>
          <span>${clueCount} ${clueCount === 1 ? "pista" : "pistas"}</span>
        </div>
      </div>
    `;
  }).join("");

  list.querySelectorAll(".case-item").forEach((el) => {
    el.addEventListener("click", () => {
      state.activeCaseId = el.dataset.id;
      state.activeChapterIndex = 0;
      $("solutionResult").style.display = "none";
      renderAll();
    });
  });
}

function renderWorkspace() {
  const activeCase = getActiveCase();
  if (!activeCase) {
    $("emptyState").classList.remove("hidden");
    $("caseWorkspace").classList.add("hidden");
    return;
  }

  $("emptyState").classList.add("hidden");
  $("caseWorkspace").classList.remove("hidden");

  $("activeCaseTitle").textContent = activeCase.title;
  $("activeCaseMeta").textContent =
    `${(activeCase.characters || []).length} personagens • ${(activeCase.clues || []).length} pistas`;

  renderStoryTab(activeCase);
  renderCharactersTab(activeCase);
  renderCluesTab(activeCase);
}

function renderStoryTab(activeCase) {
  const chapters = activeCase.chapters && activeCase.chapters.length
    ? activeCase.chapters
    : splitStoryIntoChapters(activeCase.storyText || "");

  if (state.activeChapterIndex >= chapters.length) {
    state.activeChapterIndex = 0;
  }

  const current = chapters[state.activeChapterIndex];
  $("chapterIndicator").textContent = `Parte ${state.activeChapterIndex + 1} de ${chapters.length}`;
  $("chapterHeading").textContent = current.title;
  $("chapterContent").textContent = current.content;

  $("btnPrevChapter").disabled = state.activeChapterIndex === 0;
  $("btnNextChapter").disabled = state.activeChapterIndex >= chapters.length - 1;
}

function renderCharactersTab(activeCase) {
  const grid = $("charactersGrid");
  const chars = activeCase.characters || [];

  if (!chars.length) {
    grid.innerHTML = `<p style="color: var(--text-muted); margin-top: 12px;">Nenhum personagem adicionado neste caso ainda.</p>`;
    return;
  }

  grid.innerHTML = chars.map((ch) => {
    const imgSrc = ch.portrait || generateDrawingPortrait(ch.name, ch.style || "noir");
    return `
      <div class="char-card">
        <div class="portrait-wrap">
          <img src="${imgSrc}" alt="Retrato em desenho de ${escapeHtml(ch.name)}" />
        </div>
        <div class="char-role">${escapeHtml(ch.role || "Envolvido")}</div>
        <div class="char-name">${escapeHtml(ch.name)}</div>
        <div class="char-bio">${escapeHtml(ch.bio || "Sem observações.")}</div>
        <div style="display: flex; gap: 6px; margin-top: auto;">
          <button class="small" data-action="style" data-id="${ch.id}">Trocar Traço</button>
          <button class="small danger" data-action="remove" data-id="${ch.id}">Remover</button>
        </div>
      </div>
    `;
  }).join("");

  grid.querySelectorAll("button[data-action='style']").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const c = getActiveCase();
      if (!c) return;
      const styles = ["noir", "comic", "sketch"];
      const ch = (c.characters || []).find((item) => item.id === btn.dataset.id);
      if (!ch) return;
      const nextStyle = styles[(styles.indexOf(ch.style || "noir") + 1) % styles.length];
      ch.style = nextStyle;
      ch.portrait = generateDrawingPortrait(ch.name, nextStyle);
      await persistCase(c);
      renderCharactersTab(c);
    });
  });

  grid.querySelectorAll("button[data-action='remove']").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const c = getActiveCase();
      if (!c) return;
      c.characters = (c.characters || []).filter((item) => item.id !== btn.dataset.id);
      await persistCase(c);
      renderWorkspace();
    });
  });
}

function renderCluesTab(activeCase) {
  const grid = $("cluesGrid");
  const clues = activeCase.clues || [];

  if (!clues.length) {
    grid.innerHTML = `<p style="color: var(--text-muted); margin-top: 12px;">Nenhuma pista registrada neste caso ainda.</p>`;
    return;
  }

  grid.innerHTML = clues.map((cl) => `
    <div class="clue-card ${cl.found ? "found" : ""}">
      <span class="clue-tag">${cl.found ? "Analisada" : "Nova Pista"}</span>
      <div class="char-name">${escapeHtml(cl.title)}</div>
      <div style="font-size: 0.8rem; color: var(--accent);">${escapeHtml(cl.place || "Local não informado")}</div>
      <div class="char-bio">${escapeHtml(cl.description || "")}</div>
      <div style="display: flex; gap: 6px; margin-top: auto;">
        <button class="small" data-action="toggle" data-id="${cl.id}">${cl.found ? "Desmarcar" : "Marcar Analisada"}</button>
        <button class="small danger" data-action="remove" data-id="${cl.id}">Remover</button>
      </div>
    </div>
  `).join("");

  grid.querySelectorAll("button[data-action='toggle']").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const c = getActiveCase();
      if (!c) return;
      const cl = (c.clues || []).find((item) => item.id === btn.dataset.id);
      if (!cl) return;
      cl.found = !cl.found;
      await persistCase(c);
      renderCluesTab(c);
    });
  });

  grid.querySelectorAll("button[data-action='remove']").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const c = getActiveCase();
      if (!c) return;
      c.clues = (c.clues || []).filter((item) => item.id !== btn.dataset.id);
      await persistCase(c);
      renderWorkspace();
    });
  });
}

function openCaseModal(existingCase = null, prefill = null) {
  state.editingCaseId = existingCase ? existingCase.id : null;
  $("caseModalTitle").textContent = existingCase ? "Editar Caso" : "Novo Caso";

  const src = existingCase || prefill || {};
  $("modalCaseTitle").value = src.title || "";
  $("modalCaseCulprit").value = src.culprit || "";
  $("modalCaseStory").value = src.storyText || "";
  $("modalCaseSolutionNotes").value = src.solutionNotes || "";

  $("modalCaseChars").value = (src.characters || [])
    .map((ch) => `${ch.name} | ${ch.role || ""} | ${ch.bio || ""}`)
    .join("\n");

  $("modalCaseClues").value = (src.clues || [])
    .map((cl) => `${cl.title} | ${cl.place || ""} | ${cl.description || ""}`)
    .join("\n");

  $("caseModal").classList.add("open");
}

function closeCaseModal() {
  $("caseModal").classList.remove("open");
  state.editingCaseId = null;
}

async function saveCaseFromModal() {
  const title = $("modalCaseTitle").value.trim();
  if (!title) {
    showToast("Informe um título para o caso.");
    return;
  }

  const storyText = $("modalCaseStory").value.trim();
  const chapters = splitStoryIntoChapters(storyText);

  const existing = state.editingCaseId
    ? state.cases.find((c) => c.id === state.editingCaseId)
    : null;

  const parsedChars = $("modalCaseChars").value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, i) => {
      const [name, role, bio] = line.split("|").map((s) => s.trim());
      const prevChar = existing?.characters?.[i];
      const finalName = name || `Personagem ${i + 1}`;
      const style = prevChar?.style || "noir";
      return {
        id: prevChar?.id || crypto.randomUUID(),
        name: finalName,
        role: role || "Envolvido",
        bio: bio || "",
        style,
        portrait: prevChar?.portrait || generateDrawingPortrait(finalName, style)
      };
    });

  const parsedClues = $("modalCaseClues").value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, i) => {
      const [cTitle, place, description] = line.split("|").map((s) => s.trim());
      const prevClue = existing?.clues?.[i];
      return {
        id: prevClue?.id || crypto.randomUUID(),
        title: cTitle || `Pista ${i + 1}`,
        place: place || "Geral",
        description: description || "",
        found: prevClue?.found || false
      };
    });

  const caseObj = {
    id: existing?.id || crypto.randomUUID(),
    title,
    culprit: $("modalCaseCulprit").value.trim(),
    solutionNotes: $("modalCaseSolutionNotes").value.trim(),
    storyText,
    chapters,
    characters: parsedChars,
    clues: parsedClues,
    updatedAt: new Date().toISOString()
  };

  await persistCase(caseObj);
  state.activeCaseId = caseObj.id;
  state.activeChapterIndex = 0;
  closeCaseModal();
  renderAll();
  showToast("Caso salvo.");
}

$("pdfInput").addEventListener("change", handlePdfUpload);
$("btnNewCase").addEventListener("click", () => openCaseModal());
$("btnEmptyNewCase").addEventListener("click", () => openCaseModal());
$("btnCloseCaseModal").addEventListener("click", closeCaseModal);
$("btnCancelCaseModal").addEventListener("click", closeCaseModal);
$("btnSaveCaseModal").addEventListener("click", saveCaseFromModal);

$("btnEditCase").addEventListener("click", () => {
  const c = getActiveCase();
  if (c) openCaseModal(c);
});

$("btnDeleteCase").addEventListener("click", () => {
  const c = getActiveCase();
  if (c && confirm(`Excluir o caso "${c.title}"?`)) {
    deleteCase(c.id);
  }
});

document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    const tab = btn.dataset.tab;
    ["story", "characters", "clues", "solution"].forEach((name) => {
      $(`tab-${name}`).classList.toggle("hidden", name !== tab);
    });
  });
});

$("btnPrevChapter").addEventListener("click", () => {
  if (state.activeChapterIndex > 0) {
    state.activeChapterIndex--;
    renderStoryTab(getActiveCase());
  }
});

$("btnNextChapter").addEventListener("click", () => {
  const c = getActiveCase();
  if (!c) return;
  if (state.activeChapterIndex < (c.chapters || []).length - 1) {
    state.activeChapterIndex++;
    renderStoryTab(c);
  }
});

$("btnAddChapter").addEventListener("click", async () => {
  const c = getActiveCase();
  if (!c) return;
  const chTitle = prompt("Título do novo capítulo/parte:");
  if (!chTitle) return;
  const chText = prompt("Texto da história para este capítulo:");
  if (!chText) return;
  c.chapters = c.chapters || [];
  c.chapters.push({ title: chTitle.trim(), content: chText.trim() });
  c.storyText = (c.storyText ? c.storyText + "\n\n" : "") + `${chTitle.trim()}\n${chText.trim()}`;
  state.activeChapterIndex = c.chapters.length - 1;
  await persistCase(c);
  renderAll();
  showToast("Capítulo adicionado.");
});

$("btnOpenAddChar").addEventListener("click", () => $("addCharForm").classList.remove("hidden"));
$("btnCancelChar").addEventListener("click", () => $("addCharForm").classList.add("hidden"));

$("btnSaveChar").addEventListener("click", async () => {
  const c = getActiveCase();
  const name = $("charNameInput").value.trim();
  if (!c || !name) {
    showToast("Digite o nome do personagem.");
    return;
  }
  const style = $("charStyleInput").value;
  c.characters = c.characters || [];
  c.characters.push({
    id: crypto.randomUUID(),
    name,
    role: $("charRoleInput").value.trim() || "Suspeito",
    bio: $("charBioInput").value.trim(),
    style,
    portrait: generateDrawingPortrait(name, style)
  });
  await persistCase(c);
  $("charNameInput").value = "";
  $("charRoleInput").value = "";
  $("charBioInput").value = "";
  $("addCharForm").classList.add("hidden");
  renderWorkspace();
  showToast("Personagem adicionado.");
});

$("btnOpenAddClue").addEventListener("click", () => $("addClueForm").classList.remove("hidden"));
$("btnCancelClue").addEventListener("click", () => $("addClueForm").classList.add("hidden"));

$("btnSaveClue").addEventListener("click", async () => {
  const c = getActiveCase();
  const title = $("clueTitleInput").value.trim();
  if (!c || !title) {
    showToast("Digite o título da pista.");
    return;
  }
  c.clues = c.clues || [];
  c.clues.push({
    id: crypto.randomUUID(),
    title,
    place: $("cluePlaceInput").value.trim() || "Local do crime",
    description: $("clueDescInput").value.trim(),
    found: false
  });
  await persistCase(c);
  $("clueTitleInput").value = "";
  $("cluePlaceInput").value = "";
  $("clueDescInput").value = "";
  $("addClueForm").classList.add("hidden");
  renderWorkspace();
  showToast("Pista adicionada.");
});

$("btnVerifySolution").addEventListener("click", () => {
  const c = getActiveCase();
  if (!c) return;
  const guess = $("accusedInput").value.trim().toLowerCase();
  const official = (c.culprit || "").trim().toLowerCase();
  const box = $("solutionResult");
  box.style.display = "block";

  if (!official) {
    box.innerHTML = `<strong>Solução oficial não cadastrada neste caso.</strong><p style="color: var(--text-muted); margin-top: 6px;">${escapeHtml(c.solutionNotes || "Edite o caso para preencher o culpado oficial e o desfecho.")}</p>`;
    return;
  }

  const match = guess && (official.includes(guess) || guess.includes(official));
  box.innerHTML = `
    <strong style="color: ${match ? "var(--success)" : "var(--accent)"};">
      ${match ? "Caso Resolvido! Acusação compatível com o culpado." : `Culpado oficial: ${escapeHtml(c.culprit)}`}
    </strong>
    <p style="color: var(--text-muted); margin-top: 8px;">${escapeHtml(c.solutionNotes || "Sem detalhes adicionais.")}</p>
  `;
});

initFirebase();
loadCases();