
import React, { useState } from "react";
import { createRoot } from "react-dom/client";

export default function App() {
  const [mode, setMode] = useState("login");
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [recoveryEmail, setRecoveryEmail] = useState("");
  const [resetToken, setResetToken] = useState(
    () => new URLSearchParams(window.location.search).get("reset") || ""
  );
  const [resetPassword, setResetPassword] = useState("");
  const [resetConfirmPassword, setResetConfirmPassword] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [user, setUser] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("inicio");

  const [members, setMembers] = useState([]);
  const [memberSearch, setMemberSearch] = useState("");
  const [membersLoading, setMembersLoading] = useState(false);
  const [membersError, setMembersError] = useState("");

  const [selectedMember, setSelectedMember] = useState(null);
  const [memberMode, setMemberMode] = useState("");
  const [memberLoading, setMemberLoading] = useState(false);
  const [memberSaving, setMemberSaving] = useState(false);
  const [memberMessage, setMemberMessage] = useState("");
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editEmail, setEditEmail] = useState("");

  const [applications, setApplications] = useState([]);
  const [applicationsLoading, setApplicationsLoading] = useState(false);
  const [applicationsError, setApplicationsError] = useState("");
  const [applicationAction, setApplicationAction] = useState(null);
  const [applicationMessage, setApplicationMessage] = useState("");

  async function verifyAdmin() {
    try {
      const response = await fetch("/api/admin/check", {
        credentials: "include"
      });

      if (!response.ok) {
        setIsAdmin(false);
        return false;
      }

      const data = await response.json();
      const authorized = data.success === true && data.admin === true;
      setIsAdmin(authorized);
      return authorized;
    } catch {
      setIsAdmin(false);
      return false;
    }
  }

  async function loadMembers(search = "") {
    setMembersLoading(true);
    setMembersError("");

    try {
      const response = await fetch(
        `/api/admin/members?search=${encodeURIComponent(search)}`,
        {
          credentials: "include",
          cache: "no-store"
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Não foi possível carregar os membros.");
      }

      setMembers(data.members || []);
    } catch (error) {
      setMembers([]);
      setMembersError(error.message || "Erro ao consultar os membros.");
    } finally {
      setMembersLoading(false);
    }
  }

  async function loadApplications() {
    setApplicationsLoading(true);
    setApplicationsError("");

    try {
      const response = await fetch("/api/admin/applications", {
        credentials: "include",
        cache: "no-store"
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Não foi possível carregar as solicitações.");
      }

      setApplications(data.applications || []);
    } catch (error) {
      setApplications([]);
      setApplicationsError(error.message || "Erro ao carregar solicitações.");
    } finally {
      setApplicationsLoading(false);
    }
  }

  async function decideApplication(applicationId, decision) {
    if (!isAdmin || !applicationId) return;
    if (decision !== "active" && decision !== "rejected") return;

    const confirmation = decision === "active"
      ? "Deseja aprovar este participante?"
      : "Deseja rejeitar esta solicitação?";

    if (!window.confirm(confirmation)) return;

    setApplicationAction(applicationId);
    setApplicationMessage("");
    setApplicationsError("");

    try {
      const response = await fetch(
        `/api/admin/applications/${applicationId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ status: decision })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Não foi possível atualizar a solicitação.");
      }

      await loadApplications();

      setApplicationMessage(
        data.message ||
        (decision === "active"
          ? "Participante aprovado com sucesso!"
          : "Solicitação rejeitada.")
      );
    } catch (error) {
      setApplicationsError(error.message || "Erro ao atualizar solicitação.");
    } finally {
      setApplicationAction(null);
    }
  }

  async function viewMember(memberId) {
    setMemberLoading(true);
    setMemberMessage("");
    setSelectedMember(null);
    setMemberMode("details");

    try {
      const response = await fetch(`/api/admin/members/${memberId}`, {
        credentials: "include",
        cache: "no-store"
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Não foi possível consultar o cadastro.");
      }

      setSelectedMember(data.member || data);
    } catch (error) {
      setMemberMessage(error.message || "Erro ao consultar o membro.");
    } finally {
      setMemberLoading(false);
    }
  }

  async function editMember(memberId) {
    setMemberLoading(true);
    setMemberMessage("");
    setSelectedMember(null);
    setMemberMode("edit");

    try {
      const response = await fetch(`/api/admin/members/${memberId}`, {
        credentials: "include",
        cache: "no-store"
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Não foi possível carregar o cadastro.");
      }

      const member = data.member || data;

      setSelectedMember(member);
      setEditName(member.name || "");
      setEditPhone(member.phone || "");
      setEditEmail(member.email || "");
    } catch (error) {
      setMemberMessage(error.message || "Erro ao carregar o cadastro.");
    } finally {
      setMemberLoading(false);
    }
  }

  async function saveMember(event) {
    event.preventDefault();

    if (!selectedMember || !isAdmin) return;

    const normalizedName = editName.trim().replace(/\s+/g, " ");
    const normalizedPhone = editPhone.trim();
    const normalizedEmail = editEmail.trim();

    if (normalizedName.length < 3 || normalizedName.length > 120) {
      setMemberMessage("Informe um nome válido.");
      return;
    }

    if (!normalizedPhone) {
      setMemberMessage("Informe o número de celular.");
      return;
    }

    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setMemberMessage("Informe um e-mail válido.");
      return;
    }

    setMemberSaving(true);
    setMemberMessage("");

    try {
      const response = await fetch(
        `/api/admin/members/${selectedMember.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            name: normalizedName,
            phone: normalizedPhone,
            email: normalizedEmail
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Não foi possível salvar as alterações.");
      }

      const updatedMember = data.member || data;

      setSelectedMember(updatedMember);
      setEditName(updatedMember.name || normalizedName);
      setEditPhone(updatedMember.phone || normalizedPhone);
      setEditEmail(updatedMember.email || normalizedEmail);
      setMemberMode("details");
      setMemberMessage("Cadastro atualizado com sucesso!");

      await loadMembers(memberSearch);
    } catch (error) {
      setMemberMessage(error.message || "Erro ao salvar as alterações.");
    } finally {
      setMemberSaving(false);
    }
  }

  function closeMemberPanel() {
    setSelectedMember(null);
    setMemberMode("");
    setMemberMessage("");
    setMemberLoading(false);
  }

  async function submitResetPassword(event) {
    event.preventDefault();
    setMessage("");

    if (!resetToken) {
      setMessage("Link de recuperação inválido ou expirado.");
      return;
    }

    if (resetPassword.length < 8 || resetPassword.length > 72) {
      setMessage("A senha deve ter entre 8 e 72 caracteres.");
      return;
    }

    if (resetPassword !== resetConfirmPassword) {
      setMessage("As senhas não coincidem.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          token: resetToken,
          password: resetPassword
        })
      });

      const data = await response.json();

      if (!response.ok) {
        setMessage(data.error || "Não foi possível redefinir sua senha.");
        return;
      }

      setResetPassword("");
      setResetConfirmPassword("");
      setResetToken("");
      window.history.replaceState({}, "", "/");
      setRecoveryMode(false);
      setMode("login");

      setMessage(
        data.message || "Senha alterada com sucesso! Entre com sua nova senha."
      );
    } catch {
      setMessage("Erro de conexão. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    setMessage("");

    if (mode === "register") {
      const normalizedName = name.trim().replace(/\s+/g, " ");

      if (normalizedName.length < 3 || normalizedName.length > 120) {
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
      const response = await fetch(
        mode === "login" ? "/api/login" : "/api/register",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            phone,
            password,
            ...(mode === "register"
              ? {
                  name: name.trim().replace(/\s+/g, " "),
                  email
                }
              : {})
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setMessage(data.error || "Não foi possível continuar.");
        return;
      }

      if (mode === "register" && data.pending) {
        setUser(null);
        setIsAdmin(false);
        setPassword("");
        setConfirmPassword("");
        setName("");
        setPhone("");
        setEmail("");
        setMode("login");

        setMessage(
          data.message ||
          "Solicitação enviada! Aguarde a aprovação do administrador."
        );
        return;
      }

      if (mode === "register") {
        setUser(null);
        setIsAdmin(false);
        setPassword("");
        setConfirmPassword("");
        setName("");
        setPhone("");
        setEmail("");
        setMode("login");

        setMessage(
          data.message ||
          "Solicitação enviada! Aguarde a aprovação do administrador."
        );
        return;
      }

      setUser(data.user);
      setActiveTab("inicio");
      await verifyAdmin();

      setPassword("");
      setConfirmPassword("");
      setMessage("");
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
        setIsAdmin(false);
        return;
      }

      const data = await response.json();
      setUser(data.user);
      await verifyAdmin();
    } catch {
      setUser(null);
      setIsAdmin(false);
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
      setIsAdmin(false);
      setPassword("");
      setConfirmPassword("");
      setActiveTab("inicio");
      setMembers([]);
      setMemberSearch("");
      setApplications([]);
      setApplicationMessage("");
      setApplicationsError("");
      closeMemberPanel();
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
    .logo { font-size: 30px; font-weight: 900; letter-spacing: 1px; }
    .logo span, .brand-name span, .banner h1 span { color: #f5c400; }
    .subtitle { color: #aeb5d0; margin-bottom: 30px; }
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
    .pix-notice {
      margin-top: 16px;
      padding: 12px;
      border: 1px solid #66552b;
      border-radius: 9px;
      background: #302817;
      color: #f5df9a;
      font-size: 12px;
      line-height: 1.6;
      text-align: left;
    }

    .app { min-height: 100vh; display: flex; background: #090d1d; }
    .sidebar {
      width: 255px;
      flex-shrink: 0;
      padding: 22px 15px;
      background: #10142a;
      border-right: 1px solid #292650;
    }
    .brand { text-align: center; padding: 12px 5px 28px; }
    .brand-icon { font-size: 43px; }
    .brand-name { font-size: 25px; font-weight: 900; }
    .brand p { color: #aeb5d0; font-size: 12px; }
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
    .admin-nav {
      margin-top: 18px;
      padding-top: 15px;
      border-top: 1px solid #39345f;
    }
    .admin-label {
      padding: 5px 12px;
      color: #f5d36a;
      font-size: 11px;
      font-weight: bold;
      letter-spacing: 1px;
    }
    .sidebar-note {
      margin-top: 35px;
      padding: 18px 10px;
      border: 1px solid #51428b;
      border-radius: 12px;
      text-align: center;
      color: #f5d34a;
      font-size: 13px;
    }
    .main { flex: 1; min-width: 0; padding: 22px; }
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
    .banner h1 { font-size: clamp(25px, 4vw, 42px); margin: 0 0 8px; }
    .banner p { color: #d9d7ef; margin: 0 0 5px; }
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
    .stat-value { margin: 12px 0 5px; font-size: 21px; font-weight: bold; }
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
    .muted { color: #aab2ce; font-size: 13px; line-height: 1.6; }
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

    /* NOVO PAINEL PRINCIPAL */
    .dashboard-heading {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      margin: 8px 0 18px;
    }
    .dashboard-heading h2 {
      margin: 0 0 5px;
      font-size: 20px;
    }
    .dashboard-heading p {
      margin: 0;
      color: #aab2ce;
      font-size: 13px;
    }
    .dashboard-date {
      color: #c9c1ed;
      font-size: 12px;
      text-align: right;
    }
    .quick-links {
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: 12px;
      margin: 18px 0;
    }
    .quick-link {
      min-width: 0;
      padding: 17px 12px;
      border: 1px solid #40376d;
      border-radius: 12px;
      background: #171b35;
      color: white;
      text-align: left;
      cursor: pointer;
      transition: border-color .2s, transform .2s, background .2s;
    }
    .quick-link:hover {
      border-color: #9877f5;
      background: #211b46;
      transform: translateY(-2px);
    }
    .quick-link-icon {
      display: block;
      margin-bottom: 11px;
      font-size: 25px;
    }
    .quick-link strong {
      display: block;
      margin-bottom: 5px;
      font-size: 13px;
    }
    .quick-link small {
      display: block;
      color: #aab2ce;
      font-size: 11px;
      line-height: 1.4;
    }
    .dashboard-bottom {
      display: grid;
      grid-template-columns: 1.4fr 1fr;
      gap: 16px;
      margin-top: 16px;
    }
    .news-item {
      padding: 13px 0;
      border-bottom: 1px solid #34315f;
    }
    .news-item:last-child { border-bottom: 0; }
    .news-item strong {
      display: block;
      margin-bottom: 5px;
      color: #eeeaff;
      font-size: 14px;
    }
    .news-item p {
      margin: 0;
      color: #aab2ce;
      font-size: 12px;
      line-height: 1.6;
    }
    .dashboard-welcome {
      padding: 22px;
      border: 1px solid #087b61;
      border-radius: 14px;
      background: linear-gradient(110deg, #073b32, #11263a);
    }
    .dashboard-welcome h2 { margin: 0 0 9px; }
    .dashboard-welcome p {
      margin: 0;
      color: #d3eee6;
      font-size: 13px;
      line-height: 1.7;
    }

    .section-title { margin: 0 0 18px; }
    .placeholder {
      padding: 20px;
      border: 1px dashed #55517c;
      border-radius: 12px;
      color: #b9bfd8;
      line-height: 1.7;
      white-space: pre-wrap;
    }
    .admin-banner {
      padding: 25px;
      margin-bottom: 20px;
      border: 1px solid #8b6b22;
      border-radius: 14px;
      background: linear-gradient(110deg, #382b12, #211b35 75%);
    }
    .admin-banner h1 { margin: 0 0 8px; color: #f5d36a; font-size: 27px; }
    .admin-banner p { margin: 0; color: #d6cda9; line-height: 1.6; }
    .admin-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 15px;
    }
    .admin-card {
      min-height: 145px;
      padding: 20px;
      border: 1px solid #514477;
      border-radius: 13px;
      background: #171b35;
      color: white;
      text-align: left;
    }
    .admin-card.clickable {
      cursor: pointer;
      font: inherit;
    }
    .admin-card.clickable:hover {
      border-color: #a58af5;
      background: #211b46;
    }
    .admin-card .admin-icon { font-size: 27px; margin-bottom: 12px; }
    .admin-card h3 { margin: 0 0 8px; font-size: 16px; }
    .admin-card p { margin: 0; color: #aab2ce; font-size: 12px; line-height: 1.5; }
    .admin-card .status { margin-top: 13px; }
    .logout-button {
      margin-top: 20px;
      padding: 11px 15px;
      border: 1px solid #5b4c88;
      border-radius: 8px;
      background: transparent;
      color: white;
      cursor: pointer;
    }
    .members-toolbar {
      display: flex;
      gap: 10px;
      align-items: center;
      margin: 18px 0;
    }
    .members-toolbar .login-input { flex: 1; min-width: 0; }
    .members-refresh, .member-action {
      padding: 12px 16px;
      border: 1px solid #6852a6;
      border-radius: 9px;
      background: #30205f;
      color: white;
      cursor: pointer;
    }
    .members-refresh:disabled, .member-action:disabled {
      opacity: .6;
      cursor: not-allowed;
    }
    .member-item {
      padding: 17px;
      margin-top: 12px;
      border: 1px solid #514477;
      border-radius: 12px;
      background: #171b35;
    }
    .member-item h3 {
      margin: 0 0 12px;
      font-size: 17px;
      overflow-wrap: anywhere;
    }
    .member-details {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 6px 15px;
    }
    .member-details p { margin: 4px 0; overflow-wrap: anywhere; }
    .member-status {
      display: inline-block;
      margin-top: 10px;
      padding: 6px 10px;
      border-radius: 20px;
      background: #123e31;
      color: #63e6a8;
      font-size: 12px;
    }
    .member-status.blocked { background: #4a2028; color: #ff9ba5; }
    .member-status.pending { background: #3a2c12; color: #f5d36a; }
    .members-count { margin: 15px 0; color: #b6bdd8; font-size: 13px; }
    .members-empty {
      padding: 25px;
      margin-top: 15px;
      border: 1px dashed #55517c;
      border-radius: 12px;
      color: #aab2ce;
      text-align: center;
    }
    .member-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 9px;
      margin-top: 14px;
    }
    .member-action.edit { background: #4b3511; border-color: #8b6b22; }
    .member-editor {
      margin-top: 18px;
      padding: 18px;
      border: 1px solid #514477;
      border-radius: 12px;
      background: #10142a;
    }
    .member-editor h3 { margin-top: 0; }
    .member-editor .login-input { margin-bottom: 8px; }
    .member-feedback { margin-top: 12px; }
    .member-close {
      margin-top: 14px;
      padding: 10px 14px;
      border: 1px solid #5b4c88;
      border-radius: 8px;
      background: transparent;
      color: white;
      cursor: pointer;
    }
    .application-item {
      padding: 18px;
      margin-top: 13px;
      border: 1px solid #65512c;
      border-radius: 12px;
      background: #211d31;
    }
    .application-item h3 { margin: 0 0 12px; overflow-wrap: anywhere; }
    .application-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      margin-top: 15px;
    }
    .approve-button, .reject-button {
      padding: 11px 17px;
      border: 0;
      border-radius: 8px;
      color: white;
      font-weight: bold;
      cursor: pointer;
    }
    .approve-button { background: #087a50; }
    .reject-button { background: #9b2938; }
    .approve-button:disabled, .reject-button:disabled {
      opacity: .5;
      cursor: not-allowed;
    }

    .profile-header {
      display: flex;
      align-items: center;
      gap: 18px;
      padding: 22px;
      margin-bottom: 18px;
      border: 1px solid #514477;
      border-radius: 14px;
      background: linear-gradient(110deg, #28164f, #151a32);
    }
    .profile-avatar {
      width: 68px;
      height: 68px;
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 50%;
      background: linear-gradient(135deg, #5412e8, #8525f5);
      font-size: 30px;
    }
    .profile-header h3 {
      margin: 0 0 7px;
      overflow-wrap: anywhere;
    }
    .profile-header p {
      margin: 0;
      color: #aeb5d0;
      font-size: 13px;
    }
    .profile-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 13px;
    }
    .profile-item {
      min-width: 0;
      padding: 16px;
      border: 1px solid #34315f;
      border-radius: 11px;
      background: #10142a;
    }
    .profile-label {
      display: block;
      margin-bottom: 8px;
      color: #929bb9;
      font-size: 12px;
    }
    .profile-value {
      color: #fff;
      font-size: 14px;
      font-weight: bold;
      overflow-wrap: anywhere;
    }
    .profile-security {
      margin-top: 18px;
      padding: 18px;
      border: 1px solid #514477;
      border-radius: 12px;
      background: #171b35;
    }
    .profile-security h3 { margin-top: 0; }
    .profile-security p {
      color: #aeb5d0;
      font-size: 13px;
      line-height: 1.6;
    }
    .profile-readonly {
      margin-top: 18px;
      color: #929bb9;
      font-size: 12px;
      line-height: 1.6;
    }

    @media (max-width: 1000px) {
      .cards { grid-template-columns: repeat(2, 1fr); }
      .content-grid, .dashboard-bottom { grid-template-columns: 1fr; }
      .admin-grid { grid-template-columns: repeat(2, 1fr); }
      .quick-links { grid-template-columns: repeat(3, minmax(0, 1fr)); }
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
      .nav-list { display: flex; overflow-x: auto; gap: 5px; }
      .nav-button { width: auto; flex-shrink: 0; padding: 10px; font-size: 12px; }
      .admin-nav { margin-top: 8px; padding-top: 8px; }
      .admin-label { display: none; }
      .main { padding: 13px; }
      .banner { padding: 20px; }
      .banner-art { font-size: 40px; }
    }
    @media (max-width: 420px) {
      .cards { grid-template-columns: 1fr 1fr; }
      .stat-card { padding: 13px; }
      .stat-value { font-size: 17px; }
      .banner-art { display: none; }
      .task-grid { gap: 6px; }
      .admin-grid { grid-template-columns: 1fr; }
      .members-toolbar { flex-direction: column; align-items: stretch; }
      .members-toolbar .login-input { width: 100%; }
      .member-details { grid-template-columns: 1fr; }
      .member-actions, .application-actions { flex-direction: column; }
      .member-actions button, .application-actions button { width: 100%; }
      .profile-grid { grid-template-columns: 1fr; }
      .profile-header { align-items: flex-start; }
      .quick-links { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .dashboard-heading { align-items: flex-start; flex-direction: column; }
      .dashboard-date { text-align: left; }
    }
  `;

  function navButton(id, icon, label) {
    return (
      <button
        className={`nav-button ${activeTab === id ? "active" : ""}`}
        onClick={() => {
          setActiveTab(id);

          if (id === "membros" && isAdmin) {
            setMemberSearch("");
            closeMemberPanel();
            loadMembers("");
          }

          if (id === "aprovacoes" && isAdmin) {
            setApplicationMessage("");
            loadApplications();
          }
        }}
        key={id}
      >
        <span className="nav-icon">{icon}</span>
        {label}
      </button>
    );
  }

  function adminContent() {
    if (!isAdmin) {
      return (
        <div className="panel">
          <h2>Acesso não autorizado</h2>
          <p className="muted">Esta área é exclusiva para administradores.</p>
        </div>
      );
    }

    if (activeTab === "aprovacoes") {
      return (
        <section className="panel">
          <h2 className="section-title">📋 Aprovar participantes</h2>
          <p className="muted">
            Analise os cadastros enviados. Somente solicitações aprovadas
            poderão acessar a plataforma.
          </p>

          <button
            className="members-refresh"
            onClick={loadApplications}
            disabled={applicationsLoading || applicationAction !== null}
          >
            {applicationsLoading ? "Carregando..." : "Atualizar solicitações"}
          </button>

          {applicationsError && <p className="message">{applicationsError}</p>}
          {applicationMessage && <p className="message">{applicationMessage}</p>}

          <div className="members-count">
            {applicationsLoading
              ? "Consultando solicitações..."
              : `${applications.length} solicitação(ões) pendente(s).`}
          </div>

          {!applicationsLoading &&
            applications.length === 0 &&
            !applicationsError && (
              <div className="members-empty">
                Não há solicitações pendentes no momento.
              </div>
            )}

          {applications.map(application => (
            <article className="application-item" key={application.id}>
              <h3>{application.name || "Nome não informado"}</h3>

              <div className="member-details">
                <p className="muted">Código: {application.id}</p>
                <p className="muted">
                  Celular: {application.phone || "Não informado"}
                </p>
                <p className="muted">
                  E-mail: {application.email || "Não informado"}
                </p>
                <p className="muted">Tipo: Membro</p>
              </div>

              <span className="member-status pending">Pendente</span>

              <div className="application-actions">
                <button
                  className="approve-button"
                  disabled={applicationAction !== null}
                  onClick={() => decideApplication(application.id, "active")}
                >
                  {applicationAction === application.id ? "Aguarde..." : "✓ Aprovar"}
                </button>

                <button
                  className="reject-button"
                  disabled={applicationAction !== null}
                  onClick={() => decideApplication(application.id, "rejected")}
                >
                  {applicationAction === application.id ? "Aguarde..." : "✕ Rejeitar"}
                </button>
              </div>
            </article>
          ))}
        </section>
      );
    }

    if (activeTab === "membros") {
      return (
        <section className="panel">
          <h2 className="section-title">👥 Gerenciar membros</h2>
          <p className="muted">
            Consulte os participantes cadastrados no MOVIESFILMS.
            Pesquise por nome, celular ou e-mail.
          </p>

          <div className="members-toolbar">
            <input
              className="login-input"
              type="search"
              placeholder="Pesquisar nome, celular ou e-mail..."
              value={memberSearch}
              onChange={event => setMemberSearch(event.target.value)}
              onKeyDown={event => {
                if (event.key === "Enter") loadMembers(memberSearch);
              }}
            />
            <button
              className="members-refresh"
              onClick={() => loadMembers(memberSearch)}
              disabled={membersLoading}
            >
              {membersLoading ? "Carregando..." : "Pesquisar"}
            </button>
          </div>

          <button
            className="members-refresh"
            onClick={() => {
              setMemberSearch("");
              closeMemberPanel();
              loadMembers("");
            }}
            disabled={membersLoading}
          >
            Limpar pesquisa e atualizar
          </button>

          {membersError && <p className="message">{membersError}</p>}

          <div className="members-count">
            {membersLoading
              ? "Consultando banco de dados..."
              : `${members.length} membro(s) encontrado(s).`}
          </div>

          {!membersLoading && members.length === 0 && !membersError && (
            <div className="members-empty">Nenhum membro encontrado.</div>
          )}

          {members.map(member => (
            <article className="member-item" key={member.id}>
              <h3>{member.name || "Nome ainda não informado"}</h3>

              <div className="member-details">
                <p className="muted">Código: {member.id}</p>
                <p className="muted">Celular: {member.phone || "Não informado"}</p>
                <p className="muted">E-mail: {member.email || "Não informado"}</p>
                <p className="muted">
                  Tipo: {member.role === "admin" ? "Administrador" : "Membro"}
                </p>
              </div>

              <span className={
                member.status === "active"
                  ? "member-status"
                  : member.status === "pending"
                    ? "member-status pending"
                    : "member-status blocked"
              }>
                {member.status === "active"
                  ? "Ativo"
                  : member.status === "pending"
                    ? "Pendente"
                    : member.status === "rejected"
                      ? "Rejeitado"
                      : "Bloqueado"}
              </span>

              <div className="member-actions">
                <button className="member-action" onClick={() => viewMember(member.id)}>
                  Ver detalhes
                </button>
                <button className="member-action edit" onClick={() => editMember(member.id)}>
                  Editar cadastro
                </button>
              </div>
            </article>
          ))}

          {memberMode && (
            <section className="member-editor">
              <h3>
                {memberMode === "edit" ? "✏️ Editar cadastro" : "👤 Detalhes do membro"}
              </h3>

              {memberLoading && (
                <p className="muted">Carregando informações do cadastro...</p>
              )}

              {memberMessage && (
                <p className="message member-feedback">{memberMessage}</p>
              )}

              {!memberLoading && selectedMember && memberMode === "details" && (
                <>
                  <div className="member-details">
                    <p className="muted">Código: {selectedMember.id}</p>
                    <p className="muted">Nome: {selectedMember.name || "Não informado"}</p>
                    <p className="muted">Celular: {selectedMember.phone || "Não informado"}</p>
                    <p className="muted">E-mail: {selectedMember.email || "Não informado"}</p>
                    <p className="muted">
                      Tipo de conta: {selectedMember.role === "admin" ? "Administrador" : "Membro"}
                    </p>
                    <p className="muted">
                      Situação: {selectedMember.status === "active"
                        ? "Ativo"
                        : selectedMember.status === "pending"
                          ? "Pendente"
                          : selectedMember.status === "rejected"
                            ? "Rejeitado"
                            : "Bloqueado"}
                    </p>
                  </div>
                  <button
                    className="member-action edit"
                    onClick={() => editMember(selectedMember.id)}
                  >
                    Editar este cadastro
                  </button>
                </>
              )}

              {!memberLoading && selectedMember && memberMode === "edit" && (
                <form onSubmit={saveMember}>
                  <label className="field">Nome completo</label>
                  <input
                    className="login-input"
                    type="text"
                    value={editName}
                    onChange={event => setEditName(event.target.value)}
                    minLength={3}
                    maxLength={120}
                    required
                  />

                  <label className="field">Número de celular</label>
                  <input
                    className="login-input"
                    type="tel"
                    value={editPhone}
                    onChange={event => setEditPhone(event.target.value)}
                    required
                  />

                  <label className="field">E-mail</label>
                  <input
                    className="login-input"
                    type="email"
                    value={editEmail}
                    onChange={event => setEditEmail(event.target.value)}
                    required
                  />

                  <p className="muted">
                    Esta edição altera somente nome, celular e e-mail.
                    O tipo de conta, o status e a senha não serão modificados.
                  </p>

                  <button className="primary-button" type="submit" disabled={memberSaving}>
                    {memberSaving ? "Salvando..." : "Salvar alterações"}
                  </button>
                </form>
              )}

              <button className="member-close" onClick={closeMemberPanel}>
                Fechar
              </button>
            </section>
          )}

          <p className="muted" style={{ marginTop: 18 }}>
            A listagem consulta até 100 contas por vez.
          </p>
        </section>
      );
    }

    if (activeTab === "admin") {
      return (
        <>
          <section className="admin-banner">
            <h1>⚙ Painel do Administrador</h1>
            <p>
              Bem-vindo à área de controle do MOVIESFILMS.
              Aqui você poderá acompanhar e administrar a plataforma.
            </p>
          </section>

          <section className="admin-grid">
            <button
              type="button"
              className="admin-card clickable"
              onClick={() => {
                setActiveTab("membros");
                setMemberSearch("");
                closeMemberPanel();
                loadMembers("");
              }}
            >
              <div className="admin-icon">👥</div>
              <h3>Gerenciar membros</h3>
              <p>Consultar e administrar as contas dos participantes.</p>
              <span className="status">Consulta disponível</span>
            </button>

            <button
              type="button"
              className="admin-card clickable"
              onClick={() => {
                setActiveTab("aprovacoes");
                setApplicationMessage("");
                loadApplications();
              }}
            >
              <div className="admin-icon">📋</div>
              <h3>Aprovar participantes</h3>
              <p>Analisar solicitações de entrada na plataforma.</p>
              <span className="status">Disponível</span>
            </button>

            <div className="admin-card">
              <div className="admin-icon">✉️</div>
              <h3>Controle de convites</h3>
              <p>Autorizar ou revogar permissões de convite.</p>
              <span className="status">Em desenvolvimento</span>
            </div>

            <div className="admin-card">
              <div className="admin-icon">🎬</div>
              <h3>Gerenciar tarefas</h3>
              <p>Organizar a biblioteca de vídeos e as tarefas diárias.</p>
              <span className="status">Em desenvolvimento</span>
            </div>

            <div className="admin-card">
              <div className="admin-icon">💰</div>
              <h3>Controle financeiro</h3>
              <p>Consultar movimentações e acompanhar os registros financeiros.</p>
              <span className="status">Em desenvolvimento</span>
            </div>

            <div className="admin-card">
              <div className="admin-icon">💜</div>
              <h3>Fundo de Apoio</h3>
              <p>Acompanhar as contribuições voluntárias registradas.</p>
              <span className="status">Em desenvolvimento</span>
            </div>
          </section>
        </>
      );
    }

    const adminSections = {
      convites: {
        title: "Controle de convites",
        text: "Aqui será possível autorizar ou revogar o direito de convidar novos participantes."
      },
      tarefasAdmin: {
        title: "Gerenciar tarefas",
        text: "Aqui será possível organizar a biblioteca de vídeos e configurar as tarefas."
      },
      financeiroAdmin: {
        title: "Controle financeiro",
        text: "Aqui serão organizados os registros financeiros da plataforma. Nenhum pagamento está sendo processado nesta etapa."
      },
      fundoAdmin: {
        title: "Fundo de Apoio MOVIESFILMS",
        text: "Aqui será possível acompanhar as contribuições voluntárias e o histórico do fundo."
      }
    };

    const section = adminSections[activeTab];
    if (!section) return null;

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

  function memberContent() {
    if (activeTab === "inicio") {
      const firstName = user?.name?.trim().split(/\s+/)[0] || "participante";
      const today = new Date().toLocaleDateString("pt-BR", {
        weekday: "long",
        day: "2-digit",
        month: "long",
        year: "numeric"
      });

      const quickLinks = [
        { id: "tarefas", icon: "▶", title: "Tarefas", description: "Área de atividades" },
        { id: "contrato", icon: "▤", title: "Meu contrato", description: "Informações contratuais" },
        { id: "saldo", icon: "💰", title: "Meu saldo", description: "Área financeira" },
        { id: "suporte", icon: "◉", title: "Suporte", description: "Ajuda e atendimento" },
        { id: "perfil", icon: "♙", title: "Meu perfil", description: "Dados da sua conta" }
      ];

      return (
        <>
          <section className="banner">
            <div>
              <h1>MOVIES<span>FILMS</span></h1>
              <p>Sua recompensa, seu progresso.</p>
              <p>Bem-vindo de volta, {firstName}!</p>
            </div>
            <div className="banner-art">🎬</div>
          </section>

          <section className="dashboard-heading">
            <div>
              <h2>Olá, {firstName}! 👋</h2>
              <p>Este é o resumo da sua área de participação.</p>
            </div>
            <div className="dashboard-date">
              📅 {today}
            </div>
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
              <div className="stat-title">📊 Histórico</div>
              <div className="stat-value">Não disponível</div>
              <div className="stat-note">Histórico ainda não disponível.</div>
            </div>
          </section>

          <section className="dashboard-welcome">
            <h2>Bem-vindo ao MOVIESFILMS!</h2>
            <p>
              Sua área de participação está sendo preparada.
              Aqui você poderá acompanhar as informações da sua conta,
              consultar novidades e acessar as funcionalidades da plataforma.
              Algumas áreas ainda estão em desenvolvimento.
            </p>
          </section>

          <section className="quick-links">
            {quickLinks.map(link => (
              <button
                type="button"
                className="quick-link"
                key={link.id}
                onClick={() => setActiveTab(link.id)}
              >
                <span className="quick-link-icon">{link.icon}</span>
                <strong>{link.title}</strong>
                <small>{link.description}</small>
              </button>
            ))}
          </section>

          <section className="dashboard-bottom">
            <div className="panel">
              <h2>📢 Comunicados e novidades</h2>

              <div className="news-item">
                <strong>Bem-vindo à plataforma!</strong>
                <p>
                  Seu acesso ao MOVIESFILMS está disponível.
                  Acompanhe esta área para futuras informações e comunicados.
                </p>
              </div>

              <div className="news-item">
                <strong>Novas funcionalidades</strong>
                <p>
                  As áreas de tarefas, contrato e financeiro serão
                  disponibilizadas gradualmente, após sua implementação.
                </p>
              </div>

              <div className="news-item">
                <strong>Segurança da conta</strong>
                <p>
                  Mantenha seus dados de acesso em segurança e nunca
                  compartilhe sua senha com outras pessoas.
                </p>
              </div>
            </div>

            <div className="panel donation-panel">
              <h2>💜 Fundo de Apoio</h2>
              <p className="muted">
                O Fundo de Apoio MOVIESFILMS está em preparação.
                Futuramente, esta área poderá apresentar informações
                sobre contribuições voluntárias.
              </p>
              <p className="muted">
                Qualquer contribuição será opcional e não interferirá
                nos direitos ou no acesso do participante.
              </p>
              <span className="status">Em preparação</span>
            </div>
          </section>
        </>
      );
    }

    if (activeTab === "perfil") {
      const accountRole = isAdmin || user?.role === "admin"
        ? "Administrador"
        : "Membro";

      const statusLabels = {
        active: "Ativa",
        pending: "Pendente",
        rejected: "Rejeitada",
        blocked: "Bloqueada"
      };

      const accountStatus = statusLabels[user?.status] || "Não informado";

      const creationDate =
        user?.created_at ||
        user?.createdAt ||
        user?.registered_at ||
        user?.registeredAt ||
        null;

      let formattedCreationDate = "Não disponível";

      if (creationDate) {
        const parsedDate = new Date(creationDate);

        if (!Number.isNaN(parsedDate.getTime())) {
          formattedCreationDate = parsedDate.toLocaleDateString("pt-BR");
        }
      }

      return (
        <section className="panel">
          <h2 className="section-title">👤 Meu perfil</h2>

          <div className="profile-header">
            <div className="profile-avatar">👤</div>
            <div>
              <h3>{user?.name || "Nome não informado"}</h3>
              <p>Conta MOVIESFILMS</p>
              <span className={
                user?.status === "active"
                  ? "member-status"
                  : user?.status === "pending"
                    ? "member-status pending"
                    : "member-status blocked"
              }>
                {accountStatus}
              </span>
            </div>
          </div>

          <h3>Informações da conta</h3>

          <div className="profile-grid">
            <div className="profile-item">
              <span className="profile-label">Código do membro</span>
              <span className="profile-value">{user?.id || "Não disponível"}</span>
            </div>

            <div className="profile-item">
              <span className="profile-label">Tipo de conta</span>
              <span className="profile-value">{accountRole}</span>
            </div>

            <div className="profile-item">
              <span className="profile-label">Nome completo</span>
              <span className="profile-value">{user?.name || "Não informado"}</span>
            </div>

            <div className="profile-item">
              <span className="profile-label">Celular cadastrado</span>
              <span className="profile-value">{user?.phone || "Não informado"}</span>
            </div>

            <div className="profile-item">
              <span className="profile-label">E-mail cadastrado</span>
              <span className="profile-value">{user?.email || "Não informado"}</span>
            </div>

            <div className="profile-item">
              <span className="profile-label">Situação da conta</span>
              <span className="profile-value">{accountStatus}</span>
            </div>

            <div className="profile-item">
              <span className="profile-label">Data de criação</span>
              <span className="profile-value">{formattedCreationDate}</span>
            </div>
          </div>

          <div className="profile-security">
            <h3>🔐 Segurança da conta</h3>
            <p>
              Sua senha é protegida pelo sistema de autenticação do
              MOVIESFILMS. Por segurança, ela não é exibida nesta página.
            </p>
            <p>
              Caso esqueça sua senha, saia da conta e utilize a opção
              "Esqueceu sua senha?" na tela de login para solicitar
              um link de recuperação pelo e-mail cadastrado.
            </p>
          </div>

          <p className="profile-readonly">
            🔒 Estas informações são somente para consulta.
            Alterações cadastrais devem ser solicitadas ao administrador.
          </p>
        </section>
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
      }
    };

    const section = sections[activeTab];
    if (!section) return null;

    return (
      <div className="panel">
        <h2 className="section-title">{section.title}</h2>
        <div className="placeholder">
          {section.text.split("\n").map((line, index) => (
            <React.Fragment key={index}>
              {line}
              <br />
            </React.Fragment>
          ))}
          <br />
          <span className="status">Funcionalidade em preparação</span>
        </div>
      </div>
    );
  }

  return (
    <>
      <style>{styles}</style>

      {resetToken ? (
        <main className="login-page">
          <section className="login-card">
            <div className="logo">MOVIES<span>FILMS</span></div>
            <p className="subtitle">Sua recompensa, seu progresso.</p>
            <h2>Criar nova senha</h2>
            <p className="muted">
              Digite sua nova senha e confirme para concluir a recuperação.
            </p>

            <form onSubmit={submitResetPassword}>
              <label className="field">Nova senha</label>
              <input
                className="login-input"
                type="password"
                placeholder="Mínimo de 8 caracteres"
                value={resetPassword}
                onChange={e => setResetPassword(e.target.value)}
                minLength={8}
                maxLength={72}
                autoComplete="new-password"
                required
              />

              <label className="field">Confirmar nova senha</label>
              <input
                className="login-input"
                type="password"
                placeholder="Digite a senha novamente"
                value={resetConfirmPassword}
                onChange={e => setResetConfirmPassword(e.target.value)}
                minLength={8}
                maxLength={72}
                autoComplete="new-password"
                required
              />

              <button className="primary-button" type="submit" disabled={loading}>
                {loading ? "Salvando..." : "Salvar nova senha"}
              </button>
            </form>

            {message && <p className="message">{message}</p>}
          </section>
        </main>
      ) : recoveryMode ? (
        <main className="login-page">
          <section className="login-card">
            <div className="logo">MOVIES<span>FILMS</span></div>
            <p className="subtitle">Sua recompensa, seu progresso.</p>
            <h2>Recuperar senha</h2>
            <p className="muted">Informe o e-mail cadastrado na sua conta.</p>

            <form onSubmit={async e => {
              e.preventDefault();
              setMessage("Enviando solicitação...");

              try {
                const response = await fetch("/api/forgot-password", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  credentials: "include",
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
              <div className="brand-name">MOVIES<span>FILMS</span></div>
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

            {isAdmin && (
              <div className="admin-nav">
                <div className="admin-label">ADMINISTRAÇÃO</div>
                {navButton("admin", "⚙", "Painel administrativo")}
                {navButton("membros", "👥", "Gerenciar membros")}
                {navButton("aprovacoes", "📋", "Aprovações")}
                {navButton("convites", "✉️", "Convites")}
                {navButton("tarefasAdmin", "🎬", "Gerenciar tarefas")}
                {navButton("financeiroAdmin", "💰", "Financeiro")}
                {navButton("fundoAdmin", "💜", "Fundo de Apoio")}
              </div>
            )}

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
              <span>
                {isAdmin ? "Administrador" : "Membro"}: {user.name || user.phone}
              </span>
            </header>

            {activeTab === "perfil"
              ? memberContent()
              : isAdmin
                ? activeTab === "inicio"
                  ? memberContent()
                  : adminContent()
                : memberContent()}
          </main>
        </div>
      ) : (
        <main className="login-page">
          <section className="login-card">
            <div className="logo">MOVIES<span>FILMS</span></div>
            <p className="subtitle">Sua recompensa, seu progresso.</p>

            <h2>{mode === "login" ? "Entrar na conta" : "Criar sua conta"}</h2>

            <form onSubmit={submit}>
              {mode === "register" && (
                <>
                  <label className="field">Nome completo</label>
                  <input
                    className="login-input"
                    type="text"
                    placeholder="Digite seu nome completo"
                    value={name}
                    onChange={e => setName(e.target.value)}
                    minLength={3}
                    maxLength={120}
                    autoComplete="name"
                    required
                  />
                  <div className="pix-notice">
                    Atenção: informe seu nome completo exatamente como
                    aparece no cadastro da sua conta Pix. Os pagamentos
                    serão conferidos manualmente.
                  </div>
                </>
              )}

              <label className="field">Número de celular</label>
              <input
                className="login-input"
                type="tel"
                placeholder="DDD + número"
                value={phone}
                onChange={e => setPhone(e.target.value)}
                autoComplete="tel"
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
                    autoComplete="email"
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
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                required
              />

              {mode === "register" && (
                <>
                  <label className="field">Confirmar senha</label>
                  <input
                    className="login-input"
                    type="password"
                    placeholder="Digite a senha novamente"
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    minLength={8}
                    maxLength={72}
                    autoComplete="new-password"
                    required
                  />
                </>
              )}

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
                setName("");
                setEmail("");
                setPhone("");
                setPassword("");
                setConfirmPassword("");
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
