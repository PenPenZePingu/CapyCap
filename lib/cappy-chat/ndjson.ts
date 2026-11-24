const maxLineLength = 64 * 1024;

// Les événements texte peuvent être fractionnés au milieu d'un caractère UTF-8.
async function* readUtf8Lines(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    for (;;) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });

      let newline = buffer.indexOf("\n");
      while (newline !== -1) {
        if (newline > maxLineLength) throw new Error("Ligne de flux trop longue");
        yield buffer.slice(0, newline).replace(/\r$/, "");
        buffer = buffer.slice(newline + 1);
        newline = buffer.indexOf("\n");
      }

      if (buffer.length > maxLineLength) throw new Error("Ligne de flux trop longue");
      if (done) {
        if (buffer) yield buffer.replace(/\r$/, "");
        break;
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

export async function* readNdjson(body: ReadableStream<Uint8Array>) {
  for await (const line of readUtf8Lines(body)) {
    if (line.trim()) yield JSON.parse(line) as unknown;
  }
}

export async function* readServerEvents(body: ReadableStream<Uint8Array>) {
  let data = "";
  for await (const line of readUtf8Lines(body)) {
    if (!line && data) {
      yield data;
      data = "";
    } else if (line.startsWith("data:")) {
      const value = line.slice(5).replace(/^ /, "");
      data = data ? data + "\n" + value : value;
      if (data.length > maxLineLength) throw new Error("Événement de flux trop long");
    }
  }
  if (data) yield data;
}
