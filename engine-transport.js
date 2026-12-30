/* Mountain Oasis static web transport: lossless chunk streaming for hosted game assets. */
(() => {
  const original = window.fetch.bind(window);
  const specs = {"index.wasm": {"length": 32012415, "mime": "application/wasm", "parts": ["index-part-01.wasm", "index-part-02.wasm", "index-part-03.wasm", "index-part-04.wasm", "index-part-05.wasm"]}, "index.pck": {"length": 10976424, "mime": "application/octet-stream", "parts": ["index-part-01.pck", "index-part-02.pck"]}};
  const canonical = Object.entries(specs).map(([name, spec]) => ({ target: new URL(name, document.baseURI), spec }));
  window.fetch = (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input), document.baseURI);
    const entry = canonical.find(({target}) => url.origin === target.origin && url.pathname === target.pathname);
    if (!entry) return original(input, init);
    const {spec} = entry, length = spec.length;
    const urls = spec.parts.map(name => new URL(name, document.baseURI).href);
    const headers = {"Content-Type":spec.mime,"Content-Length":String(length)};
    const method = ((init && init.method) || (input instanceof Request ? input.method : "GET")).toUpperCase();
    if (method === "HEAD") return Promise.resolve(new Response(null,{headers}));
    if (method !== "GET") return original(input, init);
    const signal = (init && init.signal) || (input instanceof Request ? input.signal : undefined);
    let cursor = 0, reader = null, sent = 0;
    const stream = new ReadableStream({
      async pull(controller) {
        try {
          while (true) {
            if (reader === null) {
              if (cursor >= urls.length) {
                if (sent !== length) throw Error("Incorrect game asset size: " + sent);
                controller.close(); return;
              }
              const response = await original(urls[cursor++], { credentials:"same-origin", signal });
              if (!response.ok || !response.body) throw Error("Game asset download failed: HTTP " + response.status);
              reader = response.body.getReader();
            }
            const result = await reader.read();
            if (result.done) { reader.releaseLock(); reader = null; continue; }
            sent += result.value.byteLength;
            if (sent > length) throw Error("Incorrect game asset size");
            controller.enqueue(result.value); return;
          }
        } catch (error) {
          if (reader) { try { await reader.cancel(error); } catch (_) {} }
          controller.error(error);
        }
      },
      async cancel(reason) { if (reader) { try { await reader.cancel(reason); } catch (_) {} } }
    });
    return Promise.resolve(new Response(stream,{headers}));
  };
})();
