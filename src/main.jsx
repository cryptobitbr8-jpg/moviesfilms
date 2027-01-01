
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

  // Cadastro e login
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
        setMessage(data.message || "Operação realizada com sucesso.");
      }
    } catch {
      setMessage("Erro de conexão. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  // Verificar sessão do usuário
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

  // Sair da conta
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
      setMessage("Você saiu da sua conta.");
    } catch {
      setMessage("Erro ao sair da conta. Tente novamente.");
    }
  }

  // Verificar sessão ao abrir o site
  React.useEffect(() => {
    checkSession();
  }, []);

  return (
    <main style={styles.page}>
      <section style={styles.card}>
        <div style={styles.logo}>
          MOVIES<span>FILMS</span>
        </div>

        <p style={styles.subtitle}>
          Sua recompensa, seu progresso.
        </p>

       
{recoveryMode ? (
  <>
    <h2>Recuperar senha</h2>

    <p>
      Informe o e-mail cadastrado na sua conta.
    </p>

    <form
      onSubmit={async e => {
        e.preventDefault();
        setMessage("Enviando solicitação...");

        try {
          const response = await fetch("/api/forgot-password", {
            method: "POST",
            headers: {
              "Content-Type": "application/json"
            },
            body: JSON.stringify({
              email: recoveryEmail
            })
          });

          const data = await response.json();

          setMessage(
            data.message ||
            data.error ||
            "Não foi possível processar a solicitação."
          );
        } catch (error) {
          setMessage("Erro de conexão. Tente novamente.");
        }
      }}
    >
      <label style={styles.label}>
        E-mail cadastrado
      </label>

      <input
        style={styles.input}
        type="email"
        placeholder="seuemail@exemplo.com"
        value={recoveryEmail}
        onChange={e => setRecoveryEmail(e.target.value)}
        required
      />

      <button style={styles.button} type="submit">
        Solicitar recuperação
      </button>
    </form>

    <button
      style={styles.switch}
      onClick={() => {
        setRecoveryMode(false);
        setMessage("");
      }}
    >
      Voltar ao login
    </button>
  </>
) : user ? (

          <>
            <h2>Bem-vindo!</h2>
            <p>Celular: {user.phone}</p>
            <p>Sua conta está conectada.</p>

            <button
              style={styles.button}
              onClick={logout}
            >
              Sair da conta
            </button>
          </>
        ) : (
          <>
            <h2>
              {mode === "login"
                ? "Entrar na conta"
                : "Criar sua conta"}
            </h2>

            <form onSubmit={submit}>
              <label style={styles.label}>
                Número de celular
              </label>

              <input
                style={styles.input}
                type="tel"
                placeholder="DDD + número"
                value={phone}
                onChange={e => setPhone(e.target.value)}
                required
              />

              {mode === "register" && (
                <>
                  <label style={styles.label}>
                    E-mail
                  </label>

                  <input
                    style={styles.input}
                    type="email"
                    placeholder="seuemail@exemplo.com"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    required
                  />
                </>
              )}

              <label style={styles.label}>
                Senha
              </label>

              <input
                style={styles.input}
                type="password"
                placeholder="Mínimo de 8 caracteres"
                value={password}
                onChange={e => setPassword(e.target.value)}
                minLength={8}
                maxLength={72}
                required
              />

              <button
                style={styles.button}
                disabled={loading}
              >
                {loading
                  ? "Aguarde..."
                  : mode === "login"
                    ? "Entrar"
                    : "Cadastrar"}
             </button>

              {mode === "login" && (
                <button
                  type="button"
                  style={styles.switch}
                 onClick={() => {
  setRecoveryMode(true);
  setMessage("");
}}
                >
                  Esqueceu sua senha?
                </button>
              )}
            </form>

            <button
              style={styles.switch}
              onClick={() => {
                setMode(
                  mode === "login" ? "register" : "login"
                );
                setMessage("");
              }}
            >
              {mode === "login"
                ? "Ainda não tem conta? Cadastre-se"
                : "Já tem conta? Entrar"}
            </button>
          </>
        )}

        {message && (
          <p style={styles.message}>
            {message}
          </p>
        )}

        <footer>© 2026 MOVIESFILMS</footer>
      </section>
    </main>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "#101522",
    padding: "20px",
    fontFamily: "Arial, sans-serif",
    color: "#fff"
  },

  card: {
    width: "100%",
    maxWidth: "400px",
    background: "#1c2638",
    padding: "32px",
    borderRadius: "16px",
    boxSizing: "border-box",
    textAlign: "center",
    boxShadow: "0 10px 40px #0005"
  },

  logo: {
    fontSize: "30px",
    fontWeight: "bold",
    letterSpacing: "1px"
  },

  subtitle: {
    color: "#aab6ca",
    marginBottom: "30px"
  },

  label: {
    display: "block",
    textAlign: "left",
    margin: "18px 0 8px"
  },

  input: {
    width: "100%",
    padding: "14px",
    borderRadius: "8px",
    border: "1px solid #46536a",
    background: "#101827",
    color: "#fff",
    boxSizing: "border-box",
    fontSize: "16px"
  },

  button: {
    width: "100%",
    padding: "15px",
    marginTop: "22px",
    border: "none",
    borderRadius: "8px",
    background: "#2878e5",
    color: "#fff",
    fontSize: "16px",
    fontWeight: "bold",
    cursor: "pointer"
  },

  switch: {
    background: "transparent",
    border: "none",
    color: "#80b4ff",
    marginTop: "20px",
    cursor: "pointer",
    fontSize: "14px"
  },

  message: {
    background: "#101827",
    padding: "12px",
    borderRadius: "8px",
    overflowWrap: "anywhere"
  }
};

createRoot(document.getElementById("root")).render(<App />);
