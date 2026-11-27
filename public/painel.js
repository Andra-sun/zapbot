const state = { config: null, dirty: false };
const $ = (id) => document.getElementById(id);

async function api(method, url, body) {
    const opts = { method, headers: { "Content-Type": "application/json" } };
    if (body !== undefined) opts.body = JSON.stringify(body);
    const res = await fetch(url, opts);
    if (!res.ok) throw new Error("Erro " + res.status);
    if (res.status === 401) {
        location.href = "/login.html";
        throw new Error("Sessão expirada");
    }
    if (!res.ok) throw new Error("Erro " + res.status);
    return res.json();
}

const TOAST_BASE =
    "fixed bottom-20 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-lg text-white shadow-lg transition-opacity duration-200 pointer-events-none";

let toastTimer;
function toast(msg, erro = false) {
    const el = $("toast");
    el.textContent = msg;
    el.className = `${TOAST_BASE} opacity-100 ${erro ? "bg-red-600" : "bg-green-600"}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
        el.className = `${TOAST_BASE} opacity-0 bg-green-600`;
    }, 2500);
}

const NOMES_DIA = [
    "Domingo",
    "Segunda",
    "Terça",
    "Quarta",
    "Quinta",
    "Sexta",
    "Sábado",
];

function renderHorario() {
    const h = state.config.horario;
    $("horario-ativo").checked = h.ativo;
    $("horario-detalhes").hidden = !h.ativo;
    $("horario-fuso").value = h.fuso;
    $("horario-msg").value = h.mensagemFora;

    $("horario-dias").innerHTML = h.dias
        .map((d, i) => {
            const invalido = d.ativo && !(d.fim > d.inicio);
            return `
            <div class="flex items-center gap-x-3 gap-y-2 flex-wrap bg-slate-900/60 border border-slate-700/60 rounded-xl px-3 py-2">
                <label class="flex items-center gap-2 w-28 cursor-pointer select-none">
                    <input type="checkbox" data-h="ativo" data-dia="${i}" ${d.ativo ? "checked" : ""} class="accent-green-600 w-4 h-4">
                    <span class="text-sm">${NOMES_DIA[i]}</span>
                </label>
                ${
                    d.ativo
                        ? `<div class="flex items-center gap-2">
                            <input type="time" data-h="inicio" data-dia="${i}" value="${d.inicio}" class="campo !w-28">
                            <span class="text-slate-400 text-sm">às</span>
                            <input type="time" data-h="fim" data-dia="${i}" value="${d.fim}" class="campo !w-28">
                        </div>
                        <span data-erro="${i}" class="text-xs text-red-400" ${invalido ? "" : "hidden"}>O fim deve ser depois do início</span>`
                        : '<span class="text-sm text-slate-500">Fechado</span>'
                }
            </div>`;
        })
        .join("");
}

$("horario-ativo").addEventListener("change", (e) => {
    state.config.horario.ativo = e.target.checked;
    renderHorario();
});

$("horario-fuso").addEventListener("change", (e) => {
    state.config.horario.fuso = e.target.value;
});

$("horario-msg").addEventListener("input", (e) => {
    state.config.horario.mensagemFora = e.target.value;
});

$("horario-dias").addEventListener("change", (e) => {
    if (e.target.dataset.h !== "ativo") return;
    state.config.horario.dias[Number(e.target.dataset.dia)].ativo =
        e.target.checked;
    renderHorario();
});

$("horario-dias").addEventListener("input", (e) => {
    const { h, dia } = e.target.dataset;
    if (h !== "inicio" && h !== "fim") return;
    const d = state.config.horario.dias[Number(dia)];
    d[h] = e.target.value;
    document.querySelector(`[data-erro="${dia}"]`).hidden = d.fim > d.inicio;
});

async function atualizarConexao() {
    const dot = $("cx-dot");
    try {
        const s = await api("GET", "/api/status");

        $("btn-desconectar").hidden = s.status !== "conectado";
        $("cx-qr").hidden = !(s.status === "aguardando_qr" && s.qr);

        if (s.status === "conectado") {
            dot.className = "w-2.5 h-2.5 rounded-full bg-green-500";
            $("cx-texto").textContent = `Conectado ao número +${s.numero}`;
        } else if (s.status === "aguardando_qr") {
            dot.className = "w-2.5 h-2.5 rounded-full bg-amber-400";
            $("cx-texto").textContent =
                "Escaneie o QR Code para conectar o bot.";
            if ($("cx-qr-img").src !== s.qr) $("cx-qr-img").src = s.qr;
        } else {
            dot.className = "w-2.5 h-2.5 rounded-full bg-slate-500";
            $("cx-texto").textContent = "Conectando...";
        }
    } catch {
        dot.className = "w-2.5 h-2.5 rounded-full bg-red-500";
        $("cx-texto").textContent = "Servidor offline";
    }
}

$("btn-desconectar").addEventListener("click", async () => {
    if (
        !confirm(
            "Desconectar o número? Será preciso escanear o QR Code de novo.",
        )
    )
        return;
    try {
        await api("POST", "/api/desconectar");
        toast("Número desconectado");
        atualizarConexao();
    } catch {
        toast("Erro ao desconectar", true);
    }
});

setInterval(atualizarConexao, 3000);
atualizarConexao();

function render() {
    const c = state.config;

    $("modo").value = c.modo;
    $("mensagemInicial").value = c.mensagemInicial || "";
    $("resposta").value = c.respostaModo || "menu";
    $("respostaPadrao").value = c.respostaPadrao || "";
    $("respostaPadrao").hidden = c.respostaModo !== "personalizada";

    const isMenu = c.modo === "menu";
    $("sec-opcoes").hidden = !isMenu;
    $("field-respostaPadrao").hidden = !isMenu;

    renderOpcoes();
    renderHorario();
    renderPreview();
}

function renderOpcoes() {
    const lista = $("lista-opcoes");
    const opcoes = state.config.opcoes || [];

    if (opcoes.length === 0) {
        lista.innerHTML =
            '<p class="text-sm text-slate-400">Nenhuma opção ainda. Clique em "Adicionar opção".</p>';
        return;
    }

    lista.innerHTML = "";
    opcoes.forEach((op, i) => {
        const div = document.createElement("div");
        div.className =
            "flex gap-2 sm:gap-3 items-start bg-slate-900/60 border border-slate-700/60 rounded-xl p-3";
        div.innerHTML = `
            <span class="handle flex-none cursor-grab active:cursor-grabbing touch-none select-none text-xl leading-none pt-2 text-slate-500 hover:text-slate-300">⠿</span>
            <span class="hidden sm:flex flex-none w-7 h-7 mt-1 rounded-full bg-green-600 text-white text-sm items-center justify-center">${i + 1}</span>
            <div class="flex-1 min-w-0 space-y-2">
                <input type="text" class="campo" data-field="titulo" data-idx="${i}"
                    value="${escapeAttr(op.titulo)}" placeholder="Título (ex: Agenda)">
                <textarea class="campo" rows="3" data-field="resposta" data-idx="${i}"
                    placeholder="Resposta ao escolher esta opção">${escapeHtml(op.resposta)}</textarea>
                    <label class="flex items-center gap-2 text-sm text-slate-300 cursor-pointer select-none">
                        <input type="checkbox" data-field="livre" data-idx="${i}" ${op.livre ? "checked" : ""}
                            class="accent-green-600 w-4 h-4">
                        Conversa livre
                        <span class="text-xs text-slate-500">(o bot fica em silêncio por 2h)</span>
                    </label>
            </div>
            <button data-action="del" data-idx="${i}" aria-label="Remover opção"
                class="flex-none w-8 h-8 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-950/50 transition">✕</button>
        `;
        lista.appendChild(div);
    });
}

function escapeHtml(s = "") {
    return s.replace(
        /[&<>]/g,
        (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c],
    );
}
function escapeAttr(s = "") {
    return escapeHtml(s).replace(/"/g, "&quot;");
}

const prev = { auto: true, sel: 0, deb: null };
let runId = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const AVISO_MENU = "Para voltar ao menu a qualquer momento, digite *menu*.";
const respostaOpcao = (op) =>
    op.livre
        ? [op.resposta, AVISO_MENU].filter(Boolean).join("\n\n")
        : op.resposta;

function bolha(texto, lado) {
    const wrap = document.createElement("div");
    wrap.className =
        "pop flex " + (lado === "cliente" ? "justify-end" : "justify-start");
    const b = document.createElement("div");
    b.className =
        "max-w-[85%] px-3 py-1.5 text-sm whitespace-pre-wrap break-words shadow-sm rounded-lg " +
        (lado === "cliente"
            ? "bg-[#005c4b] rounded-tr-none"
            : "bg-[#202c33] rounded-tl-none");
    if (texto && texto.trim()) {
        b.textContent = texto;
    } else {
        b.textContent = "(vazio)";
        b.classList.add("italic", "text-slate-400");
    }
    wrap.appendChild(b);
    return wrap;
}

function digitando() {
    const wrap = document.createElement("div");
    wrap.className = "pop flex justify-start";
    wrap.innerHTML = `
        <div class="bg-[#202c33] rounded-lg rounded-tl-none px-3 py-2.5 flex gap-1">
            <span class="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce"></span>
            <span class="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce" style="animation-delay:.15s"></span>
            <span class="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce" style="animation-delay:.3s"></span>
        </div>`;
    return wrap;
}

function textoMenu() {
    const c = state.config;
    const linhas = c.opcoes
        .map((o, i) => `${i + 1} - ${o.titulo || "(sem título)"}`)
        .join("\n");
    return `${c.mensagemInicial || ""}\n\n${linhas}`.trim();
}

function rolar() {
    const chat = $("chat");
    chat.scrollTop = chat.scrollHeight;
}

function baseMenu() {
    const chat = $("chat");
    chat.innerHTML = "";
    chat.appendChild(bolha("oi", "cliente"));
    chat.appendChild(bolha(textoMenu(), "bot"));
}

function mostrarEstatico() {
    const chat = $("chat");
    const c = state.config;
    chat.innerHTML = "";
    chat.appendChild(bolha("oi", "cliente"));
    chat.appendChild(
        bolha(c.modo === "texto" ? c.mensagemInicial : textoMenu(), "bot"),
    );

    if (c.modo === "menu" && prev.sel >= 1) {
        const op = c.opcoes[prev.sel - 1];
        if (op) {
            chat.appendChild(bolha(String(prev.sel), "cliente"));
            chat.appendChild(bolha(respostaOpcao(op), "bot"));
        } else {
            prev.sel = 0;
        }
    }
    rolar();
}

async function tocarAuto(id) {
    const chat = $("chat");
    const ops = state.config.opcoes;

    baseMenu();
    if (ops.length === 0) return;

    let i = 0;
    while (id === runId) {
        const n = i % ops.length;

        const cliente = bolha(String(n + 1), "cliente");
        chat.appendChild(cliente);
        rolar();
        await sleep(500);
        if (id !== runId) return;

        const dig = digitando();
        chat.appendChild(dig);
        rolar();
        await sleep(800);
        if (id !== runId) return;

        dig.remove();
        const bot = bolha(respostaOpcao(ops[n]), "bot");
        chat.appendChild(bot);
        rolar();
        await sleep(2500);
        if (id !== runId) return;

        cliente.remove();
        bot.remove();
        i++;
    }
}

function renderChips() {
    const box = $("preview-chips");
    const c = state.config;
    if (c.modo === "texto") {
        box.hidden = true;
        return;
    }
    box.hidden = false;

    const base =
        "rounded-full px-3 py-1 text-xs border transition max-w-[10rem] truncate ";
    const on = "bg-green-600 border-green-600 text-white";
    const off =
        "border-slate-600 text-slate-300 hover:border-green-500 hover:text-green-400";

    const chips = [
        { k: "auto", t: "▶ Auto" },
        { k: 0, t: "Menu" },
        ...c.opcoes.map((o, i) => ({
            k: i + 1,
            t: `${i + 1} · ${o.titulo || "sem título"}`,
        })),
    ];

    box.innerHTML = chips
        .map((ch) => {
            const ativo =
                ch.k === "auto" ? prev.auto : !prev.auto && prev.sel === ch.k;
            return `<button data-k="${ch.k}" class="${base}${ativo ? on : off}">${escapeHtml(ch.t)}</button>`;
        })
        .join("");
}

function renderPreview() {
    renderChips();
    clearTimeout(prev.deb);
    runId++;
    const id = runId;

    if (state.config.modo === "texto" || !prev.auto) {
        mostrarEstatico();
        return;
    }
    prev.deb = setTimeout(() => {
        if (id === runId) tocarAuto(id);
    }, 350);
}

$("preview-chips").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-k]");
    if (!btn) return;
    if (btn.dataset.k === "auto") {
        prev.auto = true;
    } else {
        prev.auto = false;
        prev.sel = Number(btn.dataset.k);
    }
    renderPreview();
});

$("lista-opcoes").addEventListener("focusin", (e) => {
    const idx = Number(e.target.dataset.idx);
    if (!e.target.dataset.field || Number.isNaN(idx)) return;
    prev.auto = false;
    prev.sel = idx + 1;
    renderPreview();
});

$("modo").addEventListener("change", (e) => {
    state.config.modo = e.target.value;
    render();
});

$("resposta").addEventListener("change", (e) => {
    state.config.respostaModo = e.target.value;
    render();
});

$("mensagemInicial").addEventListener("input", (e) => {
    state.config.mensagemInicial = e.target.value;
    renderPreview();
});

$("respostaPadrao").addEventListener("input", (e) => {
    state.config.respostaPadrao = e.target.value;
});

$("btn-add-opcao").addEventListener("click", () => {
    state.config.opcoes.push({ titulo: "", resposta: "" });
    setDirty(true);
    render();
});

$("lista-opcoes").addEventListener("input", (e) => {
    const el = e.target;
    const idx = Number(el.dataset.idx);
    if (Number.isNaN(idx)) return;
    const field = el.dataset.field;
    if (!field) return;
    state.config.opcoes[idx][field] =
        el.type === "checkbox" ? el.checked : el.value;
    renderPreview();
});

$("lista-opcoes").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;
    if (btn.dataset.action === "del") {
        state.config.opcoes.splice(Number(btn.dataset.idx), 1);
        prev.sel = 0;
        setDirty(true);
        render();
    }
});

Sortable.create($("lista-opcoes"), {
    handle: ".handle",
    animation: 150,
    onEnd: (e) => {
        const [item] = state.config.opcoes.splice(e.oldIndex, 1);
        state.config.opcoes.splice(e.newIndex, 0, item);
        setDirty(true);
        render();
    },
});

function setDirty(v) {
    state.dirty = v;
    $("status-texto").textContent = v ? "Alterações não salvas" : "Tudo salvo";
    $("status-dot").className =
        "w-2.5 h-2.5 rounded-full " + (v ? "bg-amber-400" : "bg-green-500");
}

["input", "change"].forEach((ev) =>
    document.querySelector("main").addEventListener(ev, () => setDirty(true)),
);

window.addEventListener("beforeunload", (e) => {
    if (state.dirty) e.preventDefault();
});

$("btn-salvar-geral").addEventListener("click", async (e) => {
    const h = state.config.horario;
    if (
        h.ativo &&
        h.dias.some((d) => d.ativo && !(d.inicio && d.fim && d.fim > d.inicio))
    ) {
        toast("Corrija os horários marcados em vermelho", true);
        return;
    }

    const btn = e.currentTarget;
    btn.disabled = true;
    try {
        await api("PUT", "/api/config", state.config);
        setDirty(false);
        toast("Salvo com sucesso ✓");
    } catch {
        toast("Erro ao salvar", true);
    }
    btn.disabled = false;
});

$("btn-sair").addEventListener("click", async () => {
    await fetch("/api/logout", { method: "POST" });
    location.href = "/login.html";
});

(async () => {
    try {
        state.config = await api("GET", "/api/config");
    } catch {
        toast("Erro ao carregar configurações", true);
        return;
    }
    state.config.opcoes ??= [];
    state.config.respostaModo ??= "menu";
    state.config.modo ??= "menu";
    state.config.mensagemInicial ??= "";
    state.config.respostaPadrao ??= "";
    render();
    setDirty(false);
})();
