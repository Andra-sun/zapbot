import crypto from "crypto";
import fs from "fs";
import QRCode from "qrcode";

export const COOKIE = "sessao";
export const SESSAO_VALE = 7 * 24 * 60 * 60 * 1000; // 7 dias

const ARQUIVO = "./totp.json";
const PASSO = 30; 
const JANELA_FALHAS = 15 * 60 * 1000;
const MAX_FALHAS = 10;

const ALFABETO = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32(buf) {
    let bits = 0, valor = 0, saida = "";
    for (const b of buf) {
        valor = (valor << 8) | b;
        bits += 8;
        while (bits >= 5) {
            saida += ALFABETO[(valor >>> (bits - 5)) & 31];
            bits -= 5;
        }
    }
    if (bits > 0) saida += ALFABETO[(valor << (5 - bits)) & 31];
    return saida;
}

function codigoPara(chaveHex, passo) {
    const buf = Buffer.alloc(8);
    buf.writeBigUInt64BE(BigInt(passo));
    const h = crypto.createHmac("sha1", Buffer.from(chaveHex, "hex")).update(buf).digest();
    const o = h[19] & 15;
    const n =
        ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
    return String(n % 1_000_000).padStart(6, "0");
}

let dados;

function salvar() {
    fs.writeFileSync(ARQUIVO, JSON.stringify(dados), { mode: 0o600 });
}

try {
    dados = JSON.parse(fs.readFileSync(ARQUIVO, "utf8"));
} catch {
    dados = { chave: crypto.randomBytes(20).toString("hex"), confirmado: false, ultimoPasso: 0 };
    salvar();
}

if (!dados.confirmado) {
    const segredo = base32(Buffer.from(dados.chave, "hex"));
    const nome = encodeURIComponent("Painel do Bot");
    const uri = `otpauth://totp/${nome}?secret=${segredo}&issuer=${nome}`;

    console.log("\n🔐 Configure o app autenticador (Google Authenticator, Authy...):");
    console.log(await QRCode.toString(uri, { type: "terminal", small: true }));
    console.log(`Se não conseguir escanear, digite a chave manualmente: ${segredo}\n`);
}

let falhas = [];

export function bloqueado() {
    const agora = Date.now();
    falhas = falhas.filter((t) => agora - t < JANELA_FALHAS);
    return falhas.length >= MAX_FALHAS;
}

export function verificarTotp(codigo) {
    if (bloqueado()) return null;

    const texto = String(codigo ?? "");
    if (/^\d{6}$/.test(texto)) {
        const atual = Math.floor(Date.now() / 1000 / PASSO);
        for (const d of [-1, 0, 1]) {
            const passo = atual + d;
            const esperado = codigoPara(dados.chave, passo);
            const confere = crypto.timingSafeEqual(Buffer.from(esperado), Buffer.from(texto));
            if (confere && passo > dados.ultimoPasso) {
                dados.ultimoPasso = passo;
                dados.confirmado = true;
                salvar();
                return criarSessao();
            }
        }
    }

    falhas.push(Date.now());
    return null;
}

const sessoes = new Map();

function criarSessao() {
    const token = crypto.randomBytes(32).toString("hex");
    sessoes.set(token, Date.now() + SESSAO_VALE);
    return token;
}

function lerCookie(req, nome) {
    for (const parte of (req.headers.cookie ?? "").split(";")) {
        const i = parte.indexOf("=");
        if (i > 0 && parte.slice(0, i).trim() === nome) return parte.slice(i + 1).trim();
    }
}

export function sessaoValida(req) {
    const token = lerCookie(req, COOKIE);
    const expira = token && sessoes.get(token);
    if (!expira) return false;
    if (Date.now() > expira) {
        sessoes.delete(token);
        return false;
    }
    return true;
}

export const encerrarSessao = (req) => sessoes.delete(lerCookie(req, COOKIE));

export function exigirLogin(req, res, next) {
    if (sessaoValida(req)) return next();
    res.status(401).json({ erro: "Não autenticado" });
}

setInterval(() => {
    const agora = Date.now();
    for (const [k, v] of sessoes) if (agora > v) sessoes.delete(k);
}, 10 * 60 * 1000).unref();