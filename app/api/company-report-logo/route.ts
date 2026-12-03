import {NextRequest,NextResponse} from "next/server";
import {assertAuthOrigin,AuthRequestError} from "@/lib/auth-request-security";
import {sessionCompany,sessionFromRequest} from "@/lib/permissions";
import {supabaseConfigured,supabaseRest} from "@/lib/supabase-rest";
import {companyReportLogoFilter,parseCompanyReportLogo,COMPANY_REPORT_LOGO_BODY_MAX} from "@/lib/company-report-logo";

const reply=(body:Record<string,unknown>,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});

export async function PUT(request:NextRequest) {
  try {
    assertAuthOrigin(request);
    const session=sessionFromRequest(request);
    if(!session)return reply({error:"Sessão inválida."},401);
    if(session.role!=="Administrador"&&!session.permissions.includes("*"))return reply({error:"Somente administradores podem alterar a logomarca."},403);
    const scoped=sessionCompany(session,request.nextUrl.searchParams.get("company"));
    if(!scoped.ok)return reply({error:scoped.error},scoped.status);
    const filter=companyReportLogoFilter(scoped.companyId,{primaryId:process.env.PROAR_PRIMARY_COMPANY_ID,primarySlug:process.env.PROAR_PRIMARY_COMPANY_SLUG});
    if(!filter)return reply({error:"Empresa não autorizada."},403);
    if(!supabaseConfigured())return reply({error:"Cadastro de empresas indisponível."},503);
    if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return reply({error:"Envie a logomarca em JSON."},415);
    const length=Number(request.headers.get("content-length")||0);
    if(length>COMPANY_REPORT_LOGO_BODY_MAX)return reply({error:"A logomarca deve ter no máximo 2 MB."},413);
    const reader=request.body?.getReader();
    if(!reader)return reply({error:"Logomarca não informada."},400);
    const chunks:Uint8Array[]=[];let size=0;
    try {
      for(;;){
        const {done,value}=await reader.read();
        if(done)break;
        size+=value.byteLength;
        if(size>COMPANY_REPORT_LOGO_BODY_MAX){await reader.cancel();return reply({error:"A logomarca deve ter no máximo 2 MB."},413);}
        chunks.push(value);
      }
    } finally { reader.releaseLock(); }
    let body;
    try{body=JSON.parse(Buffer.concat(chunks).toString("utf8"));}catch{return reply({error:"Dados da logomarca inválidos."},400);}
    const logo=parseCompanyReportLogo(body?.logo);
    if(logo===null)return reply({error:"Selecione uma imagem válida em PNG, JPG ou WebP de até 2 MB."},400);
    const response=await supabaseRest(`proar_companies?${filter}&status=eq.active&select=id,logo_path`,{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify({logo_path:logo,updated_at:new Date().toISOString()})});
    if(!response.ok)return reply({error:"Não foi possível gravar a logomarca no cadastro."},502);
    const rows=await response.json();
    if(!Array.isArray(rows)||rows.length!==1||rows[0].logo_path!==logo)return reply({error:"Não foi possível confirmar a atualização da empresa ativa."},409);
    return reply({saved:true,configured:Boolean(logo)});
  }catch(error){return error instanceof AuthRequestError?reply({error:error.message},error.status):reply({error:"Cadastro temporariamente indisponível."},503);}
}
