import { NextRequest, NextResponse } from "next/server";
import {readSession} from "./lib/proar-auth";
import {validateEmployeeAccess} from "./lib/employee-session-validation";
import { normalizeHost, rootDomain, tenantSlugFromHost } from "./lib/tenant-host";

const withPublicSecurity = (response: NextResponse) => {
  response.headers.set("Cache-Control", "private, no-store, max-age=0, must-revalidate");
  response.headers.set("Pragma", "no-cache");
  response.headers.set("Expires", "0");
  response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  return response;
};

export function proxy(request: NextRequest) {
  const path=request.nextUrl.pathname.replace(/^\/mobile(?=\/api\/)/,"");
  const token=request.cookies.get("proar_session")?.value;
  if(token&&path.startsWith("/api/")&&path!=="/api/health"&&
    !(path==="/api/auth"&&(request.method==="POST"||request.method==="DELETE"))){
    const session=readSession(token);
    if(session?.legacy)return validateEmployeeAccess(session).then(decision=>{
      if(decision==="valid")return routeRequest(request);
      const status=decision==="unavailable"?503:401;
      const response=NextResponse.json({authenticated:false,code:status===503?"EMPLOYEE_ACCESS_NOT_AVAILABLE":"EMPLOYEE_LOGIN_REQUIRED",
       error:status===503?"Não foi possível conferir seu acesso agora. Tente novamente.":"Seu acesso mudou. Entre novamente no ProAR."},{status,headers:{"Cache-Control":"private, no-store"}});
      if(status===401)response.cookies.set("proar_session","",{httpOnly:true,secure:true,sameSite:"lax",path:"/",maxAge:0});
      return response;
    });
  }
  return routeRequest(request);
}

function routeRequest(request: NextRequest) {
  const host = normalizeHost(request.headers.get("host"));
  const domain = rootDomain();
  const pathname = request.nextUrl.pathname;
  const mobilePath = pathname === "/mobile" || pathname.startsWith("/mobile/");
  const effectivePathname = mobilePath ? (pathname.slice(7) || "/") : pathname;

  if ((host === domain || host === `www.${domain}`) && !pathname.startsWith("/api/") && !pathname.startsWith("/_next/") && pathname !== "/favicon.ico" && pathname !== "/termos" && pathname !== "/privacidade" && pathname !== "/robots.txt" && pathname !== "/sitemap.xml" && pathname !== "/.well-known/security.txt") {
    if (pathname !== "/site") { const url = request.nextUrl.clone(); url.pathname = "/site"; return NextResponse.rewrite(url); }
  }
  if (host === `teste.${domain}` && pathname === "/") {
    const url = request.nextUrl.clone(); url.pathname = "/teste"; return withPublicSecurity(NextResponse.rewrite(url));
  }
  if (host === `manager.${domain}` && !pathname.startsWith("/api/") && !pathname.startsWith("/_next/") && pathname !== "/favicon.ico" && pathname !== "/robots.txt" && pathname !== "/.well-known/security.txt") {
    if (pathname !== "/manager") { const url = request.nextUrl.clone(); url.pathname = "/manager"; return withPublicSecurity(NextResponse.rewrite(url)); }
  }

  const mobileHost = host.startsWith("mobile.");
  const mobileExperience = mobileHost || mobilePath;
  const tenantHost = mobileHost ? host.slice("mobile.".length) : host;
  const tenant = tenantSlugFromHost(tenantHost, domain);
  const headers = new Headers(request.headers);
  if (tenant) headers.set("x-proar-tenant", tenant); else headers.delete("x-proar-tenant");
  if (mobileExperience) { headers.set("x-proar-experience","mobile"); headers.set("x-proar-mobile-tenant",tenant||"default"); }
  if ((mobilePath && pathname !== "/mobile") || (mobileHost && pathname === "/")) { const url=request.nextUrl.clone(); url.pathname=mobileHost && pathname === "/" ? "/mobile" : effectivePathname; const rewritten=NextResponse.rewrite(url,{request:{headers}}); rewritten.cookies.set("proar-experience","mobile",{sameSite:"lax",secure:true,path:"/"}); rewritten.cookies.set("proar-mobile-tenant",tenant||"default",{sameSite:"lax",secure:true,path:"/"}); return withPublicSecurity(rewritten); }

  // Todo tenant possui uma porta de entrada pública. Os aliases renderizam a mesma
  // tela de autenticação da raiz sem depender de cookie ou sessão pré-existente.
  if (tenant && ["/login", "/auth", "/signin"].includes(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    return withPublicSecurity(NextResponse.rewrite(url, { request: { headers } }));
  }

  const response = NextResponse.next({ request: { headers } });
  if (mobileExperience) {
    response.cookies.set("proar-experience","mobile",{sameSite:"lax",secure:true,path:"/"});
    response.cookies.set("proar-mobile-tenant",tenant||"default",{sameSite:"lax",secure:true,path:"/"});
  } else if (request.cookies.get("proar-experience")?.value === "mobile") {
    // /mobile is an interface mode, not a permanent account preference.
    // Clear stale cookies when the same browser returns to the full tenant ERP.
    response.cookies.set("proar-experience","",{sameSite:"lax",secure:true,path:"/",maxAge:0});
    response.cookies.set("proar-mobile-tenant","",{sameSite:"lax",secure:true,path:"/",maxAge:0});
  }
  if (tenant && pathname === "/") return withPublicSecurity(response);
  return response;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
