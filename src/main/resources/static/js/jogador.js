const API = "/api/bingo";

let cartelaAtual = null;
let numerosSorteados = new Set();
let conexaoStomp = null;

const btnEntrar = document.getElementById("btnEntrar");
const btnBingo = document.getElementById("btnBingo");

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
            resultado?.mensagem || "Ocorreu um erro na operação."
        );
    }

    return resultado;
}


// ============================
// ENTRAR NA PARTIDA
// ============================

btnEntrar.addEventListener("click", async () => {

    const nome = document
        .getElementById("nomeJogador")
        .value.trim();

    if (!nome) {
        mostrarAlerta("Informe seu nome.", "error");
        return;
    }

    try {

        btnEntrar.disabled = true;

        cartelaAtual = await requisicao(
            `${API}/cartelas`,
            "POST",
            { nomeJogador: nome }
        );

        document.getElementById("cadastro").hidden = true;
        document.getElementById("areaJogo").hidden = false;

        document.getElementById("nomeExibido").textContent = nome;

        renderizarCartela(cartelaAtual);

        await carregarEstadoPartida();

        conectarWebSocket();

        mostrarAlerta("Você entrou na partida!");

    } catch (erro) {

        mostrarAlerta(erro.message, "error");

        btnEntrar.disabled = false;
    }

});


// ============================
// RENDERIZAR CARTELA
// ============================

function renderizarCartela(cartela) {

    const elemento = document.getElementById("cartela");

    elemento.innerHTML = "";

    const letras = ["B", "I", "N", "G", "O"];

    letras.forEach(letra => {

        const cabecalho = document.createElement("div");

        cabecalho.className = "bingo-header";
        cabecalho.textContent = letra;

        elemento.appendChild(cabecalho);

    });

    for (let linha = 0; linha < 5; linha++) {

        for (let coluna = 0; coluna < 5; coluna++) {

            const numero = cartela.numeros[linha][coluna];

            const marcado = cartela.marcados[linha][coluna];

            const celula = document.createElement("div");

            celula.className = "bingo-number";

            celula.textContent = numero === 0 ? "★" : numero;

            if (marcado) {
                celula.classList.add("marked");
            }

            if (numero === 0) {
                celula.classList.add("free");
            } else {
                celula.addEventListener("click", () => {
                    marcarNumero(numero, celula);
                });
            }

            elemento.appendChild(celula);

        }
    }
}


// ============================
// MARCAR NÚMERO
// ============================

async function marcarNumero(numero, elemento) {

    try {

        if (elemento.classList.contains("marked")) {
            return;
        }

        if (!numerosSorteados.has(numero)) {
            mostrarAlerta(
                `O número ${numero} ainda não foi sorteado!`,
                "error"
            );
            return;
        }

        const marcado = await requisicao(
            `${API}/marcar`,
            "POST",
            {
                cartelaId: cartelaAtual.id,
                numero: numero
            }
        );

            elemento.classList.add("marked");
            mostrarAlerta(`Número ${numero} marcado!`);

        }

    } catch (erro) {

        mostrarAlerta(erro.message, "error");

    }
}


// ============================
// GRITAR BINGO
// ============================

btnBingo.addEventListener("click", async () => {

    try {

        const resultado = await requisicao(
            `${API}/gritar-bingo`,
            "POST",
            {
                cartelaId: cartelaAtual.id
            }
        );

        mostrarAlerta(
            resultado.mensagem,
            resultado.valido ? "success" : "error"
        );

    } catch (erro) {

        mostrarAlerta(erro.message, "error");

    }

});


// ============================
// HISTÓRICO DE SORTEIOS
// ============================

function adicionarHistorico(numero) {

    if (numerosSorteados.has(numero)) {
        return;
    }

    numerosSorteados.add(numero);

    const historico = document.getElementById("historico");

    const elemento = document.createElement("div");

    elemento.className = "history-item";
    elemento.textContent = numero;

    historico.appendChild(elemento);

}


// ============================
// ATUALIZAR ÚLTIMA BOLA
// ============================

function atualizarUltimaBola(bolinha) {

    if (!bolinha) {
        return;
    }

    document.getElementById("ultimaBola").textContent =
        bolinha.numero;

    document.getElementById("ultimaLetra").textContent =
        bolinha.letra;

}


// ============================
// CARREGAR ESTADO ATUAL
// ============================

async function carregarEstadoPartida() {

    const estado = await requisicao(`${API}/estado`);

    document.getElementById("statusPartida").textContent =
        estado.status;

    estado.historicosorteados.forEach(numero => {
        adicionarHistorico(numero);
    });

    atualizarUltimaBola(estado.ultimaBola);

    if (estado.ultimaBola) {
        await atualizarCartelaComHistorico();
    }

}


// ============================
// SINCRONIZAR CARTELA
// ============================

async function atualizarCartelaComHistorico() {

    const elemento = document.getElementById("cartela");

    const numeros = elemento.querySelectorAll(".bingo-number");

    for (const celula of numeros) {

        const numero = Number(celula.textContent);

        if (numerosSorteados.has(numero) &&
            !celula.classList.contains("free")) {

            try {

                const marcado = await requisicao(
                    `${API}/marcar`,
                    "POST",
                    {
                        cartelaId: cartelaAtual.id,
                        numero: numero
                    }
                );

                if (marcado) {
                    celula.classList.add("marked");
                }

            } catch (erro) {

                console.error(erro.message);

            }

        }

    }

}


// ============================
// WEBSOCKET
// ============================

function conectarWebSocket() {

    const socket = new SockJS("/ws-bingo");

    conexaoStomp = StompJs.Stomp.over(socket);

    conexaoStomp.connect({}, () => {

        conexaoStomp.subscribe(
            "/topic/bola-sorteada",
            mensagem => {

                const bolinha = JSON.parse(mensagem.body);

                adicionarHistorico(bolinha.numero);

                atualizarUltimaBola(bolinha);

                mostrarAlerta(
                    `Nova bolinha: ${bolinha.letra}${bolinha.numero}`
                );

            }
        );

        conexaoStomp.subscribe(
            "/topic/status-sala",
            mensagem => {

                const partida = JSON.parse(mensagem.body);

                document.getElementById("statusPartida").textContent =
                    partida.status;

            }
        );

        conexaoStomp.subscribe(
            "/topic/vencedor",
            mensagem => {

                const resultado = JSON.parse(mensagem.body);

                mostrarAlerta(
                    resultado.mensagem,
                    "success"
                );

            }
        );

    }, erro => {

        console.error("Erro na conexão WebSocket:", erro);

        mostrarAlerta(
            "Não foi possível conectar ao servidor em tempo real.",
            "error"
        );

    });

}