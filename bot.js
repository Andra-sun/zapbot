import makeWASocket, {
    useMultiFileAuthState,
    DisconnectReason,
} from "@whiskeysockets/baileys";
import pino from "pino";
import QRCode from "qrcode";
import fs from "fs";
import { lerConfig } from "./config.js";
import { responder } from "./resposta.js";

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
        if (type !== "notify") return;
        const msg = messages[0];
        if (!msg?.message || msg.key.fromMe) return;

        const jid = msg.key.remoteJid;
        if (jid.endsWith("@g.us") || jid === "status@broadcast") return;

        const texto =
            msg.message.conversation ||
            msg.message.extendedTextMessage?.text ||
            "";

        const resposta = responder(lerConfig(), jid, texto);
        if (resposta) s.sendMessage(jid, { text: resposta });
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