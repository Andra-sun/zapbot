import fs from "fs";

const ARQUIVO = "./config.json";
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const FUSOS = [
    "America/Sao_Paulo",
    "America/Manaus",
    "America/Rio_Branco",
    "America/Noronha",
];

const horarioPadrao = () => ({
    ativo: false,
    fuso: "America/Sao_Paulo",
    mensagemFora:
        "No momento estamos fora do horário de atendimento. Assim que possível retornaremos!",
    dias: Array.from({ length: 7 }, (_, i) => ({
        ativo: i >= 1 && i <= 5,
        inicio: "09:00",
        fim: "18:00",
    })),
});

const padrao = () => ({
    modo: "menu",
    mensagemInicial: "",
    respostaModo: "menu",
    respostaPadrao: "",
    opcoes: [],
    horario: horarioPadrao(),
});

function limparHorario(h = {}) {
    const base = horarioPadrao();
    return {
        ativo: !!h.ativo,
        fuso: FUSOS.includes(h.fuso) ? h.fuso : base.fuso,
        mensagemFora: String(h.mensagemFora ?? base.mensagemFora),
        dias: base.dias.map((pad, i) => {
            const d = h.dias?.[i] ?? {};
            return {
                ativo: !!d.ativo,
                inicio: HORA.test(d.inicio) ? d.inicio : pad.inicio,
                fim: HORA.test(d.fim) ? d.fim : pad.fim,
            };
        }),
    };
}

export const lerConfig = () => {
    try {
        const c = {
            ...padrao(),
            ...JSON.parse(fs.readFileSync(ARQUIVO, "utf8")),
        };
        c.horario = limparHorario(c.horario);
        return c;
    } catch {
        return padrao();
    }
};

export const salvarConfig = (c) => {
    const limpo = {
        modo: c.modo === "texto" ? "texto" : "menu",
        mensagemInicial: String(c.mensagemInicial ?? ""),
        respostaModo:
            c.respostaModo === "personalizada" ? "personalizada" : "menu",
        respostaPadrao: String(c.respostaPadrao ?? ""),
        opcoes: (Array.isArray(c.opcoes) ? c.opcoes : [])
            .filter((o) => o && String(o.titulo ?? "").trim())
            .map((o) => ({
                titulo: String(o.titulo).trim(),
                resposta: String(o.resposta ?? ""),
                livre: !!o.livre,
            })),
        horario: limparHorario(c.horario),
    };
    fs.writeFileSync(ARQUIVO + ".tmp", JSON.stringify(limpo, null, 2));
    fs.renameSync(ARQUIVO + ".tmp", ARQUIVO);
    return limpo;
};
