import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import {
  getFirestore,
  collection,
  doc,
  setDoc,
  deleteDoc,
  getDocs
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

/* =========================================================
   CONFIGURAÇÃO FIREBASE
========================================================= */

const firebaseConfig = {
  apiKey: "SUA_API_KEY",
  authDomain: "SEU_PROJETO.firebaseapp.com",
  projectId: "SEU_PROJECT_ID",
  storageBucket: "SEU_PROJETO.firebasestorage.app",
  messagingSenderId: "SEU_SENDER_ID",
  appId: "SEU_APP_ID"
};

const LOCAL_KEY = "detetive_cases_v1";
const COLLECTION_NAME = "detective_cases";

let db = null;
let firebaseReady = false;

/* =========================================================
   ESTADO DA APLICAÇÃO
========================================================= */

const state = {
  cases: [],
  activeCaseId: null,
  activeChapterIndex: 0,
  editingCaseId: null,
  editingCharacterId: null,
  editingClueId: null
};

/* =========================================================
   ELEMENTOS
========================================================= */

const $ = id => document.getElementById(id);

const elements = {
  caseList: $("caseList"),
  caseCount: $("caseCount"),
  emptyState: $("emptyState"),
  caseWorkspace: $("caseWorkspace"),

  activeCaseTitle: $("activeCaseTitle"),
  activeCaseMeta: $("activeCaseMeta"),

  chapterIndicator: $("chapterIndicator"),
  chapterHeading: $("chapterHeading"),
  chapterContent: $("chapterContent"),

  charactersGrid: $("charactersGrid"),
  cluesGrid: $("cluesGrid"),

  caseModal: $("caseModal"),
  toast: $("toast"),

  pdfInput: $("pdfInput"),
  storageLabel: $("storageLabel"),

  addCharForm: $("addCharForm"),
  addClueForm: $("addClueForm"),

  solutionResult: $("solutionResult")
};

/* =========================================================
   UTILITÁRIOS
========================================================= */

function uid() {
  return crypto.randomUUID?.() ||
    `id_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function notify(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add("show");

  clearTimeout(notify.timer);

  notify.timer = setTimeout(() => {
    elements.toast.classList.remove("show");
  }, 3200);
}

function getActiveCase() {
  return state.cases.find(c => c.id === state.activeCaseId);
}

function formatDate(date) {
  return new Date(date).toLocaleDateString("pt-BR");
}

function safeImage(src) {
  if (typeof src !== "string") return "";

  if (
    src.startsWith("data:image/svg+xml") ||
    src.startsWith("data:image/png") ||
    src.startsWith("data:image/jpeg")
  ) {
    return src;
  }

  return "";
}

/* =========================================================
   FIREBASE E ARMAZENAMENTO
========================================================= */

function updateStorageStatus(connected, message) {
  elements.storageLabel.textContent = message;

  const button = $("btnStorageStatus");

  if (button) {
    button.classList.toggle("connected", connected);
    button.classList.toggle("disconnected", !connected);
  }
}

function saveLocal() {
  localStorage.setItem(LOCAL_KEY, JSON.stringify(state.cases));
}

async function saveCloud(caseData) {
  if (!firebaseReady || !db) return false;

  try {
    await setDoc(
      doc(db, COLLECTION_NAME, caseData.id),
      caseData
    );

    return true;
  } catch (error) {
    console.error("Erro ao salvar na nuvem:", error);
    updateStorageStatus(false, "Erro na sincronização");
    return false;
  }
}

async function persistCase(caseData) {
  saveLocal();

  if (firebaseReady) {
    const success = await saveCloud(caseData);

    if (success) {
      updateStorageStatus(true, "Firebase conectado");
    }
  }
}

async function initFirebase() {
  try {
    const app = initializeApp(firebaseConfig);
    db = getFirestore(app);

    const snapshot = await getDocs(
      collection(db, COLLECTION_NAME)
    );

    const cloudCases = snapshot.docs.map(item => ({
      ...item.data(),
      id: item.id
    }));

    const localCases = JSON.parse(
      localStorage.getItem(LOCAL_KEY) || "[]"
    );

    const merged = new Map();

    localCases.forEach(c => merged.set(c.id, c));
    cloudCases.forEach(c => merged.set(c.id, c));

    state.cases = Array.from(merged.values());

    firebaseReady = true;

    saveLocal();

    updateStorageStatus(true, "Firebase conectado");

    renderAll();
  } catch (error) {
    console.warn("Firebase indisponível:", error);

    firebaseReady = false;

    state.cases = JSON.parse(
      localStorage.getItem(LOCAL_KEY) || "[]"
    );

    updateStorageStatus(false, "Modo local");

    renderAll();
  }
}

/* =========================================================
   CAPÍTULOS
========================================================= */

function splitStoryIntoChapters(story = "") {
  const text = String(story).trim();

  if (!text) {
    return [{
      id: uid(),
      title: "Registro inicial",
      content: "Nenhum relato foi registrado."
    }];
  }

  const lines = text.split(/\r?\n/);

  const chapters = [];
  let currentTitle = "";
  let currentContent = [];

  const headingRegex =
    /^(cap[ií]tulo\s+\w+|ato\s+[ivxlcdm]+|parte\s+\w+|pr[oó]logo|ep[ií]logo|introdu[cç][aã]o)\s*[:—-]?\s*(.*)$/i;

  function pushChapter() {
    const content = currentContent.join("\n").trim();

    if (content || currentTitle) {
      chapters.push({
        id: uid(),
        title: currentTitle || `Capítulo ${chapters.length + 1}`,
        content
      });
    }
  }

  for (const line of lines) {
    const match = line.trim().match(headingRegex);

    if (match) {
      pushChapter();

      currentTitle = `${match[1]} ${match[2]}`.trim();
      currentContent = [];
    } else {
      currentContent.push(line);
    }
  }

  pushChapter();

  if (chapters.length === 0) {
    return [{
      id: uid(),
      title: "História completa",
      content: text
    }];
  }

  return chapters;
}

/* =========================================================
   RETRATOS
========================================================= */

function generateDrawingPortrait(name, style = "noir") {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(word => word[0].toUpperCase())
    .join("");

  const backgrounds = {
    noir: "#17191f",
    comic: "#34302a",
    sketch: "#d8d0bd"
  };

  const foregrounds = {
    noir: "#d8c9a7",
    comic: "#f0c35d",
    sketch: "#35312b"
  };

  const bg = backgrounds[style] || backgrounds.noir;
  const fg = foregrounds[style] || foregrounds.noir;

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="400" height="480" viewBox="0 0 400 480">
      <rect width="400" height="480" fill="${bg}"/>
      <circle cx="200" cy="150" r="90" fill="${fg}" opacity=".12"/>
      <path d="M65 480 Q70 300 200 300 Q330 300 335 480" fill="${fg}" opacity=".18"/>
      <circle cx="200" cy="170" r="65" fill="${fg}" opacity=".25"/>
      <text x="200" y="205" font-family="Georgia,serif" font-size="62" text-anchor="middle" fill="${fg}">${escapeHTML(initials)}</text>
      <path d="M20 20 H380 V460 H20 Z" fill="none" stroke="${fg}" stroke-opacity=".4" stroke-width="2"/>
      <text x="200" y="435" font-family="Georgia,serif" font-size="16" text-anchor="middle" fill="${fg}">ARQUIVO CONFIDENCIAL</text>
    </svg>
  `;

  return "data:image/svg+xml;charset=UTF-8," +
    encodeURIComponent(svg);
}

/* =========================================================
   RENDERIZAÇÃO GERAL
========================================================= */

function renderAll() {
  renderCaseList();
  renderWorkspace();
}

function renderCaseList() {
  elements.caseList.innerHTML = "";

  elements.caseCount.textContent =
    `${state.cases.length} ${state.cases.length === 1 ? "caso" : "casos"}`;

  if (!state.cases.length) {
    elements.caseList.innerHTML = `
      <div class="sidebar-empty">
        Nenhum arquivo registrado.
      </div>
    `;
    return;
  }

  state.cases.forEach(c => {
    const button = document.createElement("button");

    button.type = "button";

    button.className =
      "case-list-item" +
      (c.id === state.activeCaseId ? " active" : "");

    button.innerHTML = `
      <span class="case-list-icon">▤</span>
      <span class="case-list-info">
        <strong>${escapeHTML(c.title)}</strong>
        <small>${escapeHTML(c.culprit ? "Caso registrado" : "Em investigação")}</small>
      </span>
    `;

    button.addEventListener("click", () => {
      state.activeCaseId = c.id;
      state.activeChapterIndex = 0;
      renderAll();
    });

    elements.caseList.appendChild(button);
  });
}

function renderWorkspace() {
  const c = getActiveCase();

  if (!c) {
    elements.emptyState.classList.remove("hidden");
    elements.caseWorkspace.classList.add("hidden");
    return;
  }

  elements.emptyState.classList.add("hidden");
  elements.caseWorkspace.classList.remove("hidden");

  elements.activeCaseTitle.textContent = c.title;

  elements.activeCaseMeta.textContent =
    `Aberto em ${formatDate(c.createdAt)} • ${c.characters.length} personagens • ${c.clues.length} evidências`;

  renderStoryTab();
  renderCharacters();
  renderClues();
}

/* =========================================================
   HISTÓRIA
========================================================= */

function getChapters(c) {
  if (!Array.isArray(c.chapters) || !c.chapters.length) {
    c.chapters = splitStoryIntoChapters(c.story || "");
  }

  return c.chapters;
}

function renderStoryTab() {
  const c = getActiveCase();

  if (!c) return;

  const chapters = getChapters(c);

  state.activeChapterIndex = Math.max(
    0,
    Math.min(state.activeChapterIndex, chapters.length - 1)
  );

  const chapter = chapters[state.activeChapterIndex];

  elements.chapterIndicator.textContent =
    `CAPÍTULO ${state.activeChapterIndex + 1} / ${chapters.length}`;

  elements.chapterHeading.textContent = chapter.title;

  elements.chapterContent.textContent = chapter.content;

  $("btnPrevChapter").disabled =
    state.activeChapterIndex === 0;

  $("btnNextChapter").disabled =
    state.activeChapterIndex >= chapters.length - 1;
}

/* =========================================================
   PERSONAGENS
========================================================= */

function renderCharacters() {
  const c = getActiveCase();

  if (!c) return;

  elements.charactersGrid.innerHTML = "";

  if (!c.characters.length) {
    elements.charactersGrid.innerHTML =
      `<p class="empty-message">Nenhum personagem cadastrado.</p>`;
    return;
  }

  c.characters.forEach(character => {
    const card = document.createElement("article");

    card.className = "character-card";

    const image = safeImage(character.portrait);

    card.innerHTML = `
      <div class="character-portrait">
        ${image
          ? `<img src="${image}" alt="Retrato de ${escapeHTML(character.name)}">`
          : `<div class="portrait-placeholder">${escapeHTML(character.name.slice(0, 1))}</div>`
        }
      </div>

      <div class="character-info">
        <span class="section-eyebrow">${escapeHTML(character.role || "PERSONAGEM")}</span>
        <h4>${escapeHTML(character.name)}</h4>
        <p>${escapeHTML(character.bio || "Sem observações registradas.")}</p>
      </div>

      <div class="card-actions">
        <button type="button" class="small" data-action="edit">Editar</button>
        <button type="button" class="small danger" data-action="delete">Excluir</button>
      </div>
    `;

    card.querySelector('[data-action="edit"]').onclick = () =>
      editCharacter(character.id);

    card.querySelector('[data-action="delete"]').onclick = () =>
      deleteCharacter(character.id);

    elements.charactersGrid.appendChild(card);
  });
}

function openCharacterForm(character = null) {
  state.editingCharacterId = character?.id || null;

  $("charNameInput").value = character?.name || "";
  $("charRoleInput").value = character?.role || "";
  $("charStyleInput").value = character?.style || "noir";
  $("charBioInput").value = character?.bio || "";

  $("btnSaveChar").textContent =
    character ? "Salvar Alterações" : "Salvar Personagem";

  elements.addCharForm.classList.remove("hidden");

  $("charNameInput").focus();
}

function editCharacter(id) {
  const c = getActiveCase();
  const character = c.characters.find(item => item.id === id);

  if (character) openCharacterForm(character);
}

async function deleteCharacter(id) {
  if (!confirm("Deseja excluir este personagem?")) return;

  const c = getActiveCase();

  c.characters = c.characters.filter(item => item.id !== id);

  await persistCase(c);

  renderAll();
  notify("Personagem excluído.");
}

async function saveCharacter() {
  const c = getActiveCase();

  if (!c) return;

  const name = $("charNameInput").value.trim();

  if (!name) {
    notify("Informe o nome do personagem.");
    return;
  }

  const id = state.editingCharacterId;

  const existing = c.characters.find(item => item.id === id);

  const character = {
    id: id || uid(),
    name,
    role: $("charRoleInput").value.trim(),
    style: $("charStyleInput").value,
    bio: $("charBioInput").value.trim(),
    portrait: existing?.portrait ||
      generateDrawingPortrait(name, $("charStyleInput").value)
  };

  if (existing) {
    Object.assign(existing, character);
  } else {
    c.characters.push(character);
  }

  await persistCase(c);

  elements.addCharForm.classList.add("hidden");

  state.editingCharacterId = null;

  renderAll();
  notify("Personagem salvo com sucesso.");
}

/* =========================================================
   EVIDÊNCIAS
========================================================= */

function renderClues() {
  const c = getActiveCase();

  if (!c) return;

  elements.cluesGrid.innerHTML = "";

  if (!c.clues.length) {
    elements.cluesGrid.innerHTML =
      `<p class="empty-message">Nenhuma evidência registrada.</p>`;
    return;
  }

  c.clues.forEach(clue => {
    const card = document.createElement("article");

    card.className =
      "clue-card" + (clue.analyzed ? " analyzed" : "");

    card.innerHTML = `
      <div class="clue-info">
        <span class="section-eyebrow">${escapeHTML(clue.place || "LOCAL NÃO INFORMADO")}</span>
        <h4>${escapeHTML(clue.title)}</h4>
        <p>${escapeHTML(clue.description || "Sem descrição.")}</p>
      </div>

      <div class="clue-status">
        ${clue.analyzed ? "ANALISADA" : "PENDENTE"}
      </div>

      <div class="card-actions">
        <button type="button" class="small" data-action="toggle">
          ${clue.analyzed ? "Desmarcar" : "Marcar analisada"}
        </button>

        <button type="button" class="small" data-action="edit">Editar</button>

        <button type="button" class="small danger" data-action="delete">
          Excluir
        </button>
      </div>
    `;

    card.querySelector('[data-action="toggle"]').onclick = () =>
      toggleClue(clue.id);

    card.querySelector('[data-action="edit"]').onclick = () =>
      editClue(clue.id);

    card.querySelector('[data-action="delete"]').onclick = () =>
      deleteClue(clue.id);

    elements.cluesGrid.appendChild(card);
  });
}

function openClueForm(clue = null) {
  state.editingClueId = clue?.id || null;

  $("clueTitleInput").value = clue?.title || "";
  $("cluePlaceInput").value = clue?.place || "";
  $("clueDescInput").value = clue?.description || "";

  $("btnSaveClue").textContent =
    clue ? "Salvar Alterações" : "Registrar Evidência";

  elements.addClueForm.classList.remove("hidden");

  $("clueTitleInput").focus();
}

function editClue(id) {
  const c = getActiveCase();
  const clue = c.clues.find(item => item.id === id);

  if (clue) openClueForm(clue);
}

async function saveClue() {
  const c = getActiveCase();

  if (!c) return;

  const title = $("clueTitleInput").value.trim();

  if (!title) {
    notify("Informe o título da evidência.");
    return;
  }

  const id = state.editingClueId;
  const existing = c.clues.find(item => item.id === id);

  const clue = {
    id: id || uid(),
    title,
    place: $("cluePlaceInput").value.trim(),
    description: $("clueDescInput").value.trim(),
    analyzed: existing?.analyzed || false
  };

  if (existing) {
    Object.assign(existing, clue);
  } else {
    c.clues.push(clue);
  }

  await persistCase(c);

  elements.addClueForm.classList.add("hidden");
  state.editingClueId = null;

  renderAll();
  notify("Evidência registrada.");
}

async function toggleClue(id) {
  const c = getActiveCase();
  const clue = c.clues.find(item => item.id === id);

  if (!clue) return;

  clue.analyzed = !clue.analyzed;

  await persistCase(c);

  renderClues();
}

async function deleteClue(id) {
  if (!confirm("Deseja excluir esta evidência?")) return;

  const c = getActiveCase();

  c.clues = c.clues.filter(item => item.id !== id);

  await persistCase(c);

  renderAll();
  notify("Evidência excluída.");
}

/* =========================================================
   MODAL DE CASOS
========================================================= */

function openCaseModal(caseData = null) {
  state.editingCaseId = caseData?.id || null;

  $("caseModalTitle").textContent =
    caseData ? "Editar Caso" : "Novo Caso";

  $("modalCaseTitle").value = caseData?.title || "";
  $("modalCaseCulprit").value = caseData?.culprit || "";
  $("modalCaseStory").value = caseData?.story || "";

  $("modalCaseChars").value = (caseData?.characters || [])
    .map(c => `${c.name} | ${c.role} | ${c.bio}`)
    .join("\n");

  $("modalCaseClues").value = (caseData?.clues || [])
    .map(c => `${c.title} | ${c.place} | ${c.description}`)
    .join("\n");

  $("modalCaseSolutionNotes").value =
    caseData?.solutionNotes || "";

  elements.caseModal.classList.add("open");
}

function closeCaseModal() {
  elements.caseModal.classList.remove("open");
  state.editingCaseId = null;
}

function parseCharacters(text, previous = []) {
  return text.split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean)
    .map(line => {
      const [name, role = "", bio = ""] =
        line.split("|").map(part => part.trim());

      const existing = previous.find(
        c => c.name.toLowerCase() === name.toLowerCase()
      );

      return {
        id: existing?.id || uid(),
        name,
        role,
        bio,
        style: existing?.style || "noir",
        portrait: existing?.portrait ||
          generateDrawingPortrait(name, "noir")
      };
    });
}

