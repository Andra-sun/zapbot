const DIAS_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function estaAberto(horario, agora = new Date()) {
    if (!horario?.ativo) return true;

    const partes = new Intl.DateTimeFormat("en-US", {
        timeZone: horario.fuso,
        weekday: "short",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
    }).formatToParts(agora);

    const get = (tipo) => partes.find((p) => p.type === tipo).value;
    const dia = horario.dias[DIAS_EN.indexOf(get("weekday"))];
    if (!dia?.ativo) return false;

    const hhmm = `${get("hour")}:${get("minute")}`;
    return hhmm >= dia.inicio && hhmm < dia.fim;
}