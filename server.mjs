import { createServer } from "node:http";
import { randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, renameSync, statSync } from "node:fs";
import { resolve, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { defaults, installments, months, validDate, validMoney, validSettings } from "./domain.mjs";

const root = fileURLToPath(new URL(".", import.meta.url));
const stateDirectory = resolve(root, process.env.EXODO_DEMO_STATE_DIR || ".runtime");
const dist = resolve(root, "dist");
const statePath = resolve(stateDirectory, "state.json");
const port = Number(process.env.EXODO_DEMO_PORT || 3148);
const readJson = (path) => JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, ""));
const seedPath = resolve(root, process.env.EXODO_DEMO_SEED_PATH || "seed.json");
let seed;
try {
  seed = readJson(seedPath);
} catch (error) {
  if (error.code !== "ENOENT") throw error;
  console.error("Falta seed.json. Colocá los datos autorizados junto al servidor o copiá seed.example.json a seed.json para iniciar una instancia vacía.");
  process.exit(1);
}

mkdirSync(stateDirectory, { recursive: true });
let state;
try {
  state = readJson(statePath);
} catch (error) {
  if (error.code !== "ENOENT") throw error;
  state = {
    adminToken: randomBytes(24).toString("base64url"),
    codes: Object.fromEntries(seed.students.map(({ id }) => [id, randomBytes(15).toString("base64url")])),
    settings: defaults,
    payments: [],
  };
  save(state);
}

function save(next) {
  writeFileSync(statePath + ".tmp", JSON.stringify(next), "utf8");
  renameSync(statePath + ".tmp", statePath);
  state = next;
}

const group = {
  school: seed.group.school,
  locality: seed.group.locality,
  course: seed.group.course,
  product: seed.group.product,
  cashPrice: seed.group.cashPrice,
  installmentCount: seed.group.installmentCount,
};
const publicData = { group, categories: seed.categories.map((category) => category === "Pubicidad" ? "Publicidad" : category) };
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon",
};
const allowedReceipts = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

function privateHeaders(response) {
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("Referrer-Policy", "no-referrer");
  response.setHeader("X-Robots-Tag", "noindex, nofollow");
  response.setHeader("Content-Security-Policy", "default-src 'self'; img-src 'self' blob: data:; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
}

function json(response, status, value) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(value));
}

function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

function adminAuthorized(request) {
  const token = Buffer.from(request.headers.authorization || "");
  const expected = Buffer.from("Bearer " + state.adminToken);
  return token.length === expected.length && timingSafeEqual(token, expected);
}

function visiblePayment(payment) {
  const { receipt, studentName, ...details } = payment;
  const currentName = seed.students.find(({ id }) => id === payment.studentId)?.name;
  return { ...details, studentName: currentName ?? studentName, hasReceipt: Boolean(receipt) };
}

function family(student) {
  const payments = state.payments.filter(({ studentId }) => studentId === student.id);
  return {
    group,
    student: { id: student.id, name: student.name, status: student.status },
    asOf: state.settings.asOf,
    installments: installments(student, state.settings, payments),
    transfer: seed.transfer,
    payments: payments.map(visiblePayment),
  };
}

function admin() {
  const paymentsByStudent = new Map();
  for (const payment of state.payments) {
    if (!paymentsByStudent.has(payment.studentId)) paymentsByStudent.set(payment.studentId, []);
    paymentsByStudent.get(payment.studentId).push(payment);
  }
  return {
    ...publicData,
    group: seed.group,
    transfer: seed.transfer,
    settings: state.settings,
    sources: seed.sources,
    notes: seed.notes,
    students: seed.students.map((student) => {
      const amounts = installments(student, state.settings, paymentsByStudent.get(student.id) || []);
      return {
        ...student,
        code: student.status === "crossed" ? null : state.codes[student.id],
        installments: amounts,
        balance: student.status === "crossed" ? 0 : amounts.reduce((sum, row) => sum + Math.round(row.balance * 100), 0) / 100,
      };
    }),
    payments: state.payments.map(visiblePayment),
  };
}

