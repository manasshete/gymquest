import type { ReactNode } from 'react'
import { ArrowLeft, ChevronRight, type LucideIcon } from 'lucide-react'

export function BackLink({to,label}:{to:string;label:string}) {
  return <a className="focusBack" href={to}><ArrowLeft size={18} aria-hidden="true"/> {label}</a>
}
export function PageHeading({title,description,back,children}:{title:string;description?:string;back?:{to:string;label:string};children?:ReactNode}) {
  return <div className="focusPageHeading">{back&&<BackLink {...back}/>}<div className="focusTitle"><div><h1>{title}</h1>{description&&<p>{description}</p>}</div>{children}</div></div>
}
export function MenuGroup({title,children}:{title?:string;children:ReactNode}){
  return <section className="focusMenuGroup">{title&&<h2>{title}</h2>}<div className="focusMenu">{children}</div></section>
}
export function MenuLink({to,icon:Icon,title,detail}:{to:string;icon:LucideIcon;title:string;detail?:string}){
  return <a className="focusMenuRow" href={to}><Icon aria-hidden="true"/><span><b>{title}</b>{detail&&<small>{detail}</small>}</span><ChevronRight aria-hidden="true"/></a>
}
export function MenuButton({onClick,icon:Icon,title,detail}:{onClick:()=>void;icon:LucideIcon;title:string;detail?:string}){
  return <button className="focusMenuRow" type="button" onClick={onClick}><Icon aria-hidden="true"/><span><b>{title}</b>{detail&&<small>{detail}</small>}</span><ChevronRight aria-hidden="true"/></button>
}
