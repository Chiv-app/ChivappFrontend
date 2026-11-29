import PersonCalendar from "@/components/calendar/person-calendar";
import {
    CONTRACTOR_AGENDA_SUB_NAV,
    DashboardModuleHeader,
} from "@/components/dashboard/dashboard-module-header";

export const metadata = { title: "Calendario" };

export default function ContractorCalendarPage() {
    return (
        <div className="w-full flex flex-col gap-4">
            <DashboardModuleHeader
                title="Calendario"
                subNav={CONTRACTOR_AGENDA_SUB_NAV}
                subNavAriaLabel="Secciones de Mis Eventos"
            />
            <PersonCalendar role="contractor" />
        </div>
    );
}
