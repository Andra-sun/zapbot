import fs from "fs";
import { estaAberto } from "./horario.js";
import {
    emConversaLivre,
    iniciarLivre,
    renovarLivre,
    sairLivre,
} from "./livre.js";

export const AVISO_MENU = "Para voltar ao menu a qualquer momento, digite *menu*.";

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

export function responder(cfg, jids, texto) {
    checarVersao();
    const jid = jids[0];
    const cmd = texto.trim().toLowerCase();

    if (emConversaLivre(jids)) {
        if (cmd !== "menu") {
            renovarLivre(jids);
            return null;
        }
        sairLivre(jids);
    }

    if (!estaAberto(cfg.horario)) {
        if (Date.now() - (avisadosFora.get(jid) ?? 0) < INTERVALO_AVISO) return null;
        avisadosFora.set(jid, Date.now());
        return cfg.horario.mensagemFora || null;
    }

    if (cfg.modo === "texto") return cfg.mensagemInicial;

    const primeiraVez = Date.now() - (vistos.get(jid) ?? 0) > EXPIRA;
    vistos.set(jid, Date.now());

    const op = cfg.opcoes[Number(cmd) - 1];
    if (op) {
        if (op.livre) {
            iniciarLivre(jids);
            return [op.resposta, AVISO_MENU].filter(Boolean).join("\n\n");
        }
        return op.resposta;
    }

    if (primeiraVez || cmd === "menu" || cmd === "0") return montarMenu(cfg);

    if (cfg.respostaModo === "personalizada" && cfg.respostaPadrao)
        return cfg.respostaPadrao;

    return montarMenu(cfg);
}