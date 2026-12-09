import { moduleBrandTone } from "../lib/proar-brand-palette";
import type { ElementType, ReactNode } from "react";
import { moduleVisualTone, type ProarVisualTone } from "../lib/proar-visual-status";

export function ProarModuleTitle({children,icon:Icon,moduleName,className,tone}: {
 children:ReactNode; icon:ElementType<{size?:number}>; moduleName:string; className?:string; tone?:ProarVisualTone;
}) {
 return <h1 className={["proar-module-title",className].filter(Boolean).join(" ")}>
  <span className="proar-module-title-icon" data-proar-tone={tone??moduleVisualTone(moduleName)} data-proar-brand={moduleBrandTone(moduleName)} aria-hidden="true"><Icon size={19}/></span>
  <span className="proar-module-title-text">{children}</span>
 </h1>;
}
