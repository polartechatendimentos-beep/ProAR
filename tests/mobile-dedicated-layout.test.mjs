import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("/mobile owns a dedicated touch shell",async()=>{
  const mobile=await readFile(new URL("../components/ProARMobile.tsx",import.meta.url),"utf8");
  const today=await readFile(new URL("../components/MobileToday.tsx",import.meta.url),"utf8");
  const responsive=await readFile(new URL("../app/responsive-hardening.css",import.meta.url),"utf8");
  const routes=await readFile(new URL("../components/work-routes.css",import.meta.url),"utf8");
  const page=await readFile(new URL("../app/page.tsx",import.meta.url),"utf8");

  assert.ok(mobile.includes('dataset.proarExperience="mobile"'));
  assert.ok(mobile.includes('classList.add("proar-mobile-route")'));
  assert.ok(!mobile.includes("<MobileRouteControls/>"));

  assert.ok(today.includes("mobile-route-summary"));
  assert.ok(today.includes("<MobileRouteControls/>"));
  assert.ok(today.includes('className="mobile-quick-actions"'));
  assert.ok(!today.includes('className="mobile-context-nav"'));

  assert.ok(responsive.includes('html[data-proar-experience="mobile"] .mobile-dedicated-experience .sidebar'));
  assert.ok(responsive.includes('html[data-proar-experience="mobile"] .mobile-dedicated-experience .mobile-nav'));
  assert.ok(responsive.includes('html[data-proar-experience="mobile"] .customer-panel tbody tr'));
  assert.ok(routes.includes('html[data-proar-experience="mobile"] .mobile-today'));
  assert.ok(routes.includes('html[data-proar-experience="mobile"] .mobile-route-summary'));

  assert.ok(page.includes('{name:"Vendas",label:"PDV",icon:ShoppingBag}'));
  assert.ok(page.includes('aria-controls="proar-modules-sidebar" aria-expanded={open} onClick={toggle}'));
  assert.ok(!page.includes('{name:"Configurações",label:"Mais",icon:MoreHorizontal}'));
});

console.log("mobile-dedicated-layout.test.mjs: ok");

test("menu lateral aberto no celular é limitado a 260 px, mantém rótulos completos e saída acessível",async()=>{
 const css=await readFile(new URL("../app/work-mode-layout.css",import.meta.url),"utf8");
 const page=await readFile(new URL("../app/page.tsx",import.meta.url),"utf8");
 assert.match(css,/@media\(max-width:800px\)\{[\s\S]*?#proar-modules-sidebar\.sidebar\.open[\s\S]*?width:min\(260px,calc\(100vw - 28px\)\)!important/);
 assert.match(css,/button>span:nth-child\(2\)\{[^}]*white-space:normal!important;overflow:visible!important/);
 assert.match(css,/button>\.nav-icon\{flex-shrink:0/);
 assert.match(css,/button\{height:auto!important;min-height:34px!important/);
 assert.match(page,/className="proar-mobile-menu-close" aria-label="Fechar menu principal"/);
});
