
const SESSION_DURATION = 7 * 24 * 60 * 60 * 1000;
const PBKDF2_ITERATIONS = 100000;

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders
    }
  });
}

function base64(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)));
}

function fromBase64(value) {
  return Uint8Array.from(atob(value), c => c.charCodeAt(0));
}

async function sha256(value) {
  const result = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value)
  );
  return base64(result);
}

async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );

  const derived = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256"
    },
    key,
    256
  );

  return `pbkdf2$${PBKDF2_ITERATIONS}$${base64(salt)}$${base64(derived)}`;
}

async function verifyPassword(password, stored) {
  try {
    const [algorithm, iterations, salt, expected] = stored.split("$");

    if (algorithm !== "pbkdf2") return false;

    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(password),
      "PBKDF2",
      false,
      ["deriveBits"]
    );

    const derived = new Uint8Array(
      await crypto.subtle.deriveBits(
        {
          name: "PBKDF2",
          salt: fromBase64(salt),
          iterations: Number(iterations),
          hash: "SHA-256"
        },
        key,
        256
      )
    );

    const original = fromBase64(expected);

    if (derived.length !== original.length) return false;

    let difference = 0;

    for (let i = 0; i < derived.length; i++) {
      difference |= derived[i] ^ original[i];
    }

    return difference === 0;
  } catch {
    return false;
  }
}

function getToken(request) {
  const cookie = request.headers.get("Cookie") || "";
  const match = cookie.match(/(?:^|;\s*)mf_session=([a-f0-9]{64})/);

  return match ? match[1] : null;
}

function sessionCookie(token) {
  return `mf_session=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=604800`;
}

function clearCookie() {
  return "mf_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0";
}

async function createSession(env, userId) {
  const tokenBytes = crypto.getRandomValues(new Uint8Array(32));

  const token = Array.from(tokenBytes)
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");

  const tokenHash = await sha256(token);
  const expiresAt = Date.now() + SESSION_DURATION;

  await env.DB.prepare(
    "INSERT INTO user_sessions (user_id, token_hash, expires_at) VALUES (?, ?, ?)"
  ).bind(userId, tokenHash, expiresAt).run();

  return token;
}

async function getSessionUser(request, env) {
  const token = getToken(request);

  if (!token) return null;

  const tokenHash = await sha256(token);

  const result = await env.DB.prepare(`
    SELECT
      users.id,
      users.name,
      users.phone,
      users.email,
      users.status,
      users.role
    FROM user_sessions
    JOIN users ON users.id = user_sessions.user_id
    WHERE user_sessions.token_hash = ?
      AND user_sessions.expires_at > ?
      AND users.status = 'active'
  `).bind(tokenHash, Date.now()).first();

  return result || null;
}