function parseClues(text, previous = []) {
  return text.split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean)
    .map(line => {
      const [title, place = "", description = ""] =
        line.split("|").map(part => part.trim());

      const existing = previous.find(
        c => c.title.toLowerCase() === title.toLowerCase()
      );

      return {
        id: existing?.id || uid(),
        title,
        place,
        description,
        analyzed: existing?.analyzed || false
      };
    });
}

async function saveCaseFromModal() {
  const title = $("modalCaseTitle").value.trim();

  if (!title) {
    notify("Informe o título do caso.");
    return;
  }

  const old = state.cases.find(
    c => c.id === state.editingCaseId
  );

  const story = $("modalCaseStory").value.trim();

  const caseData = {
    id: old?.id || uid(),
    title,
    culprit: $("modalCaseCulprit").value.trim(),
    story,
    chapters: splitStoryIntoChapters(story),
    characters: parseCharacters(
      $("modalCaseChars").value,
      old?.characters || []
    ),
    clues: parseClues(
      $("modalCaseClues").value,
      old?.clues || []
    ),
    solutionNotes: $("modalCaseSolutionNotes").value.trim(),
    createdAt: old?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    accusation: old?.accusation || null
  };

  if (old) {
    const index = state.cases.findIndex(c => c.id === old.id);
    state.cases[index] = caseData;
  } else {
    state.cases.unshift(caseData);
  }

  state.activeCaseId = caseData.id;
  state.activeChapterIndex = 0;

  await persistCase(caseData);

  closeCaseModal();
  renderAll();

  notify(old ? "Caso atualizado." : "Novo caso criado.");
}

