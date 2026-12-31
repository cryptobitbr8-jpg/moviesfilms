
import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

function App() {
  const [pagina, setPagina] = useState("Início");

  const menu = ["Início", "Tarefas", "Equipe", "Minha conta"];

  return (
    <div className="app">
      <header className="topo">
        <div>
          <h2>STEADY BRASIL</h2>
          <small>Sua recompensa, seu progresso.</small>
        </div>
        <div className="avatar">M</div>
      </header>

      <main>
        {pagina === "Início" && (
          <>
            <section className="saldo">
              <p>Saldo demonstrativo</p>
              <h1>R$ 27,80</h1>
              <small>Valor ilustrativo — não disponível para saque</small>
              <div className="botoes">
                <button onClick={() => alert("Depósitos ainda não estão disponíveis.")}>
                  Depositar
                </button>
                <button className="secundario" onClick={() => alert("Saques ainda não estão disponíveis.")}>
                  Retirar
                </button>
              </div>
            </section>

            <section className="cartao">
              <h3>Bem-vindo à plataforma</h3>
              <p>Acompanhe suas atividades e conheça as campanhas disponíveis.</p>
            </section>

            <section className="cartao">
              <h3>Central de tarefas</h3>
              <div className="numero">13</div>
              <p>Tarefas demonstrativas disponíveis</p>
              <button onClick={() => setPagina("Tarefas")}>
                Ver tarefas
              </button>
            </section>
          </>
        )}

        {pagina === "Tarefas" && (
          <section className="cartao">
            <h2>Central de tarefas</h2>
            <p>Exemplo de recompensa: R$ 0,60 por tarefa aprovada.</p>
            <div className="tarefa">
              <strong>Vídeo demonstrativo 01</strong>
              <p>Duração ilustrativa: 8 segundos</p>
              <button onClick={() => alert("Esta é apenas uma demonstração. Nenhuma recompensa será creditada.")}>
                Ver demonstração
              </button>
            </div>
            <div className="tarefa">
              <strong>Vídeo demonstrativo 02</strong>
              <p>Campanha de exemplo</p>
              <button onClick={() => alert("Esta é apenas uma demonstração.")}>
                Ver demonstração
              </button>
            </div>
          </section>
        )}

        {pagina === "Equipe" && (
          <section className="cartao">
            <h2>Minha equipe</h2>
            <p>Área demonstrativa de equipe e indicações.</p>
            <p>Não existem indicações ou comissões reais ativadas.</p>
          </section>
        )}

        {pagina === "Minha conta" && (
          <section className="cartao">
            <h2>Minha conta</h2>
            <p>Cadastro e autenticação ainda serão implementados.</p>
            <p>Status: versão inicial de demonstração.</p>
          </section>
        )}
      </main>

      <nav className="menu">
        {menu.map((item) => (
          <button
            key={item}
            className={pagina === item ? "ativo" : ""}
            onClick={() => setPagina(item)}
          >
            {item}
          </button>
        ))}
      </nav>

      <footer>
        MOVIESFILMS — versão inicial de desenvolvimento.
        <br />
        Saldos e recompensas são demonstrativos.
      </footer>
    </div>
  );
}

createRoot(document.getElementById("root")).render(<App />);
