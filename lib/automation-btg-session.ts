import {automationSql} from "@/lib/automation-production";
import {btgSandboxConfig} from "@/lib/automation-btg-pix";
import {btgOAuthConfig,BTG_SANDBOX_COMPANY,unsealBtg} from "@/lib/automation-btg-oauth";
export async function btgCompanySession(company:string){
 const oauth=btgOAuthConfig();
 if(!oauth)return {config:btgSandboxConfig(),oauthConfigured:false,expiresAt:null};
 const [r]=await automationSql().query("SELECT token_cipher,expires_at FROM proar_btg_oauth_tokens WHERE company_id=$1 AND bank_company=$2 AND client_id=$3 AND expires_at>now()+interval '30 seconds'",[company,BTG_SANDBOX_COMPANY,oauth.clientId]);
 if(!r||typeof r.token_cipher!=="string")return {config:null,oauthConfigured:true,expiresAt:null};
 try{return {config:btgSandboxConfig(unsealBtg(r.token_cipher,oauth.secret,company+":"+oauth.clientId+":"+BTG_SANDBOX_COMPANY)),oauthConfigured:true,expiresAt:String(r.expires_at)};}catch{return {config:null,oauthConfigured:true,expiresAt:null};}
}
