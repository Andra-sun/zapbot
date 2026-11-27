import express from "express";
import path from "path";
import rateLimit from "express-rate-limit";
import { lerConfig, salvarConfig } from "./config.js";
import { getEstado, desconectar } from "./bot.js";
import {
    COOKIE,
    SESSAO_VALE,
    verificarTotp,
    bloqueado,
    sessaoValida,
    encerrarSessao,
    exigirLogin,
} from "./auth.js";
import { limparTodas } from "./livre.js";

const PUBLIC = path.join(import.meta.dirname, "public");
const app = express();

app.disable("x-powered-by");
if (process.env.TRUST_PROXY)
    app.set("trust proxy", Number(process.env.TRUST_PROXY));
app.use(express.json());

app.get("/", (req, res) =>
    res.redirect(sessaoValida(req) ? "/painel.html" : "/login.html"),
);

app.get("/painel.html", (req, res) => {
    if (!sessaoValida(req)) return res.redirect("/login.html");
    res.set("Cache-Control", "no-store");
    res.sendFile("painel.html", { root: PUBLIC });
});

app.get("/login.html", (req, res, next) =>
    sessaoValida(req) ? res.redirect("/painel.html") : next(),
);

app.use(express.static(PUBLIC, { index: false }));

const limitarLogin = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { erro: "Muitas tentativas. Aguarde alguns minutos." },
});

app.post("/api/login/totp", limitarLogin, (req, res) => {
    if (bloqueado()) {
        return res
            .status(429)
            .json({ erro: "Muitas tentativas. Aguarde alguns minutos." });
    }

    const token = verificarTotp(req.body?.codigo);
    if (!token) return res.status(401).json({ erro: "Código inválido" });

    res.cookie(COOKIE, token, {
        httpOnly: true,
        sameSite: "strict",
        secure: process.env.COOKIE_SECURE === "true",
        maxAge: SESSAO_VALE,
    });
    res.json({ ok: true });
});

app.post("/api/logout", (req, res) => {
    encerrarSessao(req);
    res.clearCookie(COOKIE);
    res.json({ ok: true });
});

app.use("/api", exigirLogin);

app.get("/api/config", (req, res) => res.json(lerConfig()));

app.put("/api/config", (req, res) => {
    salvarConfig(req.body);
    limparTodas();
    res.json({ ok: true });
});

app.get("/api/status", (req, res) => res.json(getEstado()));

app.post("/api/desconectar", async (req, res) => {
    await desconectar();
    res.json({ ok: true });
});

app.listen(3000, () => console.log("painel em http://localhost:3000"));
