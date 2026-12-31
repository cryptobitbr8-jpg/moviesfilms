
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
    SELECT users.id, users.phone, users.status
    FROM user_sessions
    JOIN users ON users.id = user_sessions.user_id
    WHERE user_sessions.token_hash = ?
      AND user_sessions.expires_at > ?
      AND users.status = 'active'
  `).bind(tokenHash, Date.now()).first();

  return result || null;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    try {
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

      if (url.pathname === "/api/register" && request.method === "POST") {
        const body = await request.json();
        const phone = String(body.phone || "").replace(/\D/g, "");
        const email = String(body.email || "").trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  return json({ error: "Informe um e-mail válido." }, 400);
}
   const existingEmail = await env.DB.prepare(
  "SELECT id FROM users WHERE email = ?"
).bind(email).first();

if (existingEmail) {
  return json({ error: "Este e-mail já possui cadastro." }, 409);
}
        const password = String(body.password || "");

        if (phone.length < 10 || phone.length > 13) {
          return json({ error: "Informe um número de celular válido." }, 400);
        }

        if (password.length < 8 || password.length > 72) {
          return json({ error: "A senha deve ter entre 8 e 72 caracteres." }, 400);
        }

        const existing = await env.DB.prepare(
          "SELECT id FROM users WHERE phone = ?"
        ).bind(phone).first();

        if (existing) {
          return json({ error: "Este celular já possui cadastro." }, 409);
        }

        const passwordHash = await hashPassword(password);

        const result = await env.DB.prepare(
  "INSERT INTO users (phone, email, password_hash) VALUES (?, ?, ?)"
).bind(phone, email, passwordHash).run();

        const userId = result.meta.last_row_id;
        const token = await createSession(env, userId);

        return json(
          {
            success: true,
            message: "Cadastro realizado com sucesso.",
            user: { id: userId, phone }
          },
          201,
          { "Set-Cookie": sessionCookie(token) }
        );
      }

      if (url.pathname === "/api/login" && request.method === "POST") {
        const body = await request.json();
        const phone = String(body.phone || "").replace(/\D/g, "");
        const password = String(body.password || "");

        if (!phone || !password) {
          return json({ error: "Informe celular e senha." }, 400);
        }

        const user = await env.DB.prepare(
          "SELECT id, phone, password_hash, status FROM users WHERE phone = ?"
        ).bind(phone).first();

        if (
          !user ||
          user.status !== "active" ||
          !(await verifyPassword(password, user.password_hash))
        ) {
          return json({ error: "Celular ou senha incorretos." }, 401);
        }

        const token = await createSession(env, user.id);

        return json(
          {
            success: true,
            message: "Login realizado com sucesso.",
            user: { id: user.id, phone: user.phone }
          },
          200,
          { "Set-Cookie": sessionCookie(token) }
        );
      }

      if (url.pathname === "/api/me" && request.method === "GET") {
        const user = await getSessionUser(request, env);

        if (!user) {
          return json({ error: "Sessão não encontrada ou expirada." }, 401);
        }

        return json({ success: true, user });
      }

      if (url.pathname === "/api/logout" && request.method === "POST") {
        const token = getToken(request);

        if (token) {
          const tokenHash = await sha256(token);

          await env.DB.prepare(
            "DELETE FROM user_sessions WHERE token_hash = ?"
          ).bind(tokenHash).run();
        }

        return json(
          { success: true, message: "Sessão encerrada." },
          200,
          { "Set-Cookie": clearCookie() }
        );
      }

      if (url.pathname.startsWith("/api/")) {
        return json({ error: "Rota não encontrada." }, 404);
      }

      return env.ASSETS.fetch(request);

    } catch (error) {
      console.error("Erro na API:", error);

      return json({
        error: "Ocorreu um erro interno. Tente novamente."
      }, 500);
    }
  }
};
