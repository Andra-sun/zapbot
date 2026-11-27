import makeWASocket, {
    useMultiFileAuthState,
    DisconnectReason,
} from "@whiskeysockets/baileys";
import pino from "pino";
import QRCode from "qrcode";
import fs from "fs";
import { lerConfig } from "./config.js";
import { responder } from "./resposta.js";
import { iniciarLivre } from "./livre.js";

const idsDoBot = new Set();

async function enviar(s, jid, texto) {
    const m = await s.sendMessage(jid, { text: texto });
    const id = m?.key?.id;
    if (id) {
        idsDoBot.add(id);
        setTimeout(() => idsDoBot.delete(id), 60_000);
    }
}

const TIPOS_DE_CONTEUDO = [
    "conversation",
    "extendedTextMessage",
    "imageMessage",
    "videoMessage",
    "audioMessage",
    "documentMessage",
    "stickerMessage",
];

const PASTA_AUTH = "auth";
const estado = { status: "conectando", qr: null, numero: null };
let sock = null;

export const getEstado = () => ({ ...estado });

export async function iniciar() {
    const { state, saveCreds } = await useMultiFileAuthState(PASTA_AUTH);
    const s = makeWASocket({ auth: state, logger: pino({ level: "silent" }) });
    sock = s;
    estado.status = "conectando";

    s.ev.on("creds.update", saveCreds);

    s.ev.on("connection.update", async ({ connection, lastDisconnect, qr }) => {
        if (s !== sock) return;

        if (qr) {
            estado.qr = await QRCode.toDataURL(qr, { margin: 1, width: 300 });
            estado.status = "aguardando_qr";
        }

        if (connection === "open") {
            estado.status = "conectado";
            estado.qr = null;
            estado.numero = s.user?.id?.split(":")[0].split("@")[0] ?? null;
        }

        if (connection === "close") {
            const codigo = lastDisconnect?.error?.output?.statusCode;
            sock = null;
            estado.status = "conectando";
            estado.numero = null;

            if (codigo === DisconnectReason.loggedOut) await resetar();
            else setTimeout(iniciar, 1500);
        }
    });

    s.ev.on("messages.upsert", ({ messages, type }) => {
        const msg = messages[0];
        if (!msg?.message) return;

        const jid = msg.key.remoteJid;
        if (jid.endsWith("@g.us") || jid === "status@broadcast") return;
        const jids = [jid, msg.key.remoteJidAlt].filter(Boolean);

        // mensagem enviada por você (pelo celular): o bot sai de cena nessa conversa
        if (msg.key.fromMe) {
            const idade = Date.now() / 1000 - Number(msg.messageTimestamp ?? 0);
            const temConteudo = TIPOS_DE_CONTEUDO.some((t) => msg.message[t]);
            if (idade < 600 && temConteudo) {
                // espera um pouco para saber se foi o próprio bot que enviou
                setTimeout(() => {
                    if (!idsDoBot.has(msg.key.id)) iniciarLivre(jids);
                }, 1500);
            }
            return;
        }

        if (type !== "notify") return;

        const texto =
            msg.message.conversation ||
            msg.message.extendedTextMessage?.text ||
            "";

        const resposta = responder(lerConfig(), jids, texto);
        if (resposta) enviar(s, jid, resposta);
    });
}

async function resetar() {
    const antigo = sock;
    sock = null;
    try {
        antigo?.end(undefined);
    } catch {}
    fs.rmSync(PASTA_AUTH, { recursive: true, force: true });
    Object.assign(estado, { status: "conectando", qr: null, numero: null });
    await iniciar();
}

export async function desconectar() {
    try {
        await sock?.logout();
    } catch {
        await resetar();
    }
}

export async function enviarTexto(numero, texto) {
    if (!sock || estado.status !== "conectado") return false;

    let jid = `${numero}@s.whatsapp.net`;
    try {
        const [r] = await sock.onWhatsApp(numero);
        if (r?.exists) jid = r.jid;
    } catch {}

    await sock.sendMessage(jid, { text: texto });
    return true;
}
