import React, { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";

const money = (cents) =>
  (Number(cents || 0) / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });

const api = async (path, options = {}) => {
  const response = await fetch(path, {
    credentials: "include",
    cache: "no-store",
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {}),
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Não foi possível concluir a operação.");
  return data;
};

function App() {
  const [mode, setMode] = useState("login");
  const [user, setUser] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [tab, setTab] = useState("inicio");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  // Autenticação e recuperação
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [recoveryEmail, setRecoveryEmail] = useState("");
  const [resetToken, setResetToken] = useState(
    () => new URLSearchParams(window.location.search).get("reset") || ""
  );
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");

  // Membros e aprovações
  const [members, setMembers] = useState([]);
  const [memberSearch, setMemberSearch] = useState("");
  const [membersLoading, setMembersLoading] = useState(false);
  const [selectedMember, setSelectedMember] = useState(null);
  const [editMember, setEditMember] = useState({ name: "", phone: "", email: "" });
  const [applications, setApplications] = useState([]);
  const [adminBusy, setAdminBusy] = useState(false);

  // Vídeos e carteira
  const [videos, setVideos] = useState([]);
  const [videosLoading, setVideosLoading] = useState(false);
  const [balanceCents, setBalanceCents] = useState(null);
  const [selectionDate, setSelectionDate] = useState("");
  const [watchSession, setWatchSession] = useState(null);
  const [remainingMs, setRemainingMs] = useState(0);
  const [watchMessage, setWatchMessage] = useState("");
  const completionLock = useRef(false);

  // Administração de vídeos
  const [adminVideos, setAdminVideos] = useState([]);
  const [videoForm, setVideoForm] = useState({
    title: "", description: "", video_url: "", status: "active",
  });
  const [editingVideoId, setEditingVideoId] = useState(null);
  const [videoAdminBusy, setVideoAdminBusy] = useState(false);
  const [videoAdminMessage, setVideoAdminMessage] = useState("");

  const verifyAdmin = useCallback(async () => {
    try {
      const data = await api("/api/admin/check");
      setIsAdmin(data.success === true && data.admin === true);
      return data.success === true && data.admin === true;
    } catch {
      setIsAdmin(false);
      return false;
    }
  }, []);

  const loadVideos = useCallback(async () => {
    setVideosLoading(true);
    setWatchMessage("");
    try {
      const data = await api("/api/videos");
      setVideos(Array.isArray(data.videos) ? data.videos : []);
      setSelectionDate(data.selection_date || "");
      if (Number.isFinite(Number(data.balance_cents))) {
        setBalanceCents(Number(data.balance_cents));
      }
    } catch (error) {
      setWatchMessage(error.message);
    } finally {
      setVideosLoading(false);
    }
  }, []);

  const loadAdminVideos = useCallback(async () => {
    setVideoAdminBusy(true);
    setVideoAdminMessage("");
    try {
      const data = await api("/api/admin/videos");
      setAdminVideos(Array.isArray(data.videos) ? data.videos : []);
    } catch (error) {
      setVideoAdminMessage(error.message);
    } finally {
      setVideoAdminBusy(false);
    }
  }, []);

  const loadMembers = useCallback(async (search = "") => {
    setMembersLoading(true);
    try {
      const data = await api(`/api/admin/members?search=${encodeURIComponent(search)}`);
      setMembers(Array.isArray(data.members) ? data.members : []);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setMembersLoading(false);
    }
  }, []);

  const loadApplications = useCallback(async () => {
    try {
      const data = await api("/api/admin/applications");
      setApplications(Array.isArray(data.applications) ? data.applications : []);
    } catch (error) {
      setMessage(error.message);
    }
  }, []);

  const checkSession = useCallback(async () => {
    try {
      const data = await api("/api/me");
      setUser(data.user);
      const admin = await verifyAdmin();
      if (!admin && data.user?.role === "member") {
        const videosData = await api("/api/videos");
        setVideos(videosData.videos || []);
        setSelectionDate(videosData.selection_date || "");
        setBalanceCents(Number(videosData.balance_cents || 0));
      }
    } catch {
      setUser(null);
      setIsAdmin(false);
    }
  }, [verifyAdmin]);

  useEffect(() => {
    if (resetToken) setMode("reset");
    checkSession();
  }, [checkSession, resetToken]);

  useEffect(() => {
    if (!watchSession) return undefined;
    const update = () => {
      const left = Math.max(
        0,
        watchSession.minimumWatchMs - (Date.now() - watchSession.startedAt)
      );
      setRemainingMs(left);
      if (left <= 0 && !completionLock.current) {
        completionLock.current = true;
        completeVideo(watchSession);
      }
    };
    update();
    const timer = window.setInterval(update, 250);
    return () => window.clearInterval(timer);
  }, [watchSession]);

  async function submitAuth(event) {
    event.preventDefault();
    setMessage("");
    if (mode === "register") {
      const cleanName = name.trim().replace(/\s+/g, " ");
      if (cleanName.length < 3 || cleanName.length > 120) {
        setMessage("Informe seu nome completo.");
        return;
      }
      if (password !== confirmPassword) {
        setMessage("As senhas não coincidem.");
        return;
      }
    }
    setLoading(true);
    try {
      if (mode === "register") {
        const data = await api("/api/register", {
          method: "POST",
          body: JSON.stringify({
            name: name.trim().replace(/\s+/g, " "),
            phone,
            email,
            password,
          }),
        });
        setMode("login");
        setName(""); setPhone(""); setEmail("");
        setPassword(""); setConfirmPassword("");
        setMessage(data.message || "Cadastro enviado para aprovação.");
        return;
      }
      const data = await api("/api/login", {
        method: "POST",
        body: JSON.stringify({ phone, password }),
      });
      setUser(data.user);
      setTab("inicio");
      setPassword("");
      const admin = await verifyAdmin();
      if (!admin && data.user?.role === "member") {
        const videosData = await api("/api/videos");
        setVideos(videosData.videos || []);
        setSelectionDate(videosData.selection_date || "");
        setBalanceCents(Number(videosData.balance_cents || 0));
      }
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  async function requestRecovery(event) {
    event.preventDefault();
    setLoading(true);
    setMessage("");
    try {
      const data = await api("/api/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email: recoveryEmail }),
      });
      setMessage(data.message || "Se o e-mail estiver cadastrado, a solicitação será processada.");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  async function resetPassword(event) {
    event.preventDefault();
    if (newPassword.length < 8 || newPassword.length > 72) {
      setMessage("A senha deve ter entre 8 e 72 caracteres.");
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setMessage("As senhas não coincidem.");
      return;
    }
    setLoading(true);
    setMessage("");
    try {
      const data = await api("/api/reset-password", {
        method: "POST",
        body: JSON.stringify({ token: resetToken, password: newPassword }),
      });
      window.history.replaceState({}, "", "/");
      setResetToken("");
      setNewPassword(""); setConfirmNewPassword("");
      setMode("login");
      setMessage(data.message || "Senha alterada. Entre novamente.");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  async function logout() {
    try {
      await api("/api/logout", { method: "POST" });
    } catch (error) {
      setMessage(error.message);
      return;
    }
    setUser(null); setIsAdmin(false); setTab("inicio");
    setVideos([]); setBalanceCents(null); setWatchSession(null);
    setApplications([]); setMembers([]); setAdminVideos([]);
    completionLock.current = false;
    setMessage("Você saiu da sua conta.");
  }

  async function navigate(next) {
    setTab(next);
    setMessage("");
    if (next === "videos" || next === "saldo" || next === "ganhos") {
      if (!isAdmin) await loadVideos();
    }
    if (next === "adminVideos") await loadAdminVideos();
    if (next === "members") await loadMembers(memberSearch);
    if (next === "applications") await loadApplications();
  }

  async function decideApplication(id, status) {
    if (!window.confirm(status === "active" ? "Aprovar este cadastro?" : "Rejeitar esta solicitação?")) return;
    setAdminBusy(true);
    try {
      const data = await api(`/api/admin/applications/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setMessage(data.message || "Solicitação atualizada.");
      await loadApplications();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setAdminBusy(false);
    }
  }

  async function openMember(id) {
    setAdminBusy(true);
    try {
      const data = await api(`/api/admin/members/${id}`);
      const m = data.member;
      setSelectedMember(m);
      setEditMember({ name: m.name || "", phone: m.phone || "", email: m.email || "" });
    } catch (error) {
      setMessage(error.message);
    } finally {
      setAdminBusy(false);
    }
  }

  async function saveMember(event) {
    event.preventDefault();
    if (!selectedMember) return;
    setAdminBusy(true);
    try {
      const data = await api(`/api/admin/members/${selectedMember.id}`, {
        method: "PATCH",
        body: JSON.stringify(editMember),
      });
      setSelectedMember(data.member);
      setMessage(data.message || "Cadastro atualizado.");
      await loadMembers(memberSearch);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setAdminBusy(false);
    }
  }

  async function startVideo(video) {
    if (watchSession || video.completed) return;
    setWatchMessage("");
    completionLock.current = false;
    try {
      const data = await api(`/api/videos/${video.id}/start`, { method: "POST" });
      setWatchSession({
        videoId: video.id,
        watchToken: data.watch_token,
        startedAt: Number(data.started_at),
        minimumWatchMs: Number(data.minimum_watch_ms) || 8000,
        expiresAt: Number(data.expires_at),
      });
      setRemainingMs(Number(data.minimum_watch_ms) || 8000);
      setWatchMessage("Visualização iniciada. Aguarde a contagem mínima.");
    } catch (error) {
      setWatchMessage(error.message);
      await loadVideos();
    }
  }

  async function completeVideo(session) {
    try {
      const data = await api(`/api/videos/${session.videoId}/complete`, {
        method: "POST",
        body: JSON.stringify({ watch_token: session.watchToken }),
      });
      if (Number.isFinite(Number(data.balance_cents))) {
        setBalanceCents(Number(data.balance_cents));
      }
      setWatchMessage(data.message || "Recompensa registrada com sucesso.");
      setWatchSession(null);
      await loadVideos();
    } catch (error) {
      setWatchMessage(error.message);
      setWatchSession(null);
      await loadVideos();
    } finally {
      completionLock.current = false;
    }
  }

  function cancelWatch() {
    setWatchSession(null);
    setRemainingMs(0);
    completionLock.current = false;
    setWatchMessage("Contagem interrompida. Inicie novamente quando desejar.");
  }

  function resetVideoForm() {
    setVideoForm({ title: "", description: "", video_url: "", status: "active" });
    setEditingVideoId(null);
  }

  async function saveVideo(event) {
    event.preventDefault();
    setVideoAdminBusy(true);
    setVideoAdminMessage("");
    try {
      const path = editingVideoId
        ? `/api/admin/videos/${editingVideoId}`
        : "/api/admin/videos";
      const data = await api(path, {
        method: editingVideoId ? "PATCH" : "POST",
        body: JSON.stringify(videoForm),
      });
      setVideoAdminMessage(data.message || "Vídeo salvo.");
      resetVideoForm();
      await loadAdminVideos();
    } catch (error) {
      setVideoAdminMessage(error.message);
    } finally {
      setVideoAdminBusy(false);
    }
  }

  function editVideo(video) {
    setEditingVideoId(video.id);
    setVideoForm({
      title: video.title || "",
      description: video.description || "",
      video_url: video.video_url || "",
      status: video.status || "active",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function toggleVideo(video) {
    setVideoAdminBusy(true);
    try {
      await api(`/api/admin/videos/${video.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          status: video.status === "active" ? "inactive" : "active",
        }),
      });
      await loadAdminVideos();
    } catch (error) {
      setVideoAdminMessage(error.message);
    } finally {
      setVideoAdminBusy(false);
    }
  }

  const nav = (id, label, icon) => (
    <button className={`nav ${tab === id ? "selected" : ""}`} onClick={() => navigate(id)} key={id}>
      <span>{icon}</span>{label}
    </button>
  );

  if (!user) {
    return (
      <div className="auth-page">
        <style>{styles}</style>
        <form className="auth-card" onSubmit={
          mode === "recovery" ? requestRecovery :
          mode === "reset" ? resetPassword : submitAuth
        }>
          <div className="logo">MOVIES<span>FILMS</span></div>
          <p className="muted center">
            {mode === "register" ? "Crie sua conta" :
             mode === "recovery" ? "Recuperar acesso" :
             mode === "reset" ? "Definir nova senha" : "Acesse sua conta"}
          </p>

          {mode === "register" && <>
            <Field label="Nome completo"><input required value={name} onChange={e => setName(e.target.value)} autoComplete="name" /></Field>
            <Field label="E-mail"><input required type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" /></Field>
            <Field label="Celular"><input required value={phone} onChange={e => setPhone(e.target.value)} placeholder="DDD + número" autoComplete="tel" /></Field>
            <Field label="Senha"><input required type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="new-password" /></Field>
            <Field label="Confirmar senha"><input required type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} autoComplete="new-password" /></Field>
          </>}

          {mode === "login" && <>
            <Field label="Celular"><input required value={phone} onChange={e => setPhone(e.target.value)} autoComplete="tel" /></Field>
            <Field label="Senha"><input required type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" /></Field>
          </>}

          {mode === "recovery" && <Field label="E-mail cadastrado"><input required type="email" value={recoveryEmail} onChange={e => setRecoveryEmail(e.target.value)} /></Field>}

          {mode === "reset" && <>
            <Field label="Nova senha"><input required type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} /></Field>
            <Field label="Confirmar nova senha"><input required type="password" value={confirmNewPassword} onChange={e => setConfirmNewPassword(e.target.value)} /></Field>
          </>}

          {message && <div className="notice">{message}</div>}
          <button className="primary" disabled={loading}>
            {loading ? "Aguarde..." :
             mode === "register" ? "Criar cadastro" :
             mode === "recovery" ? "Enviar solicitação" :
             mode === "reset" ? "Salvar nova senha" : "Entrar"}
          </button>
          <div className="auth-links">
            {mode === "login" && <>
              <button type="button" onClick={() => { setMode("register"); setMessage(""); }}>Criar uma conta</button>
              <button type="button" onClick={() => { setMode("recovery"); setMessage(""); }}>Esqueci minha senha</button>
            </>}
            {mode !== "login" && <button type="button" onClick={() => { setMode("login"); setMessage(""); }}>Voltar para entrar</button>}
          </div>
          {mode === "register" && <p className="tiny">O cadastro fica pendente até a aprovação do administrador.</p>}
        </form>
      </div>
    );
  }

  return (
    <div className="layout">
      <style>{styles}</style>
      <aside className="sidebar">
        <div className="logo side-logo">MOVIES<span>FILMS</span></div>
        <div className="user-mini">
          <b>{user.name}</b>
          <small>{isAdmin ? "Administrador" : "Membro"}</small>
        </div>
        {nav("inicio", "Início", "⌂")}
        {!isAdmin && <>
          {nav("videos", "Assistir vídeos", "▶")}
          {nav("saldo", "Meu saldo", "R$")}
          {nav("ganhos", "Histórico de ganhos", "▤")}
        </>}
        {nav("perfil", "Meu perfil", "♙")}
        {isAdmin && <div className="admin-nav">
          <div className="nav-caption">ADMINISTRAÇÃO</div>
          {nav("applications", "Aprovar cadastros", "✓")}
          {nav("members", "Gerenciar membros", "♙")}
          {nav("adminVideos", "Gerenciar vídeos", "▶")}
          {nav("adminFinance", "Financeiro", "▤")}
          {nav("adminSettings", "Configurações", "⚙")}
        </div>}
        <button className="logout" onClick={logout}>Sair da conta</button>
      </aside>

      <main className="main">
        <header className="topbar">
          <div><b>{isAdmin ? "Painel administrativo" : "Área do membro"}</b><small> · MOVIESFILMS</small></div>
          <span className="online">● Sistema online</span>
        </header>

        {message && <div className="notice page-notice">{message}<button onClick={() => setMessage("")}>×</button></div>}

        {tab === "inicio" && <Dashboard
          user={user} isAdmin={isAdmin} balanceCents={balanceCents}
          onVideos={() => navigate("videos")} onAdminVideos={() => navigate("adminVideos")}
          onApplications={() => navigate("applications")} onMembers={() => navigate("members")}
        />}

        {tab === "perfil" && <section className="panel">
          <h2>Meu perfil</h2>
          <Info label="Nome completo" value={user.name} />
          <Info label="Celular" value={user.phone} />
          <Info label="E-mail" value={user.email} />
          <Info label="Tipo de conta" value={isAdmin ? "Administrador" : "Membro"} />
        </section>}

        {tab === "videos" && !isAdmin && <section className="panel">
          <div className="section-head">
            <div><h2>Vídeos disponíveis</h2><p className="muted">Seleção diária compartilhada · {selectionDate || "Data não informada"}</p></div>
            <button className="secondary" onClick={loadVideos} disabled={videosLoading}>Atualizar</button>
          </div>
          <div className="balance-strip"><span>Saldo disponível</span><b>{money(balanceCents)}</b></div>
          <p className="muted">Cada vídeo elegível paga R$ 1,28 após o tempo mínimo de 8 segundos. A confirmação e o crédito são feitos pelo servidor.</p>
          {watchMessage && <div className="notice">{watchMessage}</div>}
          {watchSession && <div className="watch-status">
            <b>Visualização em andamento</b>
            <span>{remainingMs > 0 ? `Aguarde ${Math.ceil(remainingMs / 1000)} segundo(s).` : "Registrando recompensa..."}</span>
            <button className="secondary" onClick={cancelWatch}>Interromper</button>
          </div>}
          {videosLoading ? <p>Carregando vídeos...</p> :
            videos.length === 0 ? <div className="empty">Não há vídeos disponíveis na seleção de hoje.</div> :
            <div className="video-grid">{videos.map(video => <VideoCard
              key={video.id} video={video}
              busy={Boolean(watchSession)}
              onStart={() => startVideo(video)}
            />)}</div>}
        </section>}

        {tab === "saldo" && !isAdmin && <section className="panel">
          <h2>Meu saldo</h2>
          <div className="big-balance">{money(balanceCents)}</div>
          <p className="muted">Valor consultado diretamente no servidor. Atualize para consultar o saldo mais recente.</p>
          <button className="primary compact" onClick={loadVideos} disabled={videosLoading}>Atualizar saldo</button>
        </section>}

        {tab === "ganhos" && !isAdmin && <section className="panel">
          <h2>Histórico de ganhos</h2>
          <div className="balance-strip"><span>Saldo atual</span><b>{money(balanceCents)}</b></div>
          <p className="muted">A API atual disponibiliza o saldo consolidado e a situação de conclusão dos vídeos do dia, mas ainda não possui uma rota de extrato detalhado.</p>
          <button className="secondary" onClick={loadVideos}>Atualizar dados</button>
          <div className="simple-list">{videos.filter(v => v.completed).map(v => <div key={v.id}><span>{v.title}</span><b>+ R$ 1,28</b></div>)}</div>
        </section>}

        {tab === "applications" && isAdmin && <section className="panel">
          <div className="section-head"><h2>Solicitações de cadastro</h2><button className="secondary" onClick={loadApplications}>Atualizar</button></div>
          {applications.length === 0 ? <div className="empty">Nenhuma solicitação pendente.</div> :
            applications.map(item => <div className="list-card" key={item.id}>
              <div><b>{item.name}</b><p>{item.phone} · {item.email}</p></div>
              <div className="actions">
                <button className="primary compact" disabled={adminBusy} onClick={() => decideApplication(item.id, "active")}>Aprovar</button>
                <button className="danger compact" disabled={adminBusy} onClick={() => decideApplication(item.id, "rejected")}>Rejeitar</button>
              </div>
            </div>)}
        </section>}

        {tab === "members" && isAdmin && <section className="panel">
          <div className="section-head"><h2>Gerenciar membros</h2><button className="secondary" onClick={() => loadMembers(memberSearch)}>Atualizar</button></div>
          <form className="search-row" onSubmit={e => { e.preventDefault(); loadMembers(memberSearch); }}>
            <input value={memberSearch} onChange={e => setMemberSearch(e.target.value)} placeholder="Pesquisar por nome, celular ou e-mail" />
            <button className="primary compact">Pesquisar</button>
          </form>
          {membersLoading ? <p>Carregando...</p> : members.map(m => <div className="list-card" key={m.id}>
            <div><b>{m.name}</b><p>{m.phone} · {m.email}</p><small>{m.status} · {m.role}</small></div>
            <button className="secondary" onClick={() => openMember(m.id)}>Ver / editar</button>
          </div>)}
          {selectedMember && <form className="edit-box" onSubmit={saveMember}>
            <div className="section-head"><h3>Editar membro #{selectedMember.id}</h3><button type="button" className="text-button" onClick={() => setSelectedMember(null)}>Fechar</button></div>
            <Field label="Nome completo"><input required value={editMember.name} onChange={e => setEditMember({ ...editMember, name: e.target.value })} /></Field>
            <Field label="Celular"><input required value={editMember.phone} onChange={e => setEditMember({ ...editMember, phone: e.target.value })} /></Field>
            <Field label="E-mail"><input required type="email" value={editMember.email} onChange={e => setEditMember({ ...editMember, email: e.target.value })} /></Field>
            <button className="primary compact" disabled={adminBusy}>Salvar alterações</button>
          </form>}
        </section>}

        {tab === "adminVideos" && isAdmin && <section className="panel">
          <h2>Gerenciar vídeos</h2>
          <p className="muted">Cadastre links HTTPS do YouTube. A recompensa é definida pelo servidor em R$ 1,28 por vídeo.</p>
          {videoAdminMessage && <div className="notice">{videoAdminMessage}</div>}
          <form className="video-form" onSubmit={saveVideo}>
            <Field label="Título"><input required maxLength="150" value={videoForm.title} onChange={e => setVideoForm({ ...videoForm, title: e.target.value })} /></Field>
            <Field label="Descrição"><textarea rows="3" value={videoForm.description} onChange={e => setVideoForm({ ...videoForm, description: e.target.value })} /></Field>
            <Field label="Link do YouTube"><input required type="url" placeholder="https://www.youtube.com/watch?v=..." value={videoForm.video_url} onChange={e => setVideoForm({ ...videoForm, video_url: e.target.value })} /></Field>
            <Field label="Status"><select value={videoForm.status} onChange={e => setVideoForm({ ...videoForm, status: e.target.value })}><option value="active">Ativo</option><option value="inactive">Inativo</option></select></Field>
            <div className="actions">
              <button className="primary compact" disabled={videoAdminBusy}>{videoAdminBusy ? "Salvando..." : editingVideoId ? "Salvar edição" : "Cadastrar vídeo"}</button>
              {editingVideoId && <button type="button" className="secondary" onClick={resetVideoForm}>Cancelar edição</button>}
            </div>
          </form>
          <div className="section-head list-heading"><h3>Biblioteca de vídeos</h3><button className="secondary" onClick={loadAdminVideos}>Atualizar</button></div>
          {adminVideos.map(v => <div className="list-card" key={v.id}>
            <div><b>{v.title}</b><p>{v.description || "Sem descrição"}</p><small>{v.status === "active" ? "Ativo" : "Inativo"} · {money(v.reward_cents ?? 128)}</small></div>
            <div className="actions">
              <button className="secondary" onClick={() => editVideo(v)}>Editar</button>
              <button className="secondary" disabled={videoAdminBusy} onClick={() => toggleVideo(v)}>{v.status === "active" ? "Desativar" : "Ativar"}</button>
            </div>
          </div>)}
          {adminVideos.length === 0 && <div className="empty">Nenhum vídeo cadastrado ou lista ainda não carregada.</div>}
        </section>}

        {(tab === "adminFinance" || tab === "adminSettings") && isAdmin && <section className="panel">
          <h2>{tab === "adminFinance" ? "Financeiro" : "Configurações"}</h2>
          <div className="empty">
            {tab === "adminFinance"
              ? "O backend atual ainda não disponibiliza rotas administrativas para extrato, saques ou ajustes financeiros. Nenhum saldo é alterado nesta tela."
              : "As configurações gerais e convites ainda não possuem rotas correspondentes no backend atual."}
          </div>
        </section>}
      </main>
    </div>
  );
}

function Field({ label, children }) {
  return <label className="field"><span>{label}</span>{children}</label>;
}

function Info({ label, value }) {
  return <div className="info-row"><span>{label}</span><b>{value || "—"}</b></div>;
}

function Dashboard({ user, isAdmin, balanceCents, onVideos, onAdminVideos, onApplications, onMembers }) {
  if (isAdmin) return <div>
    <section className="hero admin-hero"><div><span className="eyebrow">CONTROLE DA PLATAFORMA</span><h1>Bem-vindo, {user.name.split(" ")[0]}.</h1><p>Gerencie membros, aprovações e a biblioteca de vídeos do MOVIESFILMS.</p></div><div className="hero-icon">⚙</div></section>
    <div className="dashboard-grid">
      <button className="dash-card" onClick={onApplications}><span>✓</span><b>Aprovar cadastros</b><small>Analisar novas solicitações de membros.</small></button>
      <button className="dash-card" onClick={onMembers}><span>♙</span><b>Gerenciar membros</b><small>Pesquisar, consultar e editar cadastros.</small></button>
      <button className="dash-card" onClick={onAdminVideos}><span>▶</span><b>Gerenciar vídeos</b><small>Cadastrar, editar e desativar vídeos.</small></button>
    </div>
  </div>;
  return <div>
    <section className="hero"><div><span className="eyebrow">SUA ÁREA DE MEMBRO</span><h1>Olá, {user.name.split(" ")[0]}!</h1><p>Acesse as atividades disponíveis e acompanhe seu saldo.</p><button className="primary compact" onClick={onVideos}>Ver vídeos disponíveis</button></div><div className="hero-icon">▶</div></section>
    <div className="dashboard-grid">
      <div className="dash-card static"><span>R$</span><b>Seu saldo</b><strong>{balanceCents === null ? "—" : money(balanceCents)}</strong><small>Valor informado pelo servidor.</small></div>
      <button className="dash-card" onClick={onVideos}><span>▶</span><b>Vídeos do dia</b><small>Confira a seleção diária de atividades.</small></button>
    </div>
    <section className="panel welcome-panel"><h2>Como funciona</h2><p>Abra um vídeo disponível e inicie a contagem. Após o mínimo de 8 segundos, o sistema solicita ao servidor a conclusão e o crédito de R$ 1,28, quando elegível.</p></section>
  </div>;
}

function VideoCard({ video, busy, onStart }) {
  const [showPlayer, setShowPlayer] = useState(false);
  const embedUrl = video.embed_url || youtubeEmbed(video.video_url);
  return <article className="video-card">
    <div className="video-thumb">
      {showPlayer && embedUrl
        ? <iframe src={embedUrl} title={video.title} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen />
        : <button className="play-cover" onClick={() => setShowPlayer(true)} disabled={!embedUrl}><span>▶</span><small>{embedUrl ? "Pré-visualizar" : "Link inválido"}</small></button>}
    </div>
    <div className="video-body">
      <div className="video-title-row"><h3>{video.title}</h3>{video.completed && <span className="pill done">Concluído</span>}</div>
      <p>{video.description || "Assista ao vídeo e aguarde a validação do tempo mínimo."}</p>
      <div className="video-foot"><b>Recompensa: R$ 1,28</b>
        {video.completed
          ? <button className="secondary" disabled>Já concluído</button>
          : <button className="primary compact" onClick={onStart} disabled={busy}>Iniciar e contar 8s</button>}
      </div>
    </div>
  </article>;
}

function youtubeEmbed(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return null;
    const host = url.hostname.toLowerCase();
    let id = null;
    if (host === "youtu.be") id = url.pathname.split("/").filter(Boolean)[0];
    else if (["youtube.com", "www.youtube.com", "m.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com"].includes(host)) {
      if (url.pathname === "/watch") id = url.searchParams.get("v");
      else id = url.pathname.match(/^\/(?:embed|shorts|live)\/([a-zA-Z0-9_-]{11})$/)?.[1];
    }
    return /^[a-zA-Z0-9_-]{11}$/.test(id || "") ? `https://www.youtube-nocookie.com/embed/${id}` : null;
  } catch {
    return null;
  }
}

const styles = `
*{box-sizing:border-box}
body{margin:0;background:#090d1d;color:#f7f7ff;font-family:Arial,sans-serif}
button,input,textarea,select{font:inherit}
button{cursor:pointer}
.auth-page{min-height:100vh;display:grid;place-items:center;padding:22px;background:radial-gradient(circle at top,#29205e,#090d1d 68%)}
.auth-card{width:min(100%,430px);padding:32px;border:1px solid #39336d;border-radius:18px;background:#151a31;box-shadow:0 18px 60px #0008}
.logo{font-size:29px;font-weight:900;letter-spacing:1px;text-align:center}
.logo span{color:#f5c400}
.center{text-align:center}
.muted{color:#aeb6d1;line-height:1.6;font-size:13px}
.field{display:block;margin:15px 0;color:#dce0f4;font-size:13px}
.field span{display:block;margin-bottom:7px}
.field input,.field textarea,.field select,.search-row input{width:100%;padding:12px 13px;border:1px solid #45466e;border-radius:9px;background:#0d1227;color:#fff;outline:none}
.field input:focus,.field textarea:focus,.field select:focus,.search-row input:focus{border-color:#9877ff}
.primary,.secondary,.danger{border:0;border-radius:9px;padding:12px 16px;color:#fff;font-weight:700}
.primary{background:linear-gradient(100deg,#5412e8,#8525f5)}
.primary:disabled,.secondary:disabled,.danger:disabled{opacity:.55;cursor:not-allowed}
.auth-card>.primary{width:100%;margin-top:12px;padding:14px}
.secondary{background:#30205f;border:1px solid #6852a6}
.danger{background:#792d42}
.compact{padding:10px 13px;font-size:13px}
.auth-links{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:18px}
.auth-links button,.text-button{border:0;background:none;color:#c5adff;font-size:13px}
.tiny{font-size:11px;color:#aeb6d1;line-height:1.5}
.notice{padding:12px 14px;margin:14px 0;border:1px solid #66552b;border-radius:9px;background:#302817;color:#f5df9a;font-size:13px;line-height:1.5;overflow-wrap:anywhere}
.layout{min-height:100vh;display:flex}
.sidebar{width:250px;flex-shrink:0;padding:22px 15px;background:#10142a;border-right:1px solid #292650}
.side-logo{font-size:23px;padding:10px 0 24px}
.user-mini{padding:13px;margin-bottom:14px;border:1px solid #34315f;border-radius:10px;background:#171b35}
.user-mini b,.user-mini small{display:block;overflow-wrap:anywhere}
.user-mini small{margin-top:6px;color:#aeb6d1}
.nav{display:flex;align-items:center;gap:12px;width:100%;padding:12px;margin:5px 0;border:0;border-radius:9px;background:transparent;color:#e4e5f3;text-align:left}
.nav span{width:22px;font-weight:bold;text-align:center}
.nav.selected{background:linear-gradient(100deg,#4c0bd9,#761ce9)}
.admin-nav{margin-top:18px;padding-top:14px;border-top:1px solid #39345f}
.nav-caption{padding:7px 12px;color:#f5d36a;font-size:10px;font-weight:bold;letter-spacing:1px}
.logout{width:100%;margin-top:22px;padding:11px;border:1px solid #5b4c88;border-radius:8px;background:transparent;color:#fff}
.main{flex:1;min-width:0;padding:24px}
.topbar{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:22px;color:#dce0f4;font-size:13px}
.topbar small{color:#929bb9}
.online{color:#35e68b;font-weight:bold;font-size:12px}
.page-notice{display:flex;justify-content:space-between;gap:15px}
.page-notice button{border:0;background:none;color:inherit;font-size:20px}
.hero{display:flex;justify-content:space-between;align-items:center;gap:20px;min-height:190px;padding:30px;margin-bottom:20px;border:1px solid #54429b;border-radius:16px;background:linear-gradient(110deg,#35134f,#111c48 65%,#172b58)}
.admin-hero{border-color:#8b6b22;background:linear-gradient(110deg,#382b12,#211b35 75%)}
.hero h1{margin:8px 0;font-size:clamp(25px,4vw,40px)}
.hero p{max-width:620px;color:#d9d7ef;line-height:1.6}
.eyebrow{color:#f5d36a;font-size:10px;font-weight:bold;letter-spacing:1.5px}
.hero-icon{font-size:64px;padding:0 18px}
.dashboard-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:15px;margin-bottom:20px}
.dash-card,.panel{padding:20px;border:1px solid #34315f;border-radius:14px;background:#151a32;color:#fff}
.dash-card{text-align:left;display:flex;flex-direction:column;gap:9px;min-height:145px}
.dash-card>span{font-size:25px;color:#c5adff}
.dash-card b{font-size:16px}
.dash-card small{color:#aab2ce;line-height:1.5}
.dash-card strong{font-size:22px;color:#f5d36a}
.dash-card:not(.static):hover{border-color:#9877ff;background:#201b43}
.panel{margin-bottom:18px}
.panel h2{margin:0 0 16px;font-size:20px}
.welcome-panel{border-color:#078d63;background:linear-gradient(110deg,#073b32,#11263a)}
.welcome-panel p{color:#d3eee6;line-height:1.7}
.section-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.section-head h2,.section-head h3{margin:0}
.balance-strip{display:flex;justify-content:space-between;align-items:center;gap:15px;margin:18px 0;padding:17px;border:1px solid #514477;border-radius:11px;background:#201b43}
.balance-strip span{color:#c1c7dd}
.balance-strip b,.big-balance{font-size:25px;color:#f5d36a;font-weight:800}
.big-balance{padding:25px 0;font-size:38px}
.empty{padding:20px;border:1px dashed #55517c;border-radius:12px;color:#b9bfd8;line-height:1.7}
.video-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:15px;margin-top:18px}
.video-card{overflow:hidden;border:1px solid #45406e;border-radius:13px;background:#10152b}
.video-thumb{aspect-ratio:16/9;background:#080b17}
.video-thumb iframe{width:100%;height:100%;border:0}
.play-cover{width:100%;height:100%;min-height:130px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:9px;border:0;background:radial-gradient(circle,#39246e,#090d1d);color:#fff}
.play-cover span{display:grid;place-items:center;width:54px;height:54px;border-radius:50%;background:#7425e9;font-size:22px}
.play-cover small{color:#d5c9ff}
.video-body{padding:15px}
.video-title-row{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}
.video-title-row h3{margin:0;font-size:16px;line-height:1.4}
.video-body p{min-height:38px;color:#aeb6d1;font-size:12px;line-height:1.5}
.video-foot{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}
.video-foot b{font-size:12px;color:#f5d36a}
.pill{padding:5px 8px;border-radius:20px;font-size:10px;white-space:nowrap}
.done{background:#123e32;color:#73e8b4}
.watch-status{display:flex;align-items:center;gap:15px;flex-wrap:wrap;margin:14px 0;padding:14px;border:1px solid #078d63;border-radius:10px;background:#073b32}
.watch-status span{flex:1;color:#d3eee6;font-size:13px}
.list-card{display:flex;justify-content:space-between;align-items:center;gap:15px;margin-top:12px;padding:15px;border:1px solid #514477;border-radius:11px;background:#171b35}
.list-card p{margin:6px 0;color:#aeb6d1;font-size:12px;overflow-wrap:anywhere}
.list-card small{color:#c7b6ff;font-size:11px}
.actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.search-row{display:flex;gap:10px;margin:18px 0}
.search-row input{flex:1;min-width:0}
.edit-box,.video-form{margin-top:20px;padding:18px;border:1px solid #514477;border-radius:12px;background:#10152b}
.video-form{margin-top:15px}
.list-heading{margin-top:25px}
.info-row{display:flex;justify-content:space-between;gap:15px;padding:13px 0;border-bottom:1px solid #34315f}
.info-row span{color:#aeb6d1}
.info-row b{text-align:right;overflow-wrap:anywhere}
.simple-list>div{display:flex;justify-content:space-between;gap:12px;padding:12px 0;border-bottom:1px solid #34315f;font-size:13px}
.simple-list b{color:#73e8b4}
@media(max-width:900px){.sidebar{width:215px}.dashboard-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:650px){.layout{display:block}.sidebar{width:100%;padding:12px;display:flex;gap:7px;flex-wrap:wrap;align-items:center}.side-logo{width:100%;padding:6px 0;font-size:21px}.user-mini{width:100%;margin:0 0 7px}.nav{width:auto;flex:1 1 42%;font-size:12px;margin:2px 0;padding:10px}.admin-nav{display:contents}.nav-caption{width:100%}.logout{width:auto;margin:0 0 0 auto}.main{padding:14px}.hero{padding:20px}.hero-icon{font-size:42px;padding:0}.dashboard-grid,.video-grid{grid-template-columns:1fr}.list-card{align-items:flex-start;flex-direction:column}.search-row{flex-direction:column}.topbar{align-items:flex-start}.balance-strip{align-items:flex-start;flex-direction:column}}
`;

createRoot(document.getElementById("root")).render(<App />);
