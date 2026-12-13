import {automationSql} from "@/lib/automation-production";
import {btgSandboxConfig} from "@/lib/automation-btg-pix";
import {btgOAuthConfig,BTG_SANDBOX_COMPANY,unsealBtg} from "@/lib/automation-btg-oauth";
export async function btgCompanySession(company:string){
 const oauth=btgOAuthConfig();
 if(!oauth)return {config:btgSandboxConfig(),oauthConfigured:false,expiresAt:null,refreshConfigured:false,refreshStatus:"manual"};
 const refreshConfigured=oauth.confidential&&process.env.PROAR_BTG_SANDBOX_REFRESH_ENABLED==="true";
 const [r]=await automationSql().query("SELECT token_cipher,expires_at,expires_at>now()+interval '30 seconds' AS usable,refresh_status,refresh_until>now() AND refresh_cipher IS NOT NULL AS renewable,refresh_lease IS NOT NULL AS refreshing FROM proar_btg_oauth_tokens WHERE company_id=$1 AND bank_company=$2 AND client_id=$3",[company,BTG_SANDBOX_COMPANY,oauth.clientId]);
 const refreshStatus=!r?"reauthorize":!refreshConfigured?"manual":r.refreshing?"refreshing":r.renewable?String(r.refresh_status||"ready"):"reauthorize";
 const meta={oauthConfigured:true,expiresAt:r?String(r.expires_at):null,refreshConfigured,refreshStatus};
 if(!r||!r.usable||r.refreshing||typeof r.token_cipher!=="string")return {config:null,...meta};
 try{return {config:btgSandboxConfig(unsealBtg(r.token_cipher,oauth.secret,company+":"+oauth.clientId+":"+BTG_SANDBOX_COMPANY)),...meta};}catch{return {config:null,...meta,refreshStatus:"reauthorize"};}
}