async function bodyOf(request, limit = 6000) {
  let length = 0;
  const buffers = [];
  for await (const part of request) {
    length += part.length;
    if (length > limit) fail(413, "El archivo o formulario supera el tamaño permitido.");
    buffers.push(part);
  }
  try {
    const value = JSON.parse(Buffer.concat(buffers).toString("utf8"));
    if (!value || typeof value !== "object" || Array.isArray(value)) fail(400, "Formulario inválido.");
    return value;
  } catch {
    fail(400, "Formulario inválido.");
  }
}

function receiptOf(value) {
  if (!value || !allowedReceipts.includes(value.type) || typeof value.name !== "string"
      || typeof value.data !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(value.data)) {
    fail(400, "Adjuntá un comprobante JPG, PNG, WEBP o PDF.");
  }
  const bytes = Buffer.from(value.data, "base64");
  if (bytes.length === 0 || bytes.length > 4 * 1024 * 1024) fail(413, "El comprobante admite hasta 4 MB.");
  const formatMatches = {
    "image/jpeg": bytes.subarray(0, 3).toString("hex") === "ffd8ff",
    "image/png": bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a",
    "image/webp": bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP",
    "application/pdf": bytes.subarray(0, 5).toString("ascii") === "%PDF-",
  };
  if (!formatMatches[value.type]) fail(400, "El contenido del comprobante no coincide con el tipo de archivo.");
  return { type: value.type, data: value.data };
}

function record(student, value, fromFamily) {
  const { index, amount, date } = value;
  const reference = typeof value.reference === "string" ? value.reference.trim() : "";
  if (!Number.isInteger(index) || index < 0 || index >= months.length || !validMoney(amount)
      || !validDate(date) || date > state.settings.asOf || !reference || reference.length > 120) {
    fail(400, "Revisá cuota, importe, referencia y fecha. La fecha debe ser igual o anterior a la fecha de corte.");
  }
  if (student.status !== "active") fail(409, "Este alumno no tiene cuotas activas.");
  const payments = state.payments.filter(({ studentId }) => studentId === student.id);
  if (installments(student, state.settings, payments)[index].status === "paid") fail(409, "La cuota está pagada.");
  if (state.payments.some((payment) => payment.reference.toLowerCase() === reference.toLowerCase() && payment.status !== "rejected")) {
    fail(409, "La referencia ya está registrada. Revisá la operación antes de volver a cargarla.");
  }

  const receipt = fromFamily ? receiptOf(value.receipt) : undefined;
  const payment = {
    id: randomUUID(),
    studentId: student.id,
    studentName: student.name,
    index,
    amount,
    date,
    reference,
    status: fromFamily ? "pending" : "confirmed",
    receipt,
  };
  save({ ...state, payments: [...state.payments, payment] });
}