async function deleteActiveCase() {
  const c = getActiveCase();

  if (!c) return;

  if (!confirm(`Deseja excluir o caso "${c.title}"?`)) {
    return;
  }

  state.cases = state.cases.filter(item => item.id !== c.id);

  if (firebaseReady) {
    try {
      await deleteDoc(doc(db, COLLECTION_NAME, c.id));
    } catch (error) {
      console.error(error);
      notify("Excluído localmente, mas houve erro na nuvem.");
    }
  }

  state.activeCaseId = state.cases[0]?.id || null;
  state.activeChapterIndex = 0;

  saveLocal();
  renderAll();

  notify("Caso excluído.");
}

/* =========================================================
   CAPÍTULOS: ADICIONAR E NAVEGAR
========================================================= */

async function addChapter() {
  const c = getActiveCase();

  if (!c) return;

  const title = prompt("Título do novo capítulo:");

  if (!title?.trim()) return;

  const content = prompt("Conteúdo do capítulo:");

  c.chapters = getChapters(c);

  c.chapters.push({
    id: uid(),
    title: title.trim(),
    content: content?.trim() || ""
  });

  state.activeChapterIndex = c.chapters.length - 1;

  await persistCase(c);

  renderAll();
}

/* =========================================================
   SOLUÇÃO
========================================================= */

