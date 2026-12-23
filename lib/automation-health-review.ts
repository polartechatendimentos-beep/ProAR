type Cycle={status:string;lastStartedAt:string;lastSuccessAt?:string|null;stale:boolean};
type Signal={severity:string;total:string};
export type CycleReview="unknown"|"stale"|"failed"|"running"|"success";

export function reviewAutomationCycle(cycle:Cycle|null,observedAt:string):CycleReview {
 if(!cycle)return "unknown";
 const observed=Date.parse(observedAt),started=Date.parse(cycle.lastStartedAt);
 if(!Number.isFinite(observed)||!Number.isFinite(started)||observed<started)return "unknown";
 if(cycle.stale||observed-started>15*60_000)return "stale";
 if(cycle.status==="failed"||cycle.status==="running")return cycle.status;
 if(cycle.status!=="success"||!cycle.lastSuccessAt)return "unknown";
 const success=Date.parse(cycle.lastSuccessAt);
 return Number.isFinite(success)&&success>=started&&success<=observed?"success":"unknown";
}

export function canConfirmNoAutomationWarnings(cycle:CycleReview,signals:readonly Signal[],lastRefreshFailed:boolean){
 // Absence of signal rows (or malformed observations) cannot certify a healthy run.
 return cycle==="success"&&!lastRefreshFailed&&signals.length>0&&signals.every(s=>
  /^[0-9]+$/.test(s.total)&&Number.isSafeInteger(Number(s.total))&&(
    s.severity==="info"||(s.severity==="warning"&&Number(s.total)===0)
  )
 );
}
