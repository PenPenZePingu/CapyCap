import assert from "node:assert/strict";
import test from "node:test";

const origin = process.env.CAPPY_TEST_ORIGIN ?? "http://127.0.0.1:3000";
const url = (path) => new URL(path, origin);
const englishHeaders = { cookie: "cappycap-language=en" };
const french = { cookie: "cappycap-language=fr" };
const post = { origin, "content-type": "application/json" };

test("French is the default and English uses the same routes", async () => {
  const cases = [
    ["/", /Less stress\. More possibilities\./, /Trouve ton cap/],
    ["/rubriques/evenements", /Explore events/, /Explorer les événements/],
    ["/rubriques/logement", /Housing/, /Logement/],
    ["/rubriques/emploi", /Jobs &amp; Internships/, /Emploi et stages/],
    ["/rubriques/aides", /Aid, Rights &amp; Budget/, /Aides, droits et budget/],
    ["/rubriques/mobilite", /International Mobility/, /Mobilité internationale/],
  ];
  for (const [path, english, original] of cases) {
    const [en, fr] = await Promise.all([fetch(url(path), { headers: englishHeaders }), fetch(url(path))]);
    assert.equal(en.status, 200, path);
    assert.equal(fr.status, 200, path);
    const [enHtml, frHtml] = await Promise.all([en.text(), fr.text()]);
    assert.match(enHtml, /<html lang="en"/);
    assert.match(frHtml, /<html lang="fr"/);
    assert.match(enHtml, english);
    assert.match(frHtml, original);
  }
});

test("web app metadata uses the same locale as the application", async () => {
  for (const [headers, locale] of [[englishHeaders, "en"], [{}, "fr"]]) {
    const manifest = await fetch(url("/manifest.webmanifest"), { headers }).then((response) => response.json());
    assert.equal(manifest.lang, locale);
    assert.equal(manifest.start_url, "/");
    assert.equal(manifest.name, "CappyCap");
  }
});

test("housing validation keeps its status and response schema in both languages", async () => {
  const messages = await Promise.all([englishHeaders, french].map(async (headers) => {
    const response = await fetch(url("/api/housing"), {
      method: "POST", headers: { ...post, ...headers }, body: "null",
    });
    assert.equal(response.status, 400);
    return response.json();
  }));
  assert.deepEqual(messages, [{ message: "Invalid request." }, { message: "Requête invalide." }]);
});

test("Cappy's local progress reply uses the selected language and preserves the streaming schema", async () => {
  const cases = [
    [englishHeaders, "How many tasks are left in my checklist?", /2 of 5 tasks checked off/],
    [french, "Combien de tâches reste-t-il dans ma checklist ?", /2 sur 5 tâches cochées/],
  ];
  await Promise.all(cases.map(async ([headers, question, expected]) => {
    const response = await fetch(url("/api/chat"), {
      method: "POST", headers: { ...post, ...headers },
      body: JSON.stringify({ question, history: [], project: { destination: "ES", type: "exchange", done: 2, total: 5 } }),
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("x-cappy-source"), "project");
    const events = (await response.text()).trim().split("\n").map((line) => JSON.parse(line));
    assert.match(events[0].text, expected);
    assert.deepEqual(events.map((event) => event.type), ["delta", "done"]);
  }));
});

test("localized API requests still reject an untrusted origin", async () => {
  const response = await fetch(url("/api/chat"), {
    method: "POST", headers: { ...post, origin: "https://example.invalid", ...french }, body: "{}",
  });
  assert.equal(response.status, 403);
});