async function verifySolution() {
  const c = getActiveCase();

  if (!c) return;

  const accused = $("accusedInput").value.trim();
  const deduction = $("deductionInput").value.trim();

  if (!accused) {
    notify("Informe quem você acusa.");
    return;
  }

  if (!deduction) {
    notify("Apresente sua fundamentação.");
    return;
  }

  c.accusation = {
    accused,
    deduction,
    date: new Date().toISOString()
  };

  const correct =
    c.culprit.trim().toLowerCase() === accused.toLowerCase();

  elements.solutionResult.classList.remove("correct", "incorrect");

  if (correct) {
    elements.solutionResult.classList.add("correct");

    elements.solutionResult.innerHTML = `
      <h3>✓ Caso solucionado!</h3>
      <p>Sua acusação está correta.</p>
      <p>${escapeHTML(c.solutionNotes || "A investigação foi concluída com sucesso.")}</p>
    `;
  } else {
    elements.solutionResult.classList.add("incorrect");

    elements.solutionResult.innerHTML = `
      <h3>✕ Acusação incorreta</h3>
      <p>As evidências ainda não apontam para essa conclusão.</p>
      <p>Revise os depoimentos e as pistas antes de tentar novamente.</p>
    `;
  }

  await persistCase(c);
}

/* =========================================================
   IMPORTAÇÃO DE PDF
========================================================= */

