import fs from "fs";

const ARQUIVO = "./conversas.json";
export const DURACAO = 2 * 60 * 60 * 1000; // 2h

let mapa = {};
try {
    mapa = JSON.parse(fs.readFileSync(ARQUIVO, "utf8"));
} catch {}

let timer;
function salvar() {
    clearTimeout(timer);
    timer = setTimeout(() => {
        const agora = Date.now();
        for (const k of Object.keys(mapa)) if (mapa[k] <= agora) delete mapa[k];
        fs.writeFileSync(ARQUIVO + ".tmp", JSON.stringify(mapa));
        fs.renameSync(ARQUIVO + ".tmp", ARQUIVO);
    }, 500);
}

export const emConversaLivre = (jids) =>
    jids.some((j) => (mapa[j] ?? 0) > Date.now());

export function iniciarLivre(jids) {
    for (const j of jids) mapa[j] = Date.now() + DURACAO;
    salvar();
}

export function renovarLivre(jids) {
    if (emConversaLivre(jids)) iniciarLivre(jids);
}

export function sairLivre(jids) {
    for (const j of jids) delete mapa[j];
    salvar();
}

export function limparTodas() {
    mapa = {};
    salvar();
}
