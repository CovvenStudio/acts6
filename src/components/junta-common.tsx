import type {ReactNode} from 'react';
import {Cross,Inbox} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogTitle,DialogDescription} from '@/components/ui/dialog';
export function Brand(){return <div className="brand"><span className="brand-symbol"><Cross size={24} strokeWidth={1.7}/></span><div><div className="brand-title">Junta Diaconal</div><div className="brand-subtitle">Cuidar. Servir. Caminhar juntos.</div></div></div>}
export function Avatar({name,variant=0}:{name:string;variant?:number}){return <span className={`avatar ${variant%3===1?'blue':variant%3===2?'amber':''}`} title={name}>{name.split(' ').filter(Boolean).map(n=>n[0]).slice(0,2).join('')}</span>}
export function Tag({children,tone=''}:{children:ReactNode;tone?:string}){return <span className={`tag ${tone}`}>{children}</span>}
export function Empty({title,children}:{title:string;children?:ReactNode}){return <div className="empty"><Inbox size={28}/><strong>{title}</strong>{children&&<p>{children}</p>}</div>}
export function Modal({title,description,open,onClose,children}:{title:string;description?:string;open:boolean;onClose:()=>void;children:ReactNode}){return <Dialog open={open} onOpenChange={v=>{if(!v)onClose();}}><DialogContent><DialogTitle>{title}</DialogTitle><DialogDescription>{description??'Junta Diaconal'}</DialogDescription><div className="dialog-form">{children}</div></DialogContent></Dialog>}
export function Field({label,children}:{label:string;children:ReactNode}){return <label className="field">{label}{children}</label>}
export function Submit({busy=false,label='Salvar',onCancel}:{busy?:boolean;label?:string;onCancel:()=>void}){return <div className="dialog-submit"><Button type="button" variant="outline" onClick={onCancel}>Cancelar</Button><Button type="submit" disabled={busy}>{busy?'Salvando…':label}</Button></div>}
