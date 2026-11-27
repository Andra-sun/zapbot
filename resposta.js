import fs from "fs";
import { estaAberto } from "./horario.js";

const vistos = new Map();
const EXPIRA = 30 * 60 * 1000; // 30 min

const avisadosFora = new Map();
const INTERVALO_AVISO = 6 * 60 * 60 * 1000; // 6 h

let ultimaVersao = 0;

function checarVersao() {
    const versao = fs.statSync("./config.json").mtimeMs;
    if (versao !== ultimaVersao) {
        vistos.clear();
        avisadosFora.clear();
        ultimaVersao = versao;
    }
}

export function montarMenu(cfg) {
    const linhas = cfg.opcoes.map((o, i) => `${i + 1} - ${o.titulo}`).join("\n");
    return `${cfg.mensagemInicial}\n\n${linhas}`.trim();
}

export function responder(cfg, jid, texto) {
    checarVersao();

    if (!estaAberto(cfg.horario)) {
        if (Date.now() - (avisadosFora.get(jid) ?? 0) < INTERVALO_AVISO) return null;
        avisadosFora.set(jid, Date.now());
        return cfg.horario.mensagemFora || null;
    }

    if (cfg.modo === "texto") return cfg.mensagemInicial;

    const cmd = texto.trim().toLowerCase();
    const primeiraVez = Date.now() - (vistos.get(jid) ?? 0) > EXPIRA;
    vistos.set(jid, Date.now());

    const op = cfg.opcoes[Number(cmd) - 1];
    if (op) return op.resposta;

    if (primeiraVez || cmd === "menu" || cmd === "0") return montarMenu(cfg);

    if (cfg.respostaModo === "personalizada" && cfg.respostaPadrao)
        return cfg.respostaPadrao;

    return montarMenu(cfg);
}