async function route(request, response) {
  privateHeaders(response);
  const localHosts = ["127.0.0.1:" + port, "localhost:" + port];
  if (!localHosts.includes(request.headers.host)) {
    return json(response, 403, { error: "Acceso local requerido." });
  }
  const url = new URL(request.url, "http://127.0.0.1:" + port);
  const path = url.pathname;
  const method = request.method;
  if (path.startsWith("/api/") && request.headers["sec-fetch-site"] === "cross-site") {
    return json(response, 403, { error: "Acceso local requerido." });
  }
  if (path === "/api/public" && method === "GET") return json(response, 200, publicData);

  const familyRoute = path.match(/^\/api\/family\/([A-Za-z0-9_-]{20})(\/payments)?$/);
  if (familyRoute) {
    const student = seed.students.find((item) => item.status !== "crossed" && state.codes[item.id] === familyRoute[1]);
    if (!student) return json(response, 404, { error: "El código no corresponde a una ficha disponible." });
    if (method === "GET" && !familyRoute[2]) return json(response, 200, family(student));
    if (method === "POST" && familyRoute[2]) {
      record(student, await bodyOf(request, 5_650_000), true);
      return json(response, 201, family(student));
    }
  }

  if (path.startsWith("/api/admin")) {
    if (!adminAuthorized(request)) return json(response, 401, { error: "Ingresá el acceso del equipo de Éxodo." });
    if (path === "/api/admin" && method === "GET") return json(response, 200, admin());
    if (path === "/api/admin/settings" && method === "POST") {
      const proposed = await bodyOf(request);
      if (!validSettings(proposed)) fail(400, "Ingresá montos válidos, frecuencia y vencimientos en orden.");
      const { baseAmount, interestAmount, frequency, dueDates, asOf } = proposed;
      if (state.payments.some((payment) => payment.status !== "rejected" && payment.date > asOf)) {
        fail(409, "La fecha de corte no puede ser anterior a pagos registrados.");
      }
      save({ ...state, settings: { baseAmount, interestAmount, frequency, dueDates, asOf } });
      return json(response, 200, admin());
    }


    const sourceRoute = path.match(/^\/api\/admin\/sources\/([1-6])$/);
    if (method === "GET" && sourceRoute) {
      const file = resolve(root, "source-images", sourceRoute[1] + ".png");
      if (!statSync(file, { throwIfNoEntry: false })?.isFile()) fail(404, "Imagen original no disponible.");
      response.writeHead(200, {
        "Content-Type": "image/png",
        "Content-Disposition": "attachment; filename=adjunto-" + sourceRoute[1] + ".png",
      });
      return response.end(readFileSync(file));
    }

    const direct = path.match(/^\/api\/admin\/students\/(\d+)\/payments$/);
    if (direct && method === "POST") {
      const student = seed.students.find(({ id }) => id === Number(direct[1]));
      if (!student) fail(404, "Alumno inexistente.");
      record(student, await bodyOf(request), false);
      return json(response, 201, admin());
    }

    const paymentRoute = path.match(/^\/api\/admin\/payments\/([a-f0-9-]{36})(\/receipt)?$/);
    if (paymentRoute) {
      if (method === "POST" && !paymentRoute[2]) {
        const { action } = await bodyOf(request);
        const payment = state.payments.find(({ id }) => id === paymentRoute[1]);
        if (!payment) fail(404, "Pago inexistente.");
        if (payment.status !== "pending") fail(409, "El pago ya fue revisado.");
        if (!["confirm", "reject"].includes(action)) fail(400, "Acción inválida.");
        const status = action === "confirm" ? "confirmed" : "rejected";
        save({ ...state, payments: state.payments.map((item) => item.id === payment.id ? { ...item, status } : item) });
        return json(response, 200, admin());
      }
      if (method === "GET" && paymentRoute[2]) {
        const payment = state.payments.find(({ id }) => id === paymentRoute[1]);
        if (!payment?.receipt) fail(404, "Comprobante inexistente.");
        const extensions = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };
        response.writeHead(200, {
          "Content-Type": payment.receipt.type,
          "Content-Disposition": "attachment; filename=comprobante." + extensions[payment.receipt.type],
        });
        return response.end(Buffer.from(payment.receipt.data, "base64"));
      }
    }
  }

  if (path.startsWith("/api/") || method !== "GET") return json(response, 404, { error: "Ruta inexistente." });
  const page = ["/", "/admin", "/admin/", "/familia"].includes(path) || path.startsWith("/familia/");
  const relative = page ? "index.html" : decodeURIComponent(path).replace(/^\/+/, "");
  const file = resolve(dist, relative);
  const type = types[extname(file)];
  if (!file.startsWith(dist + sep) || !type || !statSync(file, { throwIfNoEntry: false })?.isFile()) {
    return json(response, 404, { error: "Página inexistente." });
  }
  response.writeHead(200, { "Content-Type": type });
  response.end(readFileSync(file));
}

const server = createServer((request, response) => {
  route(request, response).catch((error) => {
    if (!error.status) console.error(error.message);
    if (!response.headersSent) json(response, error.status || 500, { error: error.status ? error.message : "No pudimos completar la operación." });
    else response.end();
  });
});

server.listen(port, "127.0.0.1", () => {
  const origin = "http://127.0.0.1:" + port;
  const adminUrl = origin + "/admin#" + state.adminToken;
  writeFileSync(resolve(stateDirectory, "panel-url.txt"), adminUrl + "\n", "utf8");
  console.log("Portal: " + origin);
  if (process.stdout.isTTY) console.log("Panel privado: " + adminUrl);
});