function parsePdfTextToCase(text) {
  const lines = text
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean);

  const characters = [];
  const clues = [];

  let culprit = "";
  let solutionNotes = "";

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    const characterMatch = line.match(
      /^(personagem|suspeito|testemunha|v[ií]tima|detetive)\s*:\s*(.+)$/i
    );

    const clueMatch = line.match(
      /^(pista|evid[eê]ncia|prova)\s*:\s*(.+)$/i
    );

    const culpritMatch = line.match(
      /^(culpado|assassino|criminoso)\s*:\s*(.+)$/i
    );

    if (characterMatch) {
      characters.push({
        id: uid(),
        name: characterMatch[2],
        role: characterMatch[1],
        bio: "",
        style: "noir",
        portrait: generateDrawingPortrait(characterMatch[2], "noir")
      });
    }

    if (clueMatch) {
      clues.push({
        id: uid(),
        title: clueMatch[2],
        place: "",
        description: "",
        analyzed: false
      });
    }

    if (culpritMatch) {
      culprit = culpritMatch[2];
    }

    if (/^(solu[cç][aã]o|explica[cç][aã]o final)\s*:/i.test(line)) {
      solutionNotes = lines.slice(i + 1).join("\n");
    }
  }

  const title = lines[0]?.slice(0, 100) || "Caso importado";

  return {
    id: uid(),
    title,
    culprit,
    story: text,
    chapters: splitStoryIntoChapters(text),
    characters,
    clues,
    solutionNotes,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    accusation: null
  };
}

