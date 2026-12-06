import type { Database } from '@/integrations/supabase/types';
export type Row<K extends keyof Database['public']['Tables']> = Database['public']['Tables'][K]['Row'];
export type Member = Row<'members'>;
export type Service = Row<'services'>;
export type Assignment = Row<'assignments'>;
export type PageName = 'inicio'|'escalas'|'manutencoes'|'membros'|'cultos'|'perfil';
export interface JuntaData {
 userId: string; admin: boolean; demo: boolean; profile: Row<'profiles'>;
 members: Member[]; functions: Row<'service_functions'>[]; services: Service[];
 schedules: Row<'schedules'>[]; assignments: Assignment[]; availability: Row<'unavailability'>[];
 maintenance: Row<'maintenance'>[]; assets: Row<'assets'>[]; notifications: Row<'notifications'>[]; swaps: Row<'swap_requests'>[];
}
export function dateLabel(date:string, options:Intl.DateTimeFormatOptions = {day:'numeric',month:'long'}) { return new Date(`${date}T12:00:00`).toLocaleDateString('pt-BR',options); }
export function monthLabel(month:string) { return dateLabel(`${month}-01`,{month:'long',year:'numeric'}); }
export function localDate(d=new Date()) { return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
