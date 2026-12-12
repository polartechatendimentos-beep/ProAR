import {automationSql} from "@/lib/automation-production";
import {btgOAuthConfig,BTG_SANDBOX_COMPANY,refreshBtgToken,sealBtg,unsealBtg} from "@/lib/automation-btg-oauth";
export async function refreshBtgCompanySession(company:string){
 const config=btgOAuthConfig();
 if(!config?.confidential||process.env.PROAR_BTG_SANDBOX_REFRESH_ENABLED!=="true")return "disabled";
 const sql=automationSql(),[r]=await sql.query("SELECT * FROM proar_btg_refresh_claim($1,$2)",[company,config.clientId]);
 if(!r?.lease||typeof r.cipher!=="string")return "idle";
 const context=company+":"+config.clientId+":"+BTG_SANDBOX_COMPANY,refreshContext=company+":"+config.clientId+":refresh:"+BTG_SANDBOX_COMPANY;
 try{
 const result=await refreshBtgToken(config,unsealBtg(r.cipher,config.secret,refreshContext));
 if(!result.refreshToken)throw Error("Rotação não confirmada.");
 const [saved]=await sql.query("SELECT proar_btg_refresh_finish($1,$2,$3::uuid,$4,$5,$6) AS ok",[company,config.clientId,r.lease,sealBtg(result.accessToken,config.secret,context),sealBtg(result.refreshToken,config.secret,refreshContext),result.expiresIn]);
 return saved?.ok?"renewed":"stale";
 }catch{
 await sql.query("SELECT proar_btg_refresh_fail($1,$2,$3::uuid)",[company,config.clientId,r.lease]).catch(()=>{});
 return "reauthorize";
 }
}