async function handlePdfUpload(file) {
  if (!file) return;

  if (file.type !== "application/pdf") {
    notify("Selecione um arquivo PDF válido.");
    return;
  }

  if (!window.pdfjsLib) {
    notify("Biblioteca PDF.js não carregada.");
    return;
  }

  try {
    notify("Lendo documento PDF...");

    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
      "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

    const buffer = await file.arrayBuffer();

    const pdf = await window.pdfjsLib.getDocument({
      data: buffer
    }).promise;

    const pages = [];

    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();

      let previousY = null;
      let pageText = "";

      for (const item of content.items) {
        const y = item.transform?.[5];

        if (previousY !== null && Math.abs(y - previousY) > 4) {
          pageText += "\n";
        }

        pageText += item.str + " ";

        previousY = y;
      }

      pages.push(pageText);
    }

    const text = pages.join("\n\n").trim();

    if (!text) {
      notify("Não foi possível extrair texto deste PDF.");
      return;
    }

    const imported = parsePdfTextToCase(text);

    state.cases.unshift(imported);
    state.activeCaseId = imported.id;
    state.activeChapterIndex = 0;

    await persistCase(imported);

    renderAll();

    notify("Dossiê importado com sucesso!");

  } catch (error) {
    console.error("Erro na importação:", error);
    notify("Não foi possível ler o PDF.");
  } finally {
    elements.pdfInput.value = "";
  }
}

