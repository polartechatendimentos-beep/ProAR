"use client";
import {useEffect,useState,type ReactNode} from "react";
import {Moon,Sun,Monitor} from "lucide-react";
import styles from "./automation.module.css";
type Theme="dark"|"light"|"auto";
export default function AutomationLayout({children}:{children:ReactNode}){
 const [theme,setTheme]=useState<Theme>("dark"),[systemDark,setSystemDark]=useState(true),[contrast,setContrast]=useState(false);
 useEffect(()=>{const media=window.matchMedia("(prefers-color-scheme: dark)");const sync=()=>{setSystemDark(media.matches);try{const saved=localStorage.getItem("proar-system-theme");setTheme(saved==="light"||saved==="auto"?saved:"dark");setContrast(localStorage.getItem("proar-high-contrast")==="true");}catch{}};sync();media.addEventListener("change",sync);window.addEventListener("storage",sync);return()=>{media.removeEventListener("change",sync);window.removeEventListener("storage",sync);};},[]);
 function choose(value:Theme){setTheme(value);try{localStorage.setItem("proar-system-theme",value);}catch{}}
 const appearance=theme==="auto"?(systemDark?"dark":"light"):theme;
 return <div className={styles.themeRoot+" proar-automation-surface proar-ui-surface"} data-proar-appearance={appearance} data-proar-accessible={contrast?"true":undefined}>
 <div className={styles.themeBar}><span>ProAR • Automação 360</span><div role="group" aria-label="Tema do sistema">{([{value:"dark",label:"Escuro",Icon:Moon},{value:"light",label:"Claro",Icon:Sun},{value:"auto",label:"Automático",Icon:Monitor}] as const).map(({value,label,Icon})=><button key={value} type="button" aria-label={label} title={label} aria-pressed={theme===value} onClick={()=>choose(value)}><Icon size={16}/><span>{label}</span></button>)}</div></div>
 {children}</div>;
}
