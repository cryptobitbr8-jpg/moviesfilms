
import React, { useState } from "react";
import { createRoot } from "react-dom/client";

export default function App() {
  const [mode, setMode] = useState("login");
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [recoveryEmail, setRecoveryEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("inicio");

  async function submit(event) {
    event.preventDefault();
    setMessage("");
    setLoading(true);

    try {
      const response = await fetch(
        mode === "login" ? "/api/login" : "/api/register",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          credentials: "include",
          body: JSON.stringify({
            phone,
            password,
            ...(mode === "register" ? { email } : {})
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setMessage(data.error || "Não foi possível continuar.");
      } else {
        setUser(data.user);
        setMessage("");
      }
    } catch {
      setMessage("Erro de conexão. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  async function checkSession() {
    try {
      const response = await fetch("/api/me", {
        credentials: "include"
      });

      if (!response.ok) {
        setUser(null);
        return;
      }

      const data = await response.json();
      setUser(data.user);
    } catch {
      setMessage("Não foi possível verificar sua sessão.");
    }
  }

  async function logout() {
    try {
      const response = await fetch("/api/logout", {
        method: "POST",
        credentials: "include"
      });

      if (!response.ok) {
        setMessage("Não foi possível sair da conta.");
        return;
      }

      setUser(null);
      setPassword("");
      setActiveTab("inicio");
      setMessage("Você saiu da sua conta.");
    } catch {
      setMessage("Erro ao sair da conta. Tente novamente.");
    }
  }

  React.useEffect(() => {
    checkSession();
  }, []);

  const styles = `
    * { box-sizing: border-box; }

    body {
      margin: 0;
      background: #090d1d;
      color: #fff;
      font-family: Arial, sans-serif;
    }

    button, input { font-family: inherit; }

    .login-page {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      background: radial-gradient(circle at top, #25205a, #090d1d 65%);
    }

    .login-card {
      width: 100%;
      max-width: 410px;
      padding: 32px;
      border-radius: 18px;
      background: #151a31;
      border: 1px solid #37316d;
      box-shadow: 0 15px 50px #0008;
      text-align: center;
    }

    .logo {
      font-size: 30px;
      font-weight: 900;
      letter-spacing: 1px;
    }

    .logo span { color: #f5c400; }

    .subtitle {
      color: #aeb5d0;
      margin-bottom: 30px;
    }

    .field {
      display: block;
      text-align: left;
      margin: 18px 0 8px;
      color: #dce0f4;
      font-size: 14px;
    }

    .login-input {
      width: 100%;
      padding: 14px;
      border: 1px solid #44466e;
      border-radius: 9px;
      background: #0d1227;
      color: white;
      font-size: 16px;
    }

    .primary-button {
      width: 100%;
      padding: 14px;
      margin-top: 20px;
      border: 0;
      border-radius: 9px;
      color: white;
      background: linear-gradient(100deg, #5412e8, #8525f5);
      font-size: 16px;
      font-weight: bold;
      cursor: pointer;
    }

    .primary-button:disabled { opacity: .6; }

    .switch-button {
      display: block;
      margin: 18px auto 0;
      border: 0;
      background: transparent;
      color: #bca4ff;
      cursor: pointer;
    }

    .message {
      padding: 12px;
      background: #252b45;
      border-radius: 8px;
      overflow-wrap: anywhere;
    }

    .app {
      min-height: 100vh;
      display: flex;
      background: #090d1d;
    }

    .sidebar {
      width: 255px;
      flex-shrink: 0;
      padding: 22px 15px;
      background: #10142a;
      border-right: 1px solid #292650;
    }

    .brand {
      text-align: center;
      padding: 12px 5px 28px;
    }

    .brand-icon { font-size: 43px; }

    .brand-name {
      font-size: 25px;
      font-weight: 900;
    }

    .brand-name span { color: #f5c400; }

    .brand p {
      color: #aeb5d0;
      font-size: 12px;
    }

    .nav-button {
      display: flex;
      align-items: center;
      gap: 12px;
      width: 100%;
      padding: 13px 12px;
      margin: 5px 0;
      border: 0;
      border-radius: 9px;
      background: transparent;
      color: #e4e5f3;
      text-align: left;
      font-size: 14px;
      cursor: pointer;
    }

    .nav-button.active {
      background: linear-gradient(100deg, #4c0bd9, #761ce9);
      color: white;
    }

    .nav-icon { font-size: 19px; }

    .sidebar-note {
      margin-top: 35px;
      padding: 18px 10px;
      border: 1px solid #51428b;
      border-radius: 12px;
      text-align: center;
      color: #f5d34a;
      font-size: 13px;
    }

    .main {
      flex: 1;
      min-width: 0;
      padding: 22px;
    }

    .topbar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      margin-bottom: 20px;
      color: #dce0f4;
    }

    .online { color: #35e68b; font-weight: bold; }

    .banner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 20px;
      min-height: 165px;
      padding: 28px;
      border: 1px solid #54429b;
      border-radius: 16px;
      background: linear-gradient(110deg, #35134f, #111c48 65%, #172b58);
      margin-bottom: 20px;
    }

    .banner h1 {
      font-size: clamp(25px, 4vw, 42px);
      margin: 0 0 8px;
    }

    .banner h1 span { color: #f5c400; }

    .banner p { color: #d9d7ef; margin: 0; }

    .banner-art { font-size: 65px; }

    .cards {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 14px;
      margin-bottom: 20px;
    }

    .stat-card, .panel {
      padding: 19px;
      border: 1px solid #34315f;
      border-radius: 14px;
      background: #151a32;
    }

    .stat-title { color: #b6bdd8; font-size: 13px; }

    .stat-value {
      margin: 12px 0 5px;
      font-size: 24px;
      font-weight: bold;
    }

    .stat-note { color: #929bb9; font-size: 12px; }

    .content-grid {
      display: grid;
      grid-template-columns: 1.5fr 1fr;
      gap: 16px;
    }

    .panel h2 { margin-top: 0; font-size: 19px; }

    .welcome {
      border-color: #078d63;
      background: linear-gradient(110deg, #073b32, #11263a);
    }

    .welcome p { color: #d3eee6; line-height: 1.6; }

    .task-grid {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 12px;
      margin: 18px 0;
    }

    .task {
      padding: 13px 4px;
      border-radius: 10px;
      background: #25145d;
      text-align: center;
      color: #dcd3ff;
    }

    .task span { display: block; font-size: 22px; }

    .task small { display: block; margin-top: 5px; }

    .muted {
      color: #aab2ce;
      font-size: 13px;
      line-height: 1.6;
    }

    .status {
      display: inline-block;
      padding: 6px 10px;
      border-radius: 20px;
      background: #3a2c12;
      color: #f5d36a;
      font-size: 12px;
    }

    .donation-panel {
      background: linear-gradient(145deg, #21154a, #151a32);
      border-color: #6245a6;
    }

    .section-title { margin: 0 0 18px; }

    .placeholder {
      padding: 20px;
      border: 1px dashed #55517c;
      border-radius: 12px;
      color: #b9bfd8;
      line-height: 1.7;
    }

    .logout-button {
      margin-top: 20px;
      padding: 11px 15px;
      border: 1px solid #5b4c88;
      border-radius: 8px;
      background: transparent;
      color: white;
      cursor: pointer;
    }

    @media (max-width: 1000px) {
      .cards { grid-template-columns: repeat(2, 1fr); }
      .content-grid { grid-template-columns: 1fr; }
    }

    @media (max-width: 700px) {
      .app { display: block; }
      .sidebar {
        width: 100%;
        padding: 10px;
        border-right: 0;
        border-bottom: 1px solid #292650;
      }
      .brand { padding: 8px; }
      .brand-icon { font-size: 27px; }
      .brand-name { font-size: 20px; }
      .brand p, .sidebar-note { display: none; }
      .nav-list {
        display: flex;
        overflow-x: auto;
        gap: 5px;
      }
      .nav-button {
        width: auto;
        flex-shrink: 0;
        padding: 10px;
        font-size: 12px;
      }
      .main { padding: 13px; }
      .banner { padding: 20px; }
      .banner-art { font-size: 40px; }
    }

    @media (max-width: 420px) {
      .cards { grid-template-columns: 1fr 1fr; }
      .stat-card { padding: 13px; }
      .stat-value { font-size: 19px; }
      .banner-art { display: none; }
      .task-grid { gap: 6px; }
    }
  `;

  function navButton(id, icon, label) {
    return (
      <button
        className={`nav-button ${activeTab === id ? "active" : ""}`}
        onClick={() => setActiveTab(id)}
        key={id}
      >
        <span className="nav-icon">{icon}</span>
        {label}
      </button>
    );
  }

  function dashboardContent() {
    if (activeTab === "inicio") {
      return (
        <>
          <section className="banner">
            <div>
              <h1>MOVIES<span>FILMS</span></h1>
              <p>Sua recompensa, seu progresso.</p>
              <p>Assista, participe e acompanhe nossa plataforma.</p>
            </div>
            <div className="banner-art">🎬</div>
          </section>

          <section className="cards">
            <div className="stat-card">
              <div className="stat-title">📅 Seu contrato</div>
              <div className="stat-value">Em preparação</div>
              <div className="stat-note">Consulte as regras futuramente.</div>
            </div>

            <div className="stat-card">
              <div className="stat-title">💰 Seu saldo</div>
              <div className="stat-value">Não disponível</div>
              <div className="stat-note">Área financeira em preparação.</div>
            </div>

            <div className="stat-card">
              <div className="stat-title">💜 Fundo de Apoio</div>
              <div className="stat-value">Em preparação</div>
              <div className="stat-note">Contribuição voluntária.</div>
            </div>

            <div className="stat-card">
              <div className="stat-title">📊 Doações</div>
              <div className="stat-value">Em preparação</div>
              <div className="stat-note">Histórico ainda não disponível.</div>
            </div>
          </section>

          <section className="content-grid">
            <div>
              <div className="panel welcome">
                <h2>Bem-vindo ao MOVIESFILMS!</h2>
                <p>
                  Estamos preparando sua área de participação.
                  Em breve você poderá acompanhar as novidades
                  e as funcionalidades da plataforma.
                </p>
                <span className="status">Painel em desenvolvimento</span>
              </div>

              <div className="panel" style={{ marginTop: 16 }}>
                <h2>▶ Suas tarefas diárias</h2>
                <p className="muted">
                  Prévia da área de tarefas. A execução e a validação
                  ainda não estão ativadas.
                </p>

                <div className="task-grid">
                  {Array.from({ length: 10 }, (_, i) => (
                    <div className="task" key={i}>
                      <span>▶</span>
                      <small>Vídeo {i + 1}</small>
                    </div>
                  ))}
                </div>

                <span className="status">Tarefas ainda não liberadas</span>
              </div>
            </div>

            <div className="panel donation-panel">
              <h2>💜 Fundo de Apoio</h2>
              <p className="muted">
                Se desejar, você poderá contribuir voluntariamente
                para ajudar o crescimento do MOVIESFILMS.
              </p>
              <p className="muted">
                A contribuição será opcional e não interferirá
                nos direitos ou recompensas do participante.
              </p>
              <span className="status">Doações em preparação</span>
            </div>
          </section>
        </>
      );
    }

    const sections = {
      tarefas: {
        title: "Tarefas diárias",
        text: "A área de tarefas está em preparação. A plataforma ainda não valida vídeos nem calcula remunerações."
      },
      contrato: {
        title: "Meu contrato",
        text: "As informações e condições dos contratos serão apresentadas aqui após a definição e validação das regras."
      },
      saldo: {
        title: "Meu saldo",
        text: "O saldo ainda não está disponível. Nenhum pagamento ou crédito está sendo processado nesta prévia."
      },
      ganhos: {
        title: "Histórico financeiro",
        text: "O histórico de ganhos será disponibilizado quando o sistema financeiro estiver implementado."
      },
      doacoes: {
        title: "Fundo de Apoio MOVIESFILMS",
        text: "A contribuição será voluntária. Nesta área o membro poderá fazer uma contribuição, consultar o histórico de doações e acompanhar o crescimento do fundo."
      },
      suporte: {
        title: "Suporte",
        text: "O canal de atendimento está em preparação."
      },
      perfil: {
        title: "Meu perfil",
        text: `Celular cadastrado: ${user?.phone || ""}`
      }
    };

    const section = sections[activeTab];

    return (
      <div className="panel">
        <h2 className="section-title">{section.title}</h2>
        <div className="placeholder">
          {section.text}
          <br /><br />
          <span className="status">Funcionalidade em preparação</span>
        </div>
      </div>
    );
  }

  return (
    <>
      <style>{styles}</style>

      {recoveryMode ? (
        <main className="login-page">
          <section className="login-card">
            <div className="logo">MOVIES<span>FILMS</span></div>
            <p className="subtitle">Sua recompensa, seu progresso.</p>
            <h2>Recuperar senha</h2>
            <p className="muted">
              Informe o e-mail cadastrado na sua conta.
            </p>

            <form onSubmit={async e => {
              e.preventDefault();
              setMessage("Enviando solicitação...");

              try {
                const response = await fetch("/api/forgot-password", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ email: recoveryEmail })
                });

                const data = await response.json();

                setMessage(
                  data.message || data.error ||
                  "Não foi possível processar a solicitação."
                );
              } catch {
                setMessage("Erro de conexão. Tente novamente.");
              }
            }}>
              <label className="field">E-mail cadastrado</label>
              <input
                className="login-input"
                type="email"
                placeholder="seuemail@exemplo.com"
                value={recoveryEmail}
                onChange={e => setRecoveryEmail(e.target.value)}
                required
              />
              <button className="primary-button" type="submit">
                Solicitar recuperação
              </button>
            </form>

            <button
              className="switch-button"
              onClick={() => {
                setRecoveryMode(false);
                setMessage("");
              }}
            >
              Voltar ao login
            </button>

            {message && <p className="message">{message}</p>}
          </section>
        </main>
      ) : user ? (
        <div className="app">
          <aside className="sidebar">
            <div className="brand">
              <div className="brand-icon">🎬</div>
              <div className="brand-name">
                MOVIES<span>FILMS</span>
              </div>
              <p>Sua recompensa, seu progresso.</p>
            </div>

            <nav className="nav-list">
              {navButton("inicio", "⌂", "Painel principal")}
              {navButton("tarefas", "▶", "Assistir tarefas")}
              {navButton("contrato", "▤", "Meu contrato")}
              {navButton("saldo", "▣", "Meu saldo")}
              {navButton("ganhos", "▤", "Histórico financeiro")}
              {navButton("doacoes", "♥", "Doações")}
              {navButton("suporte", "◉", "Suporte")}
              {navButton("perfil", "♙", "Perfil")}
            </nav>

            <div className="sidebar-note">
              🎬
              <br />
              Juntos fazemos o MOVIESFILMS crescer!
            </div>

            <button className="logout-button" onClick={logout}>
              ↪ Sair da conta
            </button>
          </aside>

          <main className="main">
            <header className="topbar">
              <span className="online">● Online</span>
              <span>Olá, {user.phone}</span>
            </header>

            {dashboardContent()}
          </main>
        </div>
      ) : (
        <main className="login-page">
          <section className="login-card">
            <div className="logo">MOVIES<span>FILMS</span></div>
            <p className="subtitle">Sua recompensa, seu progresso.</p>

            <h2>
              {mode === "login" ? "Entrar na conta" : "Criar sua conta"}
            </h2>

            <form onSubmit={submit}>
              <label className="field">Número de celular</label>
              <input
                className="login-input"
                type="tel"
                placeholder="DDD + número"
                value={phone}
                onChange={e => setPhone(e.target.value)}
                required
              />

              {mode === "register" && (
                <>
                  <label className="field">E-mail</label>
                  <input
                    className="login-input"
                    type="email"
                    placeholder="seuemail@exemplo.com"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    required
                  />
                </>
              )}

              <label className="field">Senha</label>
              <input
                className="login-input"
                type="password"
                placeholder="Mínimo de 8 caracteres"
                value={password}
                onChange={e => setPassword(e.target.value)}
                minLength={8}
                maxLength={72}
                required
              />

              <button className="primary-button" disabled={loading}>
                {loading
                  ? "Aguarde..."
                  : mode === "login" ? "Entrar" : "Cadastrar"}
              </button>
            </form>

            {mode === "login" && (
              <button
                className="switch-button"
                onClick={() => {
                  setRecoveryMode(true);
                  setMessage("");
                }}
              >
                Esqueceu sua senha?
              </button>
            )}

            <button
              className="switch-button"
              onClick={() => {
                setMode(mode === "login" ? "register" : "login");
                setMessage("");
              }}
            >
              {mode === "login"
                ? "Ainda não tem conta? Cadastre-se"
                : "Já tem conta? Entrar"}
            </button>

            {message && <p className="message">{message}</p>}

            <p className="muted">© 2027 MOVIESFILMS</p>
          </section>
        </main>
      )}
    </>
  );
}

createRoot(document.getElementById("root")).render(<App />);
