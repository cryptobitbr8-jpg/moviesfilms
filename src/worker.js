
const SESSION_DURATION = 7 * 24 * 60 * 60 * 1000;
const PBKDF2_ITERATIONS = 100000;

const VIDEO_REWARD_CENTS = 128;
const VIDEO_MIN_WATCH_MS = 8000;
const VIDEO_SESSION_DURATION = 30 * 60 * 1000;
const DAILY_VIDEO_LIMIT = 10;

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

function randomHex(length = 32) {
  const bytes = crypto.getRandomValues(new Uint8Array(length));

  return Array.from(bytes)
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function createSession(env, userId) {
  const token = randomHex(32);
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
    return { error: json({ error: "Faça login novamente." }, 401) };
  }

  if (user.role !== "admin") {
    return { error: json({ error: "Acesso não autorizado." }, 403) };
  }

  return { user };
}

function getBrazilDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());

  const values = {};

  for (const part of parts) {
    if (part.type !== "literal") values[part.type] = part.value;
  }

  return `${values.year}-${values.month}-${values.day}`;
}

/*
 * ACEITA SOMENTE LINKS DO YOUTUBE.
 * Formatos aceitos:
 * youtube.com/watch?v=XXXXXXXXXXX
 * youtu.be/XXXXXXXXXXX
 * youtube.com/embed/XXXXXXXXXXX
 * youtube.com/shorts/XXXXXXXXXXX
 * youtube.com/live/XXXXXXXXXXX
 */
function getYouTubeVideoId(value) {
  try {
    if (typeof value !== "string" || value.length > 2000) {
      return null;
    }

    const parsed = new URL(value);

    if (parsed.protocol !== "https:") return null;

    const host = parsed.hostname.toLowerCase();
    let videoId = null;

    if (host === "youtu.be") {
      const parts = parsed.pathname.split("/").filter(Boolean);

      if (parts.length === 1) {
        videoId = parts[0];
      }
    } else if (
      host === "youtube.com" ||
      host === "www.youtube.com" ||
      host === "m.youtube.com" ||
      host === "youtube-nocookie.com" ||
      host === "www.youtube-nocookie.com"
    ) {
      if (parsed.pathname === "/watch") {
        videoId = parsed.searchParams.get("v");
      } else {
        const match = parsed.pathname.match(
          /^\/(embed|shorts|live)\/([a-zA-Z0-9_-]{11})$/
        );

        if (match) videoId = match[2];
      }
    }

    return /^[a-zA-Z0-9_-]{11}$/.test(videoId || "")
      ? videoId
      : null;
  } catch {
    return null;
  }
}

function validVideoUrl(value) {
  return Boolean(getYouTubeVideoId(value));
}

function getYouTubeEmbedUrl(value) {
  const videoId = getYouTubeVideoId(value);

  return videoId
    ? `https://www.youtube-nocookie.com/embed/${videoId}`
    : null;
}

function shuffleArray(items) {
  const result = [...items];

  for (let i = result.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }

  return result;
}

