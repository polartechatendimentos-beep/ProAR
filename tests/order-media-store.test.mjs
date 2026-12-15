import test from "node:test";
import assert from "node:assert/strict";
import { externalizeOrderMedia, orderMediaPath, isOrderMediaUrl } from "../lib/order-media-store.ts";

const jpg = "data:image/jpeg;base64," + Buffer.from("foto-antes").toString("base64");
const png = "data:image/png;base64," + Buffer.from("foto-depois").toString("base64");
const sig = "data:image/png;base64," + Buffer.from("assinatura").toString("base64");

test("fotos da OS viram link de arquivo; assinaturas ficam na OS", async () => {
  const saved = [];
  const put = async (path, bytes, type) => { saved.push({ path, size: bytes.length, type }); };
  const state = { serviceOrders: [{ id: "OS-1", photoBefore: jpg, photoAfter: png, clientSignature: sig, photos: { before: [jpg], after: [png, "texto"] } }, { id: "OS-2", photoBefore: "" }] };
  const { state: next, uploaded } = await externalizeOrderMedia(state, "polartech-principal", put);
  const os = next.serviceOrders[0];
  assert.ok(isOrderMediaUrl(os.photoBefore));
  assert.ok(isOrderMediaUrl(os.photoAfter));
  assert.equal(os.photos.before[0], os.photoBefore);
  assert.equal(os.photos.after[1], "texto");
  assert.equal(os.clientSignature, sig);
  assert.equal(uploaded, 2); // mesma foto repetida é enviada uma vez só
  assert.equal(saved[0].type, "image/jpeg");
  assert.ok(saved[0].path.startsWith("proar-private/os-media/"));
  assert.equal(state.serviceOrders[0].photoBefore, jpg); // não altera o objeto original
  assert.equal(next.serviceOrders[1], state.serviceOrders[1]);
});

test("falha no envio mantém a foto como estava", async () => {
  const state = { serviceOrders: [{ id: "OS-1", photoBefore: jpg }] };
  const { state: next, kept } = await externalizeOrderMedia(state, "c", async () => { throw new Error("blob fora"); });
  assert.equal(next.serviceOrders[0].photoBefore, jpg);
  assert.equal(kept, 1);
});

test("limite por gravação deixa o restante para a próxima", async () => {
  const many = Array.from({ length: 5 }, (_, i) => "data:image/jpeg;base64," + Buffer.from("f" + i).toString("base64"));
  const state = { serviceOrders: [{ id: "OS-1", photos: { before: many } }] };
  const { state: next, uploaded, kept } = await externalizeOrderMedia(state, "c", async () => {}, { maxUploads: 3 });
  assert.equal(uploaded, 3); assert.equal(kept, 2);
  assert.equal(next.serviceOrders[0].photos.before.filter(isOrderMediaUrl).length, 3);
});

test("caminho do arquivo é separado por empresa", () => {
  const sha = "a".repeat(64);
  assert.notEqual(orderMediaPath("empresa-a", sha, "jpg"), orderMediaPath("empresa-b", sha, "jpg"));
  assert.throws(() => orderMediaPath("x", "../../etc", "jpg"));
  assert.equal(isOrderMediaUrl("/api/os-media/" + sha + ".jpg"), true);
  assert.equal(isOrderMediaUrl("https://evil/api/os-media/" + sha + ".jpg"), false);
});
