export async function request(path, token, body, headers = {}, method) {
  const response = await fetch(path, {
    method: method || (body ? "POST" : "GET"),
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: "Bearer " + token }),
      ...headers,
    },
    body: body && JSON.stringify(body),
  });
  const raw = await response.text();
  let result;
  try {
    result = raw ? JSON.parse(raw) : {};
  } catch {
    throw Error(
      "Unexpected response. Check the Vite proxy and FastAPI terminal.",
    );
  }
  if (!response.ok) {
    const detail = result.detail;
    throw Error(
      Array.isArray(detail)
        ? detail.map((d) => d.msg).join(", ")
        : detail ||
            result.error_description ||
            "Request failed (" + response.status + ")",
    );
  }
  return result;
}

// This client targets the Day 3 stateless, JSON-response MCP server.
export async function connect(path, body) {
  const { token } = await request(path, null, body);
  const profile = await request("/api/auth/me", token);
  let id = 0;
  const headers = { Accept: "application/json, text/event-stream" };
  async function rpc(method, params, notify = false) {
    const msg = { jsonrpc: "2.0", method, params };
    if (!notify) msg.id = ++id;
    const reply = await request("/mcp", token, msg, headers);
    if (reply.error) throw Error(reply.error.message);
    return reply.result;
  }
  const info = await rpc("initialize", {
    protocolVersion: "2025-11-25",
    capabilities: {},
    clientInfo: { name: "twiggy-web", version: "0.1.0" },
  });
  headers["MCP-Protocol-Version"] = info.protocolVersion;
  await rpc("notifications/initialized", {}, true);
  return {
    profile,
    async chat(payload, update) {
      const res = await fetch("/api/genie/chat", {
        method: "POST",
        body: JSON.stringify(payload),
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
      });
      if (!res.ok) throw Error("Chat unavailable");
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "",
        answer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) throw Error("Interrupted");
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop();
        for (const line of lines) {
          if (!line.trim()) continue;
          const part = JSON.parse(line);
          if (part.error) throw Error("Offline");
          if (part.done && answer.trim()) return answer;
          if (part.text) {
            answer += part.text;
            update(answer);
          }
        }
      }
    },
    remove: (id) =>
      request(
        "/api/cart/remove/" + encodeURIComponent(id),
        token,
        undefined,
        {},
        "DELETE",
      ),
    update: (data) => request("/api/auth/profile", token, data, {}, "PUT"),
    async call(name, args = {}) {
      const reply = await rpc("tools/call", { name, arguments: args });
      if (reply.isError)
        throw Error("Tool failed. Check the backend terminal.");
      const value =
        reply.structuredContent ?? JSON.parse(reply.content[0].text);
      if (!value.success) throw Error(value.error || "Tool request failed");
      return value.data;
    },
  };
}