// SELEÇÃO DIÁRIA COMPARTILHADA POR TODOS OS MEMBROS
async function getDailyVideos(env) {
  const selectionDate = getBrazilDate();

  const readSelection = async () => {
    const result = await env.DB.prepare(`
      SELECT
        s.task_id,
        s.position,
        t.title,
        t.description,
        t.video_url,
        t.status
      FROM video_daily_selections s
      JOIN tasks t ON t.id = s.task_id
      WHERE s.selection_date = ?
        AND t.status = 'active'
        AND t.video_url IS NOT NULL
        AND TRIM(t.video_url) != ''
      ORDER BY s.position ASC
    `).bind(selectionDate).all();

    // Não disponibiliza vídeos antigos com endereços externos ou inválidos.
    return result.results.filter(video =>
      Boolean(getYouTubeVideoId(video.video_url))
    );
  };

  let selection = await readSelection();

  if (selection.length > 0) {
    return {
      date: selectionDate,
      videos: selection
    };
  }

  const availableResult = await env.DB.prepare(`
    SELECT id, title, description, video_url
    FROM tasks
    WHERE status = 'active'
      AND video_url IS NOT NULL
      AND TRIM(video_url) != ''
    ORDER BY id ASC
  `).all();

  const available = availableResult.results.filter(video =>
    Boolean(getYouTubeVideoId(video.video_url))
  );

  const chosen = shuffleArray(available).slice(0, DAILY_VIDEO_LIMIT);

  if (chosen.length > 0) {
    const statements = chosen.map((video, index) =>
      env.DB.prepare(`
        INSERT OR IGNORE INTO video_daily_selections
          (selection_date, task_id, position)
        VALUES (?, ?, ?)
      `).bind(selectionDate, video.id, index + 1)
    );

    try {
      await env.DB.batch(statements);
    } catch (error) {
      console.error("[VIDEOS] Erro ao gerar seleção diária:", error);
    }
  }

  selection = await readSelection();

  return {
    date: selectionDate,
    videos: selection
  };
}

// VALIDAR SE UM VÍDEO ESTÁ NA SELEÇÃO DO DIA
async function isTodayVideo(env, taskId) {
  const selectionDate = getBrazilDate();

  const result = await env.DB.prepare(`
    SELECT s.task_id
    FROM video_daily_selections s
    JOIN tasks t ON t.id = s.task_id
    WHERE s.selection_date = ?
      AND s.task_id = ?
      AND t.status = 'active'
      AND t.video_url IS NOT NULL
  `).bind(selectionDate, taskId).first();

  if (!result) return false;

  const video = await env.DB.prepare(
    "SELECT video_url FROM tasks WHERE id = ?"
  ).bind(taskId).first();

  return Boolean(video && getYouTubeVideoId(video.video_url));
}

// CADASTRAR VÍDEO - ADMINISTRADOR
async function createAdminVideo(request, env) {
  const access = await requireAdmin(request, env);
  if (access.error) return access.error;

  let body;

  try {
    body = await request.json();
  } catch {
    return json({ error: "Dados enviados inválidos." }, 400);
  }

  const title = String(body.title || "").trim().slice(0, 150);
  const description = String(body.description || "").trim().slice(0, 2000);
  const videoUrl = String(body.video_url || "").trim();
  const status = String(body.status || "active").trim().toLowerCase();

  if (title.length < 2) {
    return json({ error: "Informe o título do vídeo." }, 400);
  }

  if (!validVideoUrl(videoUrl)) {
    return json({
      error: "Informe um link válido do YouTube."
    }, 400);
  }

  if (!["active", "inactive"].includes(status)) {
    return json({ error: "Status inválido." }, 400);
  }

  const result = await env.DB.prepare(`
    INSERT INTO tasks (
      title,
      description,
      reward_cents,
      status,
      video_url
    )
    VALUES (?, ?, ?, ?, ?)
  `).bind(
    title,
    description,
    VIDEO_REWARD_CENTS,
    status,
    videoUrl
  ).run();

  return json({
    success: true,
    message: "Vídeo cadastrado com sucesso.",
    video: {
      id: result.meta.last_row_id,
      title,
      description,
      video_url: videoUrl,
      embed_url: getYouTubeEmbedUrl(videoUrl),
      reward_cents: VIDEO_REWARD_CENTS,
      status
    }
  }, 201);
}

