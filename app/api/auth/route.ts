import { recordAuthAudit } from "../../../lib/auth-audit";
import { enforceAuthRateLimit } from "../../../lib/auth-rate-limit";
import { AuthRequestError, assertAuthOrigin, readAuthBody, authString } from "../../../lib/auth-request-security";
import { timingSafeEqual } from "node:crypto";
import { resolveTenantDb, tenantHeaders } from "../../../lib/tenant-rest";
import { employeeStateKeys, tenantEmployeeCandidate } from "../../../lib/tenant-employee-auth";
import { NextRequest, NextResponse } from "next/server";
import { authenticate, createSessionForUser, readSession, sessionCookieLifetime } from "../../../lib/proar-auth";
import { databaseFetch, supabaseConfigured, supabaseRest } from "../../../lib/supabase-rest";
import { hashPassword, verifyPassword } from "../../../lib/password";
import { tenantSlugFromHost } from "../../../lib/tenant-host";
import { validateCompanyAccess, validateCompanyAccessBySlug } from "../../../lib/company-access";
import { validateManagerCredentials } from "../../../lib/manager-auth";
import { classifyProarError } from "../../../lib/system-errors";
import { ALL_MANAGER_MODULES } from "../../../lib/manager-plans";
import { managerPlan } from "../../../lib/manager-plans";
const COOKIE_NAME = "proar_session";
const PRIMARY_COMPANY_ID = process.env.PROAR_PRIMARY_COMPANY_ID || "polartech-principal";
const PRIMARY_COMPANY_SLUG = (process.env.PROAR_PRIMARY_COMPANY_SLUG || "polartech").trim().toLowerCase();
const isPrimaryTenant = (companyId?: string, companySlug?: string) => companyId === PRIMARY_COMPANY_ID || String(companySlug || "").trim().toLowerCase() === PRIMARY_COMPANY_SLUG;
const primaryTenantModules = () => [...ALL_MANAGER_MODULES];
const contractedModules = (companyId?: string, companySlug?: string, planCode?: unknown) => isPrimaryTenant(companyId,companySlug) ? primaryTenantModules() : [...managerPlan(planCode || "basico").modules];
const safeEqual = (left: string, right: string) => { const a=Buffer.from(left); const b=Buffer.from(right); return a.length===b.length && timingSafeEqual(a,b); };

async function authenticateLegacyEmployee(username: string, password: string, requestedTenant:string) {
  if (!supabaseConfigured()) return null;
  const normalized = username.trim().toLocaleLowerCase("pt-BR");
  const companySlug=requestedTenant.trim().toLowerCase()||PRIMARY_COMPANY_SLUG;
  let companyId=PRIMARY_COMPANY_ID;
  if(companySlug!==PRIMARY_COMPANY_SLUG){
    const response=await supabaseRest(`proar_companies?select=id,slug,status&slug=eq.${encodeURIComponent(companySlug)}&limit=1`);
    const companies=response.ok?await response.json():[];
    if(!companies[0]||companies[0].status!=="active")return null;
    companyId=String(companies[0].id);
  }
  const db=await resolveTenantDb(companyId);
  if(!db.url||!db.key)return null;
  for(const key of employeeStateKeys(companyId,db.dedicated,PRIMARY_COMPANY_ID)){
    const response=await databaseFetch(`${db.url}/rest/v1/proar_state?id=eq.${encodeURIComponent(key)}&select=payload&limit=1`,{headers:tenantHeaders(db.key),cache:"no-store"});
    if(!response.ok)return null;
    const rows=await response.json();
    const employee=tenantEmployeeCandidate(rows[0]?.payload,companyId,normalized);
    if(!employee)continue;
    // A matching current employee must never fall through to an older password.
    if(String(employee.status||"").trim().toLowerCase()==="inativo")return {denied:true as const,reason:"Usuário ou senha inválidos.",status:401};
    const storedHash=String(employee.employeePasswordHash||"");
    if(!storedHash||!verifyPassword(password,storedHash))return {denied:true as const,reason:"Usuário ou senha inválidos.",status:401};
    if (employee.restrictLoginToWorkHours === true) {
      const start = /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(String(employee.workdayStart || "")) ? String(employee.workdayStart) : "07:00";
      const end = /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(String(employee.workdayEnd || "")) ? String(employee.workdayEnd) : "18:00";
      const current = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
      const inside = start <= end ? current >= start && current <= end : current >= start || current <= end;
      if (!inside) return { denied: true as const, reason: `Login permitido somente no expediente configurado (${start}–${end}, horário de Brasília).` };
    }
    const permissionsMap = (employee.employeePermissions ?? {}) as Record<string, string[]>;
    const permissions = String(employee.employeeRole || "") === "Administrador" ? ["*"] : Object.entries(permissionsMap).flatMap(([module, actions]) => actions.includes("Visualizar") ? [module, ...actions.map(action => `${module}:${action}`)] : []);
    return { username: String(employee.employeeUsername || normalized), displayName: String(employee.name || normalized), role: String(employee.employeeRole || "Utilizador"), permissions, companyId, companySlug, legacy: true };
  }
  return null;
}