async function requireAdmin(request, env) {
  const user = await getSessionUser(request, env);

  if (!user) {
    return {
      error: json({ error: "Faça login novamente." }, 401)
    };
  }

  if (user.role !== "admin") {
    return {
      error: json({ error: "Acesso não autorizado." }, 403)
    };
  }

  return { user };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    try {
      // STATUS DO SISTEMA
      if (url.pathname === "/api/status" && request.method === "GET") {
        const result = await env.DB.prepare(
          "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name"
        ).all();

        return json({
          status: "online",
          project: "MOVIESFILMS",
          database: "connected",
          tables: result.results
        });
      }

      // CADASTRO: NOVAS CONTAS FICAM PENDENTES
      if (url.pathname === "/api/register" && request.method === "POST") {
        const body = await request.json();

        const name = String(body.name || "")
          .trim()
          .replace(/\s+/g, " ");

        const phone = String(body.phone || "").replace(/\D/g, "");
        const email = String(body.email || "").trim().toLowerCase();
        const password = String(body.password || "");

        if (name.length < 3 || name.length > 120) {
          return json({ error: "Informe seu nome completo." }, 400);
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return json({ error: "Informe um e-mail válido." }, 400);
        }

        if (phone.length < 10 || phone.length > 13) {
          return json({ error: "Informe um número de celular válido." }, 400);
        }

        if (password.length < 8 || password.length > 72) {
          return json({
            error: "A senha deve ter entre 8 e 72 caracteres."
          }, 400);
        }

        const existingEmail = await env.DB.prepare(
          "SELECT id FROM users WHERE email = ?"
        ).bind(email).first();

        if (existingEmail) {
          return json({
            error: "Este e-mail já possui cadastro."
          }, 409);
        }

        const existingPhone = await env.DB.prepare(
          "SELECT id FROM users WHERE phone = ?"
        ).bind(phone).first();

        if (existingPhone) {
          return json({
            error: "Este celular já possui cadastro."
          }, 409);
        }

        const passwordHash = await hashPassword(password);

        const result = await env.DB.prepare(`
          INSERT INTO users (
            name,
            phone,
            email,
            password_hash,
            status,
            role
          )
          VALUES (?, ?, ?, ?, 'pending', 'member')
        `).bind(name, phone, email, passwordHash).run();

        return json({
          success: true,
          pending: true,
          message: "Solicitação enviada! Aguarde a aprovação do administrador.",
          application: {
            id: result.meta.last_row_id,
            name,
            phone,
            email,
            status: "pending"
          }
        }, 201);
      }

      // LOGIN
      if (url.pathname === "/api/login" && request.method === "POST") {
        const body = await request.json();

        const phone = String(body.phone || "").replace(/\D/g, "");
        const password = String(body.password || "");

        if (!phone || !password) {
          return json({
            error: "Informe celular e senha."
          }, 400);
        }

        const user = await env.DB.prepare(`
          SELECT id, name, phone, email, password_hash, status, role
          FROM users
          WHERE phone = ?
        `).bind(phone).first();

        if (!user || !(await verifyPassword(password, user.password_hash))) {
          return json({
            error: "Celular ou senha incorretos."
          }, 401);
        }

        if (user.status === "pending") {
          return json({
            error: "Seu cadastro está aguardando aprovação do administrador.",
            pending: true
          }, 403);
        }

        if (user.status === "rejected") {
          return json({
            error: "Sua solicitação de cadastro não foi aprovada.",
            rejected: true
          }, 403);
        }

        if (user.status !== "active") {
          return json({
            error: "Não foi possível liberar o acesso a esta conta."
          }, 403);
        }

        const token = await createSession(env, user.id);

        return json(
          {
            success: true,
            message: "Login realizado com sucesso.",
            user: {
              id: user.id,
              name: user.name,
              phone: user.phone,
              email: user.email,
              role: user.role
            }
          },
          200,
          { "Set-Cookie": sessionCookie(token) }
        );
      }

      // CONSULTAR SESSÃO
      if (url.pathname === "/api/me" && request.method === "GET") {
        const user = await getSessionUser(request, env);

        if (!user) {
          return json({
            error: "Sessão não encontrada ou expirada."
          }, 401);
        }

        return json({ success: true, user });
      }

      // SAIR DA CONTA
      if (url.pathname === "/api/logout" && request.method === "POST") {
        const token = getToken(request);

        if (token) {
          const tokenHash = await sha256(token);

          await env.DB.prepare(
            "DELETE FROM user_sessions WHERE token_hash = ?"
          ).bind(tokenHash).run();
        }

        return json(
          {
            success: true,
            message: "Sessão encerrada."
          },
          200,
          { "Set-Cookie": clearCookie() }
        );
      }

      // SOLICITAR RECUPERAÇÃO DE SENHA E ENVIAR E-MAIL
      if (
        url.pathname === "/api/forgot-password" &&
        request.method === "POST"
      ) {
        console.log("[RECOVERY] Solicitação recebida.");

        const body = await request.json();
        const email = String(body.email || "").trim().toLowerCase();

        const genericMessage =
          "Se o e-mail estiver cadastrado, a solicitação de recuperação será processada.";

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          console.log("[RECOVERY] Formato de e-mail inválido.");

          return json({ success: true, message: genericMessage });
        }

        const user = await env.DB.prepare(
          "SELECT id FROM users WHERE email = ? AND status = 'active'"
        ).bind(email).first();

        if (!user) {
          console.log("[RECOVERY] Nenhuma conta ativa localizada.");

          return json({ success: true, message: genericMessage });
        }

        console.log("[RECOVERY] Conta ativa localizada.");

        const recentRequests = await env.DB.prepare(`
          SELECT COUNT(*) AS total
          FROM password_resets
          WHERE user_id = ?
            AND created_at >= datetime('now', '-15 minutes')
        `).bind(user.id).first();

        if (Number(recentRequests?.total || 0) >= 3) {
          console.log("[RECOVERY] Limite de solicitações atingido.");

          return json({ success: true, message: genericMessage });
        }

        const randomBytes = crypto.getRandomValues(new Uint8Array(32));

        const resetToken = Array.from(randomBytes)
          .map(byte => byte.toString(16).padStart(2, "0"))
          .join("");

        const tokenHash = await sha256(resetToken);

        const expiresAt = new Date(
          Date.now() + 30 * 60 * 1000
        ).toISOString();

        await env.DB.prepare(
          "DELETE FROM password_resets WHERE user_id = ? AND used_at IS NULL"
        ).bind(user.id).run();

        await env.DB.prepare(`
          INSERT INTO password_resets
          (token_hash, user_id, expires_at)
          VALUES (?, ?, ?)
        `).bind(tokenHash, user.id, expiresAt).run();

        console.log("[RECOVERY] Token temporário criado.");

        // CONFIRMAR CONFIGURAÇÃO DO SERVIÇO DE E-MAIL
        const emailUrlConfigured = Boolean(env.MOVIESFILMS_EMAIL_URL);
        const secretConfigured = Boolean(env.MOVIESFILMS_API_SECRET);

        if (!emailUrlConfigured || !secretConfigured) {
          await env.DB.prepare(
            "DELETE FROM password_resets WHERE token_hash = ? AND used_at IS NULL"
          ).bind(tokenHash).run();

          console.error("[RECOVERY] Configuração ausente.", {
            emailUrlConfigured,
            secretConfigured
          });

          return json({
            success: true,
            message: genericMessage
          });
        }

        // GERAR LINK DE RECUPERAÇÃO
        const resetUrl =
          `${url.origin}/?reset=${encodeURIComponent(resetToken)}`;

        // ENVIAR SOLICITAÇÃO AO GOOGLE APPS SCRIPT
        try {
          console.log("[RECOVERY] Chamando o Google Apps Script.");

          const emailResponse = await fetch(env.MOVIESFILMS_EMAIL_URL, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Accept": "application/json"
            },
            body: JSON.stringify({
              secret: env.MOVIESFILMS_API_SECRET,
              email,
              resetUrl
            }),
            redirect: "follow"
          });

          const responseStatus = emailResponse.status;
          const contentType =
            emailResponse.headers.get("content-type") || "não informado";

          const responseText = await emailResponse.text();

          let emailData = null;

          try {
            emailData = JSON.parse(responseText);
          } catch {
            emailData = null;
          }

          const emailSent =
            emailResponse.ok &&
            emailData !== null &&
            emailData.success === true;

          if (!emailSent) {
            await env.DB.prepare(
              "DELETE FROM password_resets WHERE token_hash = ? AND used_at IS NULL"
            ).bind(tokenHash).run();

            console.error("[RECOVERY] Apps Script não confirmou o envio.", {
              status: responseStatus,
              contentType,
              responseIsJson: emailData !== null,
              success: emailData?.success === true,
              error: typeof emailData?.error === "string"
                ? emailData.error.slice(0, 200)
                : null
            });
          } else {
            console.log("[RECOVERY] Apps Script confirmou o envio.", {
              status: responseStatus,
              contentType
            });
          }
        } catch (emailError) {
          await env.DB.prepare(
            "DELETE FROM password_resets WHERE token_hash = ? AND used_at IS NULL"
          ).bind(tokenHash).run();

          console.error("[RECOVERY] Falha na comunicação com Apps Script.", {
            name: String(emailError?.name || "Error"),
            message: String(emailError?.message || "Erro desconhecido").slice(0, 200)
          });
        }

        return json({
          success: true,
          message: genericMessage
        });
      }

      // REDEFINIR SENHA COM TOKEN
      if (
        url.pathname === "/api/reset-password" &&
        request.method === "POST"
      ) {
        const body = await request.json();

        const token = String(body.token || "");
        const password = String(body.password || "");

        if (!/^[a-f0-9]{64}$/.test(token)) {
          return json({
            error: "Link de recuperação inválido ou expirado."
          }, 400);
        }

        if (password.length < 8 || password.length > 72) {
          return json({
            error: "A senha deve ter entre 8 e 72 caracteres."
          }, 400);
        }

        const tokenHash = await sha256(token);

        const reset = await env.DB.prepare(`
          SELECT user_id
          FROM password_resets
          WHERE token_hash = ?
            AND used_at IS NULL
            AND expires_at > ?
        `).bind(tokenHash, new Date().toISOString()).first();

        if (!reset) {
          return json({
            error: "Link de recuperação inválido ou expirado."
          }, 400);
        }

        const result = await env.DB.prepare(`
          UPDATE password_resets
          SET used_at = CURRENT_TIMESTAMP
          WHERE token_hash = ?
            AND used_at IS NULL
            AND expires_at > ?
        `).bind(tokenHash, new Date().toISOString()).run();

        if (result.meta.changes !== 1) {
          return json({
            error: "Link de recuperação inválido ou expirado."
          }, 400);
        }

        const passwordHash = await hashPassword(password);

        await env.DB.prepare(
          "UPDATE users SET password_hash = ? WHERE id = ?"
        ).bind(passwordHash, reset.user_id).run();

        await env.DB.prepare(
          "DELETE FROM user_sessions WHERE user_id = ?"
        ).bind(reset.user_id).run();

        return json({
          success: true,
          message: "Senha alterada com sucesso. Entre novamente."
        });
      }

      // VERIFICAR ACESSO ADMINISTRATIVO
      if (
        url.pathname === "/api/admin/check" &&
        request.method === "GET"
      ) {
        const access = await requireAdmin(request, env);

        if (access.error) return access.error;

        return json({
          success: true,
          admin: true,
          message: "Acesso administrativo confirmado."
        });
      }

      // LISTAR SOLICITAÇÕES PENDENTES - SOMENTE ADMINISTRADOR
      if (
        url.pathname === "/api/admin/applications" &&
        request.method === "GET"
      ) {
        const access = await requireAdmin(request, env);

        if (access.error) return access.error;

        const result = await env.DB.prepare(`
          SELECT id, name, phone, email, status, role
          FROM users
          WHERE status = 'pending'
          ORDER BY id ASC
          LIMIT 100
        `).all();

        return json({
          success: true,
          applications: result.results,
          count: result.results.length
        });
      }

      // APROVAR OU REJEITAR SOLICITAÇÃO - SOMENTE ADMINISTRADOR
      const applicationRoute = url.pathname.match(
        /^\/api\/admin\/applications\/(\d+)$/
      );

      if (
        applicationRoute &&
        request.method === "PATCH"
      ) {
        const access = await requireAdmin(request, env);

        if (access.error) return access.error;

        const applicationId = Number(applicationRoute[1]);

        if (!Number.isSafeInteger(applicationId) || applicationId <= 0) {
          return json({ error: "Solicitação inválida." }, 400);
        }

        let body;

        try {
          body = await request.json();
        } catch {
          return json({ error: "Dados enviados inválidos." }, 400);
        }

        const decision = String(body.status || "").trim().toLowerCase();

        if (!["active", "rejected"].includes(decision)) {
          return json({
            error: "Escolha uma decisão válida."
          }, 400);
        }

        const application = await env.DB.prepare(`
          SELECT id, name, phone, email, status, role
          FROM users
          WHERE id = ?
        `).bind(applicationId).first();

        if (!application) {
          return json({ error: "Solicitação não encontrada." }, 404);
        }

        if (application.status !== "pending" || application.role !== "member") {
          return json({
            error: "Esta solicitação já foi analisada ou não pode ser alterada por esta função."
          }, 409);
        }

        await env.DB.prepare(`
          UPDATE users
          SET status = ?
          WHERE id = ? AND status = 'pending' AND role = 'member'
        `).bind(decision, applicationId).run();

        const updated = await env.DB.prepare(`
          SELECT id, name, phone, email, status, role
          FROM users
          WHERE id = ?
        `).bind(applicationId).first();

        return json({
          success: true,
          message: decision === "active"
            ? "Cadastro aprovado com sucesso."
            : "Solicitação rejeitada.",
          application: updated
        });
      }

      // VER DETALHES OU EDITAR MEMBRO - SOMENTE ADMINISTRADOR
      const memberRoute = url.pathname.match(
        /^\/api\/admin\/members\/(\d+)$/
      );

      if (
        memberRoute &&
        (request.method === "GET" || request.method === "PATCH")
      ) {
        const access = await requireAdmin(request, env);

        if (access.error) return access.error;

        const memberId = Number(memberRoute[1]);

        if (!Number.isSafeInteger(memberId) || memberId <= 0) {
          return json({ error: "Código de membro inválido." }, 400);
        }

        // CONSULTAR DADOS DO MEMBRO
        if (request.method === "GET") {
          const member = await env.DB.prepare(`
            SELECT id, name, phone, email, status, role
            FROM users
            WHERE id = ?
          `).bind(memberId).first();

          if (!member) {
            return json({ error: "Membro não encontrado." }, 404);
          }

          return json({
            success: true,
            member
          });
        }

        // ATUALIZAR DADOS DO MEMBRO
        let body;

        try {
          body = await request.json();
        } catch {
          return json({ error: "Dados enviados inválidos." }, 400);
        }

        const name = String(body.name || "")
          .trim()
          .replace(/\s+/g, " ");

        const phone = String(body.phone || "").replace(/\D/g, "");
        const email = String(body.email || "").trim().toLowerCase();

        if (name.length < 3 || name.length > 120) {
          return json({
            error: "O nome deve ter entre 3 e 120 caracteres."
          }, 400);
        }

        if (phone.length < 10 || phone.length > 13) {
          return json({
            error: "Informe um número de celular válido."
          }, 400);
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return json({
            error: "Informe um e-mail válido."
          }, 400);
        }

        const memberExists = await env.DB.prepare(
          "SELECT id FROM users WHERE id = ?"
        ).bind(memberId).first();

        if (!memberExists) {
          return json({ error: "Membro não encontrado." }, 404);
        }

        const duplicatePhone = await env.DB.prepare(
          "SELECT id FROM users WHERE phone = ? AND id != ?"
        ).bind(phone, memberId).first();

        if (duplicatePhone) {
          return json({
            error: "Este celular já pertence a outra conta."
          }, 409);
        }

        const duplicateEmail = await env.DB.prepare(
          "SELECT id FROM users WHERE email = ? AND id != ?"
        ).bind(email, memberId).first();

        if (duplicateEmail) {
          return json({
            error: "Este e-mail já pertence a outra conta."
          }, 409);
        }

        await env.DB.prepare(`
          UPDATE users
          SET name = ?, phone = ?, email = ?
          WHERE id = ?
        `).bind(name, phone, email, memberId).run();

        const updatedMember = await env.DB.prepare(`
          SELECT id, name, phone, email, status, role
          FROM users
          WHERE id = ?
        `).bind(memberId).first();

        return json({
          success: true,
          message: "Cadastro atualizado com sucesso.",
          member: updatedMember
        });
      }

      // LISTAR E PESQUISAR MEMBROS - SOMENTE ADMINISTRADOR
      if (
        url.pathname === "/api/admin/members" &&
        request.method === "GET"
      ) {
        const access = await requireAdmin(request, env);

        if (access.error) return access.error;

        const search = String(
          url.searchParams.get("search") || ""
        ).trim().slice(0, 100);

        let result;

        if (search) {
          const term = `%${search}%`;

          result = await env.DB.prepare(`
            SELECT
              id,
              name,
              phone,
              email,
              status,
              role
            FROM users
            WHERE name LIKE ?
               OR phone LIKE ?
               OR email LIKE ?
            ORDER BY id DESC
            LIMIT 100
          `).bind(term, term, term).all();
        } else {
          result = await env.DB.prepare(`
            SELECT
              id,
              name,
              phone,
              email,
              status,
              role
            FROM users
            ORDER BY id DESC
            LIMIT 100
          `).all();
        }

        return json({
          success: true,
          members: result.results,
          count: result.results.length,
          limit: 100
        });
      }

      // ROTAS DE API INEXISTENTES
      if (url.pathname.startsWith("/api/")) {
        return json({
          error: "Rota não encontrada."
        }, 404);
      }

      // ABRIR O SITE
      return env.ASSETS.fetch(request);

    } catch (error) {
      console.error("Erro na API:", error);

      return json({
        error: "Ocorreu um erro interno. Tente novamente."
      }, 500);
    }
  }
};