// EDITAR VÍDEO - ADMINISTRADOR
async function updateAdminVideo(request, env, videoId) {
  const access = await requireAdmin(request, env);
  if (access.error) return access.error;

  const existing = await env.DB.prepare(`
    SELECT id, title, description, video_url, status
    FROM tasks
    WHERE id = ?
  `).bind(videoId).first();

  if (!existing) {
    return json({ error: "Vídeo não encontrado." }, 404);
  }

  let body;

  try {
    body = await request.json();
  } catch {
    return json({ error: "Dados enviados inválidos." }, 400);
  }

  const title = body.title === undefined
    ? existing.title
    : String(body.title).trim().slice(0, 150);

  const description = body.description === undefined
    ? existing.description
    : String(body.description).trim().slice(0, 2000);

  const videoUrl = body.video_url === undefined
    ? existing.video_url
    : String(body.video_url).trim();

  const status = body.status === undefined
    ? existing.status
    : String(body.status).trim().toLowerCase();

  if (title.length < 2) {
    return json({ error: "Informe um título válido." }, 400);
  }

  if (!validVideoUrl(videoUrl)) {
    return json({
      error: "Informe um link válido do YouTube."
    }, 400);
  }

  if (!["active", "inactive"].includes(status)) {
    return json({ error: "Status inválido." }, 400);
  }

  await env.DB.prepare(`
    UPDATE tasks
    SET title = ?,
        description = ?,
        video_url = ?,
        reward_cents = ?,
        status = ?
    WHERE id = ?
  `).bind(
    title,
    description,
    videoUrl,
    VIDEO_REWARD_CENTS,
    status,
    videoId
  ).run();

  return json({
    success: true,
    message: "Vídeo atualizado com sucesso.",
    video: {
      id: videoId,
      title,
      description,
      video_url: videoUrl,
      embed_url: getYouTubeEmbedUrl(videoUrl),
      reward_cents: VIDEO_REWARD_CENTS,
      status
    }
  });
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

      // CADASTRO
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
          return json({ error: "Este e-mail já possui cadastro." }, 409);
        }

        const existingPhone = await env.DB.prepare(
          "SELECT id FROM users WHERE phone = ?"
        ).bind(phone).first();

        if (existingPhone) {
          return json({ error: "Este celular já possui cadastro." }, 409);
        }

        const passwordHash = await hashPassword(password);

        const result = await env.DB.prepare(`
          INSERT INTO users (
            name, phone, email, password_hash, status, role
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
          return json({ error: "Informe celular e senha." }, 400);
        }

        const user = await env.DB.prepare(`
          SELECT id, name, phone, email, password_hash, status, role
          FROM users
          WHERE phone = ?
        `).bind(phone).first();

        if (!user || !(await verifyPassword(password, user.password_hash))) {
          return json({ error: "Celular ou senha incorretos." }, 401);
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

        return json({
          success: true,
          message: "Login realizado com sucesso.",
          user: {
            id: user.id,
            name: user.name,
            phone: user.phone,
            email: user.email,
            role: user.role
          }
        }, 200, { "Set-Cookie": sessionCookie(token) });
      }

      // CONSULTAR SESSÃO
      if (url.pathname === "/api/me" && request.method === "GET") {
        const user = await getSessionUser(request, env);

        if (!user) {
          return json({ error: "Sessão não encontrada ou expirada." }, 401);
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

        return json({
          success: true,
          message: "Sessão encerrada."
        }, 200, { "Set-Cookie": clearCookie() });
      }

      // RECUPERAÇÃO DE SENHA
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

        const resetToken = randomHex(32);
        const tokenHash = await sha256(resetToken);

        const expiresAt = new Date(
          Date.now() + 30 * 60 * 1000
        ).toISOString();

        await env.DB.prepare(
          "DELETE FROM password_resets WHERE user_id = ? AND used_at IS NULL"
        ).bind(user.id).run();

        await env.DB.prepare(`
          INSERT INTO password_resets (token_hash, user_id, expires_at)
          VALUES (?, ?, ?)
        `).bind(tokenHash, user.id, expiresAt).run();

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

          return json({ success: true, message: genericMessage });
        }

        const resetUrl =
          `${url.origin}/?reset=${encodeURIComponent(resetToken)}`;

        try {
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
              status: emailResponse.status,
              success: emailData?.success === true
            });
          } else {
            console.log("[RECOVERY] Apps Script confirmou o envio.");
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

        return json({ success: true, message: genericMessage });
      }

      // REDEFINIR SENHA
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

      // LISTAR SOLICITAÇÕES PENDENTES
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

      // APROVAR OU REJEITAR CADASTRO
      const applicationRoute = url.pathname.match(
        /^\/api\/admin\/applications\/(\d+)$/
      );

      if (applicationRoute && request.method === "PATCH") {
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
          return json({ error: "Escolha uma decisão válida." }, 400);
        }

        const application = await env.DB.prepare(`
          SELECT id, name, phone, email, status, role
          FROM users
          WHERE id = ?
        `).bind(applicationId).first();

        if (!application) {
          return json({ error: "Solicitação não encontrada." }, 404);
        }

        if (
          application.status !== "pending" ||
          application.role !== "member"
        ) {
          return json({
            error: "Esta solicitação já foi analisada ou não pode ser alterada por esta função."
          }, 409);
        }

        const updateResult = await env.DB.prepare(`
          UPDATE users
          SET status = ?
          WHERE id = ? AND status = 'pending' AND role = 'member'
        `).bind(decision, applicationId).run();

        if (Number(updateResult.meta.changes || 0) !== 1) {
          return json({
            error: "Esta solicitação já foi analisada."
          }, 409);
        }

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

      // LISTAR VÍDEOS - ADMINISTRADOR
      if (
        url.pathname === "/api/admin/videos" &&
        request.method === "GET"
      ) {
        const access = await requireAdmin(request, env);
        if (access.error) return access.error;

        const result = await env.DB.prepare(`
          SELECT
            id,
            title,
            description,
            video_url,
            reward_cents,
            status,
            created_at
          FROM tasks
          ORDER BY id DESC
          LIMIT 500
        `).all();

        const videos = result.results.map(video => ({
          ...video,
          embed_url: getYouTubeEmbedUrl(video.video_url),
          valid_youtube_url: validVideoUrl(video.video_url)
        }));

        return json({
          success: true,
          videos,
          count: videos.length
        });
      }

      // CADASTRAR VÍDEO - ADMINISTRADOR
      if (
        url.pathname === "/api/admin/videos" &&
        request.method === "POST"
      ) {
        return createAdminVideo(request, env);
      }

      // EDITAR VÍDEO - ADMINISTRADOR
      const adminVideoRoute = url.pathname.match(
        /^\/api\/admin\/videos\/(\d+)$/
      );

      if (adminVideoRoute && request.method === "PATCH") {
        const videoId = Number(adminVideoRoute[1]);

        if (!Number.isSafeInteger(videoId) || videoId <= 0) {
          return json({ error: "Código de vídeo inválido." }, 400);
        }

        return updateAdminVideo(request, env, videoId);
      }

      // LISTAR VÍDEOS DO DIA - MEMBRO
      if (
        url.pathname === "/api/videos" &&
        request.method === "GET"
      ) {
        const user = await getSessionUser(request, env);

        if (!user) {
          return json({ error: "Faça login novamente." }, 401);
        }

        if (user.role !== "member") {
          return json({ error: "Acesso exclusivo para membros." }, 403);
        }

        const selection = await getDailyVideos(env);
        const videos = [];

        for (const video of selection.videos) {
          const completion = await env.DB.prepare(`
            SELECT id, completed_at
            FROM task_completions
            WHERE user_id = ?
              AND task_id = ?
              AND status = 'completed'
            LIMIT 1
          `).bind(user.id, video.task_id).first();

          videos.push({
            id: video.task_id,
            position: video.position,
            title: video.title,
            description: video.description,
            video_url: video.video_url,
            embed_url: getYouTubeEmbedUrl(video.video_url),
            reward_cents: VIDEO_REWARD_CENTS,
            completed: Boolean(completion),
            completed_at: completion?.completed_at || null
          });
        }

        const balance = await env.DB.prepare(`
          SELECT COALESCE(SUM(amount_cents), 0) AS balance_cents
          FROM wallet_transactions
          WHERE user_id = ?
        `).bind(user.id).first();

        return json({
          success: true,
          selection_date: selection.date,
          videos,
          count: videos.length,
          balance_cents: Number(balance?.balance_cents || 0)
        });
      }

      // INICIAR VISUALIZAÇÃO
      const videoStartRoute = url.pathname.match(
        /^\/api\/videos\/(\d+)\/start$/
      );

      if (videoStartRoute && request.method === "POST") {
        const user = await getSessionUser(request, env);

        if (!user) {
          return json({ error: "Faça login novamente." }, 401);
        }

        if (user.role !== "member") {
          return json({ error: "Acesso exclusivo para membros." }, 403);
        }

        const taskId = Number(videoStartRoute[1]);

        if (!Number.isSafeInteger(taskId) || taskId <= 0) {
          return json({ error: "Vídeo inválido." }, 400);
        }

        if (!(await isTodayVideo(env, taskId))) {
          return json({
            error: "Este vídeo não pertence à seleção de hoje."
          }, 403);
        }

        const completed = await env.DB.prepare(`
          SELECT id
          FROM task_completions
          WHERE user_id = ?
            AND task_id = ?
            AND status = 'completed'
          LIMIT 1
        `).bind(user.id, taskId).first();

        if (completed) {
          return json({
            error: "Você já recebeu a recompensa deste vídeo.",
            completed: true
          }, 409);
        }

        const video = await env.DB.prepare(`
          SELECT id, video_url
          FROM tasks
          WHERE id = ?
            AND status = 'active'
            AND video_url IS NOT NULL
        `).bind(taskId).first();

        if (!video || !validVideoUrl(video.video_url)) {
          return json({ error: "Vídeo indisponível." }, 404);
        }

        const watchToken = randomHex(32);
        const tokenHash = await sha256(watchToken);
        const startedAt = Date.now();
        const expiresAt = startedAt + VIDEO_SESSION_DURATION;

        await env.DB.prepare(`
          INSERT INTO video_watch_sessions (
            user_id,
            task_id,
            token_hash,
            started_at,
            expires_at
          )
          VALUES (?, ?, ?, ?, ?)
        `).bind(
          user.id,
          taskId,
          tokenHash,
          startedAt,
          expiresAt
        ).run();

        return json({
          success: true,
          message: "Visualização iniciada.",
          watch_token: watchToken,
          started_at: startedAt,
          minimum_watch_ms: VIDEO_MIN_WATCH_MS,
          expires_at: expiresAt
        }, 201);
      }

      // CONCLUIR VÍDEO E CREDITAR RECOMPENSA
      const videoCompleteRoute = url.pathname.match(
        /^\/api\/videos\/(\d+)\/complete$/
      );

      if (videoCompleteRoute && request.method === "POST") {
        const user = await getSessionUser(request, env);

        if (!user) {
          return json({ error: "Faça login novamente." }, 401);
        }

        if (user.role !== "member") {
          return json({ error: "Acesso exclusivo para membros." }, 403);
        }

        const taskId = Number(videoCompleteRoute[1]);

        if (!Number.isSafeInteger(taskId) || taskId <= 0) {
          return json({ error: "Vídeo inválido." }, 400);
        }

        let body;

        try {
          body = await request.json();
        } catch {
          return json({ error: "Dados enviados inválidos." }, 400);
        }

        const watchToken = String(body.watch_token || "");

        if (!/^[a-f0-9]{64}$/.test(watchToken)) {
          return json({ error: "Sessão de visualização inválida." }, 400);
        }

        const tokenHash = await sha256(watchToken);
        const now = Date.now();

        const watchSession = await env.DB.prepare(`
          SELECT
            id,
            started_at,
            expires_at,
            completed_at
          FROM video_watch_sessions
          WHERE token_hash = ?
            AND user_id = ?
            AND task_id = ?
          LIMIT 1
        `).bind(tokenHash, user.id, taskId).first();

        if (!watchSession) {
          return json({
            error: "Sessão de visualização não encontrada."
          }, 404);
        }

        if (watchSession.completed_at) {
          return json({
            error: "Esta sessão já foi utilizada."
          }, 409);
        }

        if (Number(watchSession.expires_at) <= now) {
          return json({
            error: "A sessão expirou. Inicie o vídeo novamente."
          }, 410);
        }

        const elapsed = now - Number(watchSession.started_at);

        if (elapsed < VIDEO_MIN_WATCH_MS) {
          return json({
            error: "Aguarde pelo menos 8 segundos antes de concluir.",
            remaining_ms: VIDEO_MIN_WATCH_MS - elapsed
          }, 400);
        }

        /*
         * O lote é transacional no D1:
         * 1. Consome a sessão uma única vez.
         * 2. Registra uma conclusão única por membro e vídeo.
         * 3. Credita R$ 1,28 somente se a conclusão foi inserida.
         */
        const batchResult = await env.DB.batch([
          env.DB.prepare(`
            UPDATE video_watch_sessions
            SET completed_at = CURRENT_TIMESTAMP
            WHERE token_hash = ?
              AND user_id = ?
              AND task_id = ?
              AND completed_at IS NULL
              AND started_at <= ?
              AND expires_at > ?
          `).bind(
            tokenHash,
            user.id,
            taskId,
            now - VIDEO_MIN_WATCH_MS,
            now
          ),

          env.DB.prepare(`
            INSERT OR IGNORE INTO task_completions (
              user_id,
              task_id,
              status
            )
            SELECT ?, ?, 'completed'
            WHERE changes() = 1
          `).bind(user.id, taskId),

          env.DB.prepare(`
            INSERT INTO wallet_transactions (
              user_id,
              amount_cents,
              transaction_type,
              description
            )
            SELECT ?, ?, 'video_reward', ?
            WHERE changes() = 1
          `).bind(
            user.id,
            VIDEO_REWARD_CENTS,
            `Recompensa pela conclusão do vídeo ${taskId}`
          )
        ]);

        const sessionChanged = Number(
          batchResult[0]?.meta?.changes || 0
        );

        const completionChanged = Number(
          batchResult[1]?.meta?.changes || 0
        );

        const creditChanged = Number(
          batchResult[2]?.meta?.changes || 0
        );

        if (sessionChanged !== 1) {
          return json({
            error: "Esta sessão já foi utilizada ou expirou."
          }, 409);
        }

        if (completionChanged !== 1 || creditChanged !== 1) {
          return json({
            error: "Não foi possível registrar uma nova recompensa. Verifique se o vídeo já foi concluído."
          }, 409);
        }

        const balance = await env.DB.prepare(`
          SELECT COALESCE(SUM(amount_cents), 0) AS balance_cents
          FROM wallet_transactions
          WHERE user_id = ?
        `).bind(user.id).first();

        return json({
          success: true,
          completed: true,
          credited: true,
          reward_cents: VIDEO_REWARD_CENTS,
          balance_cents: Number(balance?.balance_cents || 0),
          message: "Vídeo concluído. Recompensa registrada."
        });
      }

      // CONSULTAR DADOS OU EDITAR MEMBRO - ADMINISTRADOR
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

        if (request.method === "GET") {
          const member = await env.DB.prepare(`
            SELECT id, name, phone, email, status, role
            FROM users
            WHERE id = ?
          `).bind(memberId).first();

          if (!member) {
            return json({ error: "Membro não encontrado." }, 404);
          }

          return json({ success: true, member });
        }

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
          return json({ error: "Informe um e-mail válido." }, 400);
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

      // LISTAR E PESQUISAR MEMBROS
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
            SELECT id, name, phone, email, status, role
            FROM users
            WHERE name LIKE ?
               OR phone LIKE ?
               OR email LIKE ?
            ORDER BY id DESC
            LIMIT 100
          `).bind(term, term, term).all();
        } else {
          result = await env.DB.prepare(`
            SELECT id, name, phone, email, status, role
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
        return json({ error: "Rota não encontrada." }, 404);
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
