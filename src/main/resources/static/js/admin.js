const API = "/api/bingo";

let conexaoStomp = null;
let numerosSorteados = new Set();

const btnIniciar = document.getElementById("btnIniciar");
const btnSortear = document.getElementById("btnSortear");

const alerta = document.getElementById("alerta");


// ============================
// ALERTAS
// ============================

function mostrarAlerta(mensagem, tipo = "success") {

    alerta.innerHTML = "";

    const elemento = document.createElement("div");

    elemento.className = `alert alert-${tipo}`;
    elemento.textContent = mensagem;

    alerta.appendChild(elemento);
}


// ============================
// REQUISIÇÕES HTTP
// ============================

async function requisicao(url, metodo = "GET", dados = null) {

    const configuracao = {
        method: metodo,
        headers: {
            "Content-Type": "application/json"
        }
    };

    if (dados !== null) {
        configuracao.body = JSON.stringify(dados);
    }

    const resposta = await fetch(url, configuracao);

    const resultado = await resposta.json().catch(() => null);

    if (!resposta.ok) {
        throw new Error(
            resultado?.mensagem || "Erro ao realizar operação."
        );
    }

    return resultado;
}


// ============================
// INICIAR PARTIDA
// ============================

btnIniciar.addEventListener("click", async () => {

    try {

        const tipoVitoria = document.getElementById("tipoVitoria").value;

        const partida = await requisicao(
            `${API}/iniciar`,
            "POST",
            { tipoVitoria }
        );

        document.getElementById("areaPartida").hidden = false;

        document.getElementById("statusPartida").textContent =
            partida.status;

        document.getElementById("totalJogadores").textContent =
            "0";

        document.getElementById("historico").innerHTML = "";

        numerosSorteados.clear();

        document.getElementById("numeroSorteado").textContent = "--";

        document.getElementById("letraSorteada").textContent = "---";

        btnIniciar.disabled = true;

        conectarWebSocket();

        mostrarAlerta("Partida iniciada com sucesso!");

    } catch (erro) {

        mostrarAlerta(erro.message, "error");

    }

});


// ============================
// SORTEAR BOLINHA
// ============================

btnSortear.addEventListener("click", async () => {

    try {

        btnSortear.disabled = true;

        const bolinha = await requisicao(
            `${API}/sortear`,
            "POST"
        );

        atualizarBolinha(bolinha);

        mostrarAlerta(
            `Bolinha sorteada: ${bolinha.letra}${bolinha.numero}`
        );

    } catch (erro) {

        mostrarAlerta(erro.message, "error");

    } finally {

        btnSortear.disabled = false;

    }

});


// ============================
// ATUALIZAR BOLINHA
// ============================

function atualizarBolinha(bolinha) {

    document.getElementById("numeroSorteado").textContent =
        bolinha.numero;

    document.getElementById("letraSorteada").textContent =
        bolinha.letra;

    adicionarHistorico(bolinha.numero);

}


// ============================
// HISTÓRICO
// ============================

function adicionarHistorico(numero) {

    if (numerosSorteados.has(numero)) {
        return;
    }

    numerosSorteados.add(numero);

    const elemento = document.createElement("div");

    elemento.className = "history-item";
    elemento.textContent = numero;

    document.getElementById("historico").appendChild(elemento);

}


// ============================
// WEBSOCKET
// ============================

function conectarWebSocket() {

    if (conexaoStomp && conexaoStomp.connected) {
        return;
    }

    const socket = new SockJS("/ws-bingo");

    conexaoStomp = StompJs.Stomp.over(socket);

    conexaoStomp.connect({}, () => {

        conexaoStomp.subscribe(
            "/topic/bola-sorteada",
            mensagem => {

                const bolinha = JSON.parse(mensagem.body);

                atualizarBolinha(bolinha);

            }
        );

        conexaoStomp.subscribe(
            "/topic/status-sala",
            mensagem => {

                const partida = JSON.parse(mensagem.body);

                document.getElementById("statusPartida").textContent =
                    partida.status;

                if (partida.status === "FINALIZADA") {

                    btnSortear.disabled = true;
                    btnIniciar.disabled = false;

                }

            }
        );

    }, erro => {

        console.error("Erro no WebSocket:", erro);

        mostrarAlerta(
            "Falha na conexão em tempo real.",
            "error"
        );

    });

}