export async function GET(request: NextRequest) {
  const user = readSession(request.cookies.get(COOKIE_NAME)?.value);
  if (!user) return NextResponse.json({ authenticated: false }, { status: 401 });

  // Sessões antigas podem não ter companyId/companySlug, ou podem carregar uma lista
  // de módulos desatualizada. O domínio do tenant é a fonte adicional de identidade.
  const hostTenant = tenantSlugFromHost(request.headers.get("host"));
  const effectiveCompanySlug = String(user.companySlug || hostTenant || "").trim().toLowerCase() || undefined;
  const primaryTenant = isPrimaryTenant(user.companyId, effectiveCompanySlug);
  const effectiveCompanyId = primaryTenant ? PRIMARY_COMPANY_ID : user.companyId;
  let entitledModules = primaryTenant ? primaryTenantModules() : user.entitledModules;

  if (effectiveCompanyId) {
    const access = effectiveCompanySlug
      ? await validateCompanyAccessBySlug(effectiveCompanySlug)
      : effectiveCompanyId === PRIMARY_COMPANY_ID
        ? await validateCompanyAccessBySlug(PRIMARY_COMPANY_SLUG)
        : await validateCompanyAccess(effectiveCompanyId);
    if (!access.ok) {
      if (!(primaryTenant && access.code === "MANAGER_UNAVAILABLE")) {
        const status = access.code === "MANAGER_UNAVAILABLE" ? 503 : 403;
        const response = NextResponse.json({ authenticated: false, code: access.code, blocked:access.code==="SYSTEM_BLOCKED", error: access.reason }, { status });
        response.cookies.set(COOKIE_NAME, "", { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 0 });
        return response;
      }
      console.warn("AUTH_PRIMARY_MANAGER_UNAVAILABLE", { companyId:effectiveCompanyId, companySlug:effectiveCompanySlug });
    }
    if (access.company && !primaryTenant) entitledModules = contractedModules(effectiveCompanyId,effectiveCompanySlug,access.company.plan_code);
  }

  if (primaryTenant) entitledModules = primaryTenantModules();
  const claims = {
    ...user,
    companyId: effectiveCompanyId,
    companySlug: primaryTenant ? PRIMARY_COMPANY_SLUG : effectiveCompanySlug,
    entitledModules,
  };
  const response = NextResponse.json({ authenticated: true, ...claims });

  // Renova automaticamente cookies legados da PolarTech para eliminar bloqueios
  // causados por sessões gravadas antes da adoção do licenciamento por plano.
  if (primaryTenant && (
    user.companyId !== PRIMARY_COMPANY_ID ||
    user.companySlug !== PRIMARY_COMPANY_SLUG ||
    !Array.isArray(user.entitledModules) ||
    user.entitledModules.length !== ALL_MANAGER_MODULES.length
  )) {
    response.cookies.set(COOKIE_NAME, createSessionForUser(claims), { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 12 });
  }
  return response;
}

