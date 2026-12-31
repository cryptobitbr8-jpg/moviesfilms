
export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/status") {
      try {
        const result = await env.DB.prepare(
          "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name"
        ).all();

        return Response.json({
          status: "online",
          project: "MOVIESFILMS",
          database: "connected",
          tables: result.results
        });
      } catch (error) {
        return Response.json({
          status: "error",
          message: "Não foi possível acessar o banco de dados."
        }, { status: 500 });
      }
    }

    return env.ASSETS.fetch(request);
  }
};