/* =========================================================
   ABAS
========================================================= */

function switchTab(tab) {
  document.querySelectorAll(".tab-btn").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.tab === tab
    );
  });

  document.querySelectorAll("#caseWorkspace .panel").forEach(panel => {
    panel.classList.add("hidden");
  });

  const target = $(`tab-${tab}`);

  if (target) target.classList.remove("hidden");
}

/* =========================================================
   EVENTOS
========================================================= */

function bindEvents() {
  $("btnNewCase").onclick = () => openCaseModal();
  $("btnEmptyNewCase").onclick = () => openCaseModal();

  $("btnEditCase").onclick = () => {
    const c = getActiveCase();
    if (c) openCaseModal(c);
  };

  $("btnDeleteCase").onclick = deleteActiveCase;

  $("btnCloseCaseModal").onclick = closeCaseModal;
  $("btnCancelCaseModal").onclick = closeCaseModal;
  $("btnSaveCaseModal").onclick = saveCaseFromModal;

  elements.caseModal.addEventListener("click", event => {
    if (event.target === elements.caseModal) {
      closeCaseModal();
    }
  });

  $("btnPrevChapter").onclick = () => {
    if (state.activeChapterIndex > 0) {
      state.activeChapterIndex--;
      renderStoryTab();
    }
  };

  $("btnNextChapter").onclick = () => {
    const c = getActiveCase();

    if (c && state.activeChapterIndex < getChapters(c).length - 1) {
      state.activeChapterIndex++;
      renderStoryTab();
    }
  };

  $("btnAddChapter").onclick = addChapter;

  $("btnOpenAddChar").onclick = () => openCharacterForm();

  $("btnCancelChar").onclick = () => {
    elements.addCharForm.classList.add("hidden");
    state.editingCharacterId = null;
  };

  $("btnSaveChar").onclick = saveCharacter;

  $("btnOpenAddClue").onclick = () => openClueForm();

  $("btnCancelClue").onclick = () => {
    elements.addClueForm.classList.add("hidden");
    state.editingClueId = null;
  };

  $("btnSaveClue").onclick = saveClue;

  $("btnVerifySolution").onclick = verifySolution;

  elements.pdfInput.addEventListener("change", event => {
    handlePdfUpload(event.target.files[0]);
  });

  document.querySelectorAll(".tab-btn").forEach(button => {
    button.addEventListener("click", () => {
      switchTab(button.dataset.tab);
    });
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      closeCaseModal();
    }
  });
}

/* =========================================================
   INICIALIZAÇÃO
========================================================= */

async function init() {
  bindEvents();

  state.cases = JSON.parse(
    localStorage.getItem(LOCAL_KEY) || "[]"
  );

  if (state.cases.length) {
    state.activeCaseId = state.cases[0].id;
  }

  renderAll();

  await initFirebase();
}

init();