async function handlePostAuth(request: NextRequest) {
  const body = await readAuthBody(request);
  await enforceAuthRateLimit(request);
  const username = authString(body, "username");
  const password = authString(body, "password", 1024);
  const tenant = authString(body, "tenant", 80);
  const remember = body.remember === true;
  const sessionCookie = (response: NextResponse, token: string) => {
    response.cookies.set(COOKIE_NAME, token, { httpOnly:true, secure:true, sameSite:"lax", path:"/", ...(body.remember === false ? {} : {maxAge:sessionCookieLifetime(token)}) });
    return response;
  };
  const hostTenant = tenantSlugFromHost(request.headers.get("host"));
  const resolvedTenant = hostTenant || String(tenant || "").trim().toLowerCase();
  if (resolvedTenant && supabaseConfigured()) {
    const access = await validateCompanyAccessBySlug(resolvedTenant);
    if (!access.ok) {
      const primaryTenant = resolvedTenant === PRIMARY_COMPANY_SLUG;
      if (!(primaryTenant && access.code === "MANAGER_UNAVAILABLE")) {
        return NextResponse.json(
          { code:access.code, error:access.reason, blocked:access.code==="SYSTEM_BLOCKED" },
          { status:access.code === "MANAGER_UNAVAILABLE" ? 503 : 403 },
        );
      }
      console.warn("AUTH_PRIMARY_MANAGER_UNAVAILABLE", { tenant:resolvedTenant });
    }
  }
  const isConfiguredTiago = String(username).trim().toLocaleLowerCase("pt-BR") === "tiago.viana" && Boolean(process.env.PROAR_POLARTECH_TIAGO_PASSWORD) && safeEqual(String(password), String(process.env.PROAR_POLARTECH_TIAGO_PASSWORD));
  if ((!resolvedTenant || resolvedTenant===PRIMARY_COMPANY_SLUG) && (validateManagerCredentials(String(username), String(password)) || isConfiguredTiago)) {
    let companyId = PRIMARY_COMPANY_ID;
    let companySlug = resolvedTenant || PRIMARY_COMPANY_SLUG;
    let entitledModules: string[] | undefined = isPrimaryTenant(companyId, companySlug) ? primaryTenantModules() : undefined;
    if (resolvedTenant && resolvedTenant !== PRIMARY_COMPANY_SLUG && supabaseConfigured()) {
      const tenantResponse = await supabaseRest(`proar_companies?select=id,slug,status,plan_code&slug=eq.${encodeURIComponent(resolvedTenant)}&limit=1`);
      const tenantRows = tenantResponse.ok ? await tenantResponse.json() : [];
      if (tenantRows[0]?.status === "active") {
        companyId = String(tenantRows[0].id);
        companySlug = String(tenantRows[0].slug || resolvedTenant);
        entitledModules = contractedModules(companyId,companySlug,tenantRows[0].plan_code);
      }
    }
    // O login é aceito sem diferenciar maiúsculas; a sessão e a auditoria usam sempre a forma normalizada.
    const claims = { username: String(username).trim().toLocaleLowerCase("pt-BR"), displayName: "Tiago Viana", role: "Administrador", permissions: ["*"], companyId, companySlug, entitledModules };
    const response = NextResponse.json({ authenticated: true, ...claims });
    return sessionCookie(response, createSessionForUser(claims, remember ? (isConfiguredTiago ? "tiago" : "manager") : undefined));
  }
  // Usuários administrativos/legados continuam válidos também no domínio oficial.
  // O tenant só é usado como fallback quando não houver usuário existente.
  const staticUser = resolvedTenant && resolvedTenant!==PRIMARY_COMPANY_SLUG ? null : authenticate(String(username), String(password));
  if (staticUser) {
    const primaryTenant = resolvedTenant === PRIMARY_COMPANY_SLUG;
    const claims = {
      username: staticUser.username,
      displayName: staticUser.displayName,
      role: staticUser.role,
      permissions: staticUser.permissions,
      ...(primaryTenant ? {
        companyId: PRIMARY_COMPANY_ID,
        companySlug: PRIMARY_COMPANY_SLUG,
        entitledModules: primaryTenantModules(),
      } : {}),
    };
    const response = NextResponse.json({ authenticated: true, ...claims });
    return sessionCookie(response, createSessionForUser(claims, remember && primaryTenant ? "static" : undefined));
  }

  const legacyEmployee = await authenticateLegacyEmployee(String(username), String(password),resolvedTenant);
  if (legacyEmployee) {
    if ("denied" in legacyEmployee) return NextResponse.json({ error: legacyEmployee.reason }, { status: "status" in legacyEmployee ? legacyEmployee.status : 403 });
    const response = NextResponse.json({ authenticated: true, ...legacyEmployee }); return sessionCookie(response, createSessionForUser(legacyEmployee));
  }

  if (resolvedTenant && supabaseConfigured()) {
    const companyResponse = await supabaseRest(`proar_companies?select=id,slug,status,trade_name,trial_expires_at,plan_code&slug=eq.${encodeURIComponent(resolvedTenant)}&limit=1`);
    const companies = companyResponse.ok ? await companyResponse.json() : []; const company = companies[0];
    if (company) {
      const instanceResponse = await supabaseRest(`proar_tenant_instances?select=provisioning_status&company_id=eq.${encodeURIComponent(company.id)}&limit=1`);
      const instances = instanceResponse.ok ? await instanceResponse.json() : [];
      if (instances[0]?.provisioning_status !== "ready") return NextResponse.json({ error: "Seu ambiente exclusivo ainda está sendo preparado. Tente novamente em alguns instantes ou contate o suporte." }, { status: 503 });
      if (company.status !== "active") return NextResponse.json({ code:"SYSTEM_BLOCKED", blocked:true, error:"Sistema bloqueado. Entre em contato com a equipe da ProAR." }, { status: 403 });
      if (company.trial_expires_at && new Date(company.trial_expires_at).getTime() < Date.now()) return NextResponse.json({ code:"TRIAL_EXPIRED", error:"O período de teste desta empresa terminou." }, { status: 403 });
      const userResponse = await supabaseRest(`proar_trial_users?select=username,display_name,password_hash,role,permissions,active,must_change_password&company_id=eq.${encodeURIComponent(company.id)}&username=eq.${encodeURIComponent(String(username).toLowerCase())}&limit=1`);
      const rows = userResponse.ok ? await userResponse.json() : []; const user = rows[0];
      if (user?.active && verifyPassword(String(password), String(user.password_hash || ""))) {
        if (!String(user.password_hash || "").startsWith("scrypt$")) {
          void supabaseRest(`proar_trial_users?company_id=eq.${encodeURIComponent(company.id)}&username=eq.${encodeURIComponent(String(user.username))}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ password_hash: hashPassword(String(password)), updated_at: new Date().toISOString() }) });
        }
        const isTiagoAdministrator = String(user.username).toLowerCase() === "tiago.viana" && String(user.role) === "Administrador";
        const permissions = String(user.role) === "Administrador" || isTiagoAdministrator ? ["*"] : (Array.isArray(user.permissions) ? user.permissions : []);
        const entitledModules = contractedModules(String(company.id),String(company.slug),company.plan_code);
        const claims = { username: user.username, displayName: user.display_name, role: user.role, permissions, companyId: company.id, companySlug: company.slug, trialExpiresAt: company.trial_expires_at, entitledModules };
        const response = NextResponse.json({ authenticated: true, ...claims, mustChangePassword: user.must_change_password, company: { id: company.id, slug: company.slug, tradeName: company.trade_name, modules: entitledModules } });
        return sessionCookie(response, createSessionForUser(claims));
      }
    }
  }
  return NextResponse.json({ error: "Usuário ou senha inválidos." }, { status: 401 });
}

async function postAuthResponse(request: NextRequest) {
  try {
    return await handlePostAuth(request);
  } catch (error) {
    if (error instanceof AuthRequestError) return NextResponse.json({ error:error.message }, {status:error.status, ...(error.status === 429 ? {headers:{"Retry-After":"60"}} : {})});
    const descriptor=classifyProarError(error);
    console.error("AUTH_POST_FAILED", {
      name:error instanceof Error ? error.name : "Error",
      message:error instanceof Error ? error.message : String(error),
      code:descriptor.code,
    });
    return NextResponse.json(
      {
        authenticated:false,
        code:descriptor.code,
        error:descriptor.userMessage,
      },
      { status:500 },
    );
  }
}

export async function POST(request: NextRequest) {
  const response = await postAuthResponse(request);
  await recordAuthAudit(request, response.status);
  return response;
}

export async function DELETE(request: NextRequest) {
  try { assertAuthOrigin(request); } catch { return NextResponse.json({error:"Origem da solicitação não autorizada."}, {status:403}); }
 const user=readSession(request.cookies.get(COOKIE_NAME)?.value);
 let backgroundRevoked=true;
 if(user?.companyId&&process.env.PROAR_INBOX_PUSH_OPERATOR){try{const {revokeInboxPush,pushCompany}=await import("@/lib/chatdesk-inbox-push-store");if(user.companyId===pushCompany())await revokeInboxPush(user.companyId,user.username);}catch{backgroundRevoked=false;}}
 const response = NextResponse.json({ authenticated: false,backgroundRevoked }); response.cookies.set(COOKIE_NAME, "", { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 0 }); return response; }
