// Public institutional site regression. No production data or external requests.
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";

const base = "http://127.0.0.1:3107";
const browser = await chromium.launch({ headless: true });
try {
  for (const width of [320,360,390,768,1280,1366,1440]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, locale: "pt-BR", serviceWorkers: "block" });
    await context.route("**/*", route => {
      const url = new URL(route.request().url());
      return url.origin === base && !url.pathname.startsWith("/api/") ? route.continue() : route.abort();
    });
    const page = await context.newPage();
    const response = await page.goto(base+"/site", { waitUntil: "domcontentloaded" });
    assert.equal(response?.status(), 200);
    await page.getByRole("heading", { level: 1 }).waitFor();
    assert.equal(await page.locator(".proar-public h1").count(), 1);
    assert.ok((await page.locator(".proar-public h1").innerText()).includes("resultado"));
    assert.equal(await page.locator(".pp-module").count(), 10);
    assert.equal(await page.locator(".pp-plan").count(), 3);
    assert.equal(await page.getByRole("link", { name: "Criar teste grátis por 30 dias" }).getAttribute("href"), "https://teste.proar.online");
    assert.equal(await page.getByRole("link", { name: "Termos de Uso" }).getAttribute("href"), "/termos");
    assert.equal(await page.getByRole("link", { name: "Privacidade" }).getAttribute("href"), "/privacidade");
    assert.ok(await page.locator(".pp-demo figcaption").innerText().then(t=>t.includes("fictícios")));
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth);
    assert.ok(overflow<=1,`Overflow horizontal de ${overflow}px em ${width}px`);
    if(width<=860){
      await page.locator(".pp-mobile-nav summary").click();
      assert.ok(await page.locator(".pp-mobile-nav nav").isVisible());
      await page.locator(".pp-mobile-nav nav").getByRole("link",{name:"Funcionalidades"}).click();
      await page.waitForURL("**#funcionalidades");
    }
    console.log(`Site público responsivo: ${width}px aprovado`);
    await context.close();
  }
} finally {
  await browser.close();